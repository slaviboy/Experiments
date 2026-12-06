# Zamunda Archive — Local Search Website

A local, read-only browser interface for the supplied Zamunda archive SQLite database.

## Requirements
- Windows 10/11
- Python 3.9 or newer
- Flask (installed by `start.bat`)

## Run on Windows
1. Extract this ZIP to a folder.
2. Double-click `start.bat`.
3. Wait for the browser to open, or visit http://127.0.0.1:5000.

The first run extracts `zamunda_archive.db.gz` to `zamunda_archive.db`. This takes a little while.
The app then serves the database locally. It does not upload data anywhere.

## Search
- Search uses the database's existing SQLite FTS5 full-text index.
- Search splits input into words: every word must match, in any order, across title, category or description.
- Prefix matching is enabled, so partial words work while typing (for example, `briga` matches `Brigada`).
- Results are ranked with title matches weighted above description and category matches.
- Filters: source, category, Bulgarian audio, Bulgarian subtitles, archive status.
- Pagination: 30 records per page.

## Notes
- The database is opened read-only by the app.
- A record marked "Ghost" is shown as marked in the archive; this app cannot verify live swarm availability.
- Copying a magnet URI does not guarantee that peers or content remain available.
- The interface is a local archive browser, not a replacement tracker.


## Expanded details and magnet links
- Click a result title or the > arrow to expand its details in the result list.
- The panel displays the full archived description, category, source, size, flags, and timestamp.
- A valid BTIH hash is required before a magnet action is offered.
- The Download button opens the magnet URI using the browser/operating system's registered torrent client.
- Records without a valid BTIH hash show why a magnet link cannot be created. The application never invents an info-hash.
