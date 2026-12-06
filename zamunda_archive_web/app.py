from flask import Flask, render_template, request, jsonify, abort
import sqlite3, gzip, shutil, os, re
from pathlib import Path

BASE = Path(__file__).resolve().parent
DB_PATH = BASE / "zamunda_archive.db"
GZ_PATH = BASE / "zamunda_archive.db.gz"
app = Flask(__name__)

def ensure_database():
    if DB_PATH.exists():
        return
    if not GZ_PATH.exists():
        raise FileNotFoundError(
            "Database not found. Put zamunda_archive.db.gz next to app.py and restart."
        )
    print("Extracting database (this may take a minute)...")
    with gzip.open(GZ_PATH, "rb") as src, open(DB_PATH, "wb") as dst:
        shutil.copyfileobj(src, dst)
    print("Database extracted.")

def connect():
    ensure_database()
    db = sqlite3.connect(f"file:{DB_PATH}?mode=ro", uri=True, timeout=30)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA query_only=ON")
    return db

def fts_query(raw):
    """Build a safe word search across title, category and description.

    Every query word must be found, but words may appear in any order and in
    different indexed fields. Prefix matching keeps live typing useful (for
    example, "briga" can match "Brigada"). Quoting each token prevents FTS5
    operators and punctuation in user input from becoming query syntax.
    """
    tokens = re.findall(r"[^\W_]+", (raw or "").strip(), flags=re.UNICODE)
    if not tokens:
        return None

    # Bound query complexity while still allowing long release names.
    tokens = tokens[:24]
    text_columns = ("title", "category", "description")
    groups = []
    for token in tokens:
        safe_token = '"' + token.replace('"', '""') + '"*'
        groups.append("(" + " OR ".join(
            f"{column}:{safe_token}" for column in text_columns
        ) + ")")
    return " AND ".join(groups)


# A magnet URI is usable only when it contains a valid BitTorrent info-hash.
# v1 BTIH hashes may be 40 hexadecimal characters or 32 Base32 characters.
BTIH_RE = re.compile(r"(?:^|[?&])xt=urn:btih:([0-9a-f]{40}|[a-z2-7]{32})(?:&|$)", re.IGNORECASE)

def usable_magnet(link):
    """Return the archived magnet URI only if it contains a real BTIH hash."""
    if not isinstance(link, str) or not link.lower().startswith("magnet:?"):
        return None
    if not BTIH_RE.search(link):
        return None
    return link


def add_magnet_fields(record):
    """Add safe, explicit magnet fields without modifying the source record."""
    record = dict(record)
    record["magnet_uri"] = usable_magnet(record.get("link"))
    match = BTIH_RE.search(record.get("link") or "")
    record["info_hash"] = match.group(1) if record["magnet_uri"] and match else None
    record["can_download"] = bool(record["magnet_uri"])
    return record

@app.route("/")
def index():
    return render_template("index.html")

@app.get("/api/filters")
def filters():
    with connect() as db:
        categories = [r[0] for r in db.execute(
            "SELECT category FROM magnets WHERE category IS NOT NULL AND category<>'' "
            "GROUP BY category ORDER BY category COLLATE NOCASE"
        )]
        sources = [dict(name=r["source"], count=r["n"]) for r in db.execute(
            "SELECT source, COUNT(*) n FROM magnets GROUP BY source ORDER BY n DESC"
        )]
    return jsonify(categories=categories, sources=sources)

@app.get("/api/stats")
def stats():
    with connect() as db:
        total = db.execute("SELECT COUNT(*) FROM magnets").fetchone()[0]
        ghost = db.execute("SELECT COUNT(*) FROM magnets WHERE is_ghost=1").fetchone()[0]
        audio = db.execute("SELECT COUNT(*) FROM magnets WHERE is_bgaudio=1").fetchone()[0]
        subs = db.execute("SELECT COUNT(*) FROM magnets WHERE is_bgsubs=1").fetchone()[0]
        src = {r["source"]: r["n"] for r in db.execute(
            "SELECT source, COUNT(*) n FROM magnets GROUP BY source"
        )}
    return jsonify(total=total, ghost=ghost, audio=audio, subs=subs, sources=src)

@app.get("/api/search")
def search():
    term = request.args.get("q", "").strip()
    category = request.args.get("category", "").strip()
    source = request.args.get("source", "").strip()
    audio = request.args.get("audio", "")
    subs = request.args.get("subs", "")
    status = request.args.get("status", "")
    sort = request.args.get("sort", "relevance")
    try:
        page = max(1, int(request.args.get("page", "1")))
    except ValueError:
        page = 1
    per_page = 30
    offset = (page - 1) * per_page

    where, params, join = [], [], ""
    query = fts_query(term)
    if term and query is None:
        # A query containing only punctuation has no searchable words.
        return jsonify(total=0, page=page, per_page=per_page, pages=0, results=[])
    if query:
        # rowid is the FTS5 content_rowid configured for magnets.external_id.
        join = " JOIN magnets_search ON magnets_search.rowid = m.external_id "
        where.append("magnets_search MATCH ?")
        params.append(query)
    if category:
        where.append("m.category = ?"); params.append(category)
    if source:
        where.append("m.source = ?"); params.append(source)
    if audio == "1":
        where.append("m.is_bgaudio = 1")
    if subs == "1":
        where.append("m.is_bgsubs = 1")
    if status == "active":
        where.append("m.is_ghost = 0")
    elif status == "ghost":
        where.append("m.is_ghost = 1")

    clause = (" WHERE " + " AND ".join(where)) if where else ""
    order = {
        "title": "m.title COLLATE NOCASE ASC",
        "size": "m.size COLLATE NOCASE ASC",
        "newest": "m.last_updated DESC, m.external_id DESC",
        "oldest": "m.last_updated ASC, m.external_id ASC",
        "relevance": "bm25(magnets_search, 0, 6, 1, 3) ASC, m.external_id DESC"
    }.get(sort, "m.external_id DESC")
    if not query and sort == "relevance":
        order = "m.external_id DESC"

    with connect() as db:
        total = db.execute(
            "SELECT COUNT(*) FROM magnets m " + join + clause, params
        ).fetchone()[0]
        snippet_select = (
            ", snippet(magnets_search, 3, '', '', ' … ', 22) AS search_snippet"
            if query else ", '' AS search_snippet"
        )
        rows = db.execute(
            "SELECT m.external_id, m.title, m.link, m.source, m.description, "
            "m.category, m.is_bgaudio, m.is_bgsubs, m.size, m.is_ghost, m.last_updated "
            + snippet_select + " FROM magnets m " + join + clause
            + f" ORDER BY {order} LIMIT ? OFFSET ?",
            params + [per_page, offset]
        ).fetchall()

    return jsonify(
        total=total, page=page, per_page=per_page,
        pages=(total + per_page - 1) // per_page,
        results=[add_magnet_fields(r) for r in rows]
    )

@app.get("/api/item/<int:item_id>")
def item(item_id):
    with connect() as db:
        row = db.execute(
            "SELECT external_id, title, link, source, description, category, "
            "is_bgaudio, is_bgsubs, size, is_ghost, last_updated "
            "FROM magnets WHERE external_id=?", (item_id,)
        ).fetchone()
    if not row:
        abort(404)
    return jsonify(add_magnet_fields(row))

if __name__ == "__main__":
    ensure_database()
    print("\\nZamunda Archive is ready: http://127.0.0.1:5000\\n")
    app.run(host="127.0.0.1", port=5000, debug=False)
