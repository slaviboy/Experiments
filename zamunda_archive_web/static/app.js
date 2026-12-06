const $ = id => document.getElementById(id);
let page=1, pages=1, debounce=null;
const detailCache = new Map();
const fmt = n => Number(n||0).toLocaleString();
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function toast(msg){$('toast').textContent=msg;$('toast').classList.add('show');setTimeout(()=>$('toast').classList.remove('show'),1900)}
async function loadStats(){
 const s=await (await fetch('/api/stats')).json();
 $('totalStat').textContent=fmt(s.total);$('audioStat').textContent=fmt(s.audio);
 $('subsStat').textContent=fmt(s.subs);$('ghostStat').textContent=fmt(s.ghost);
}
async function loadFilters(){
 const f=await (await fetch('/api/filters')).json();
 f.categories.forEach(c=>{const o=document.createElement('option');o.value=c;o.textContent=c;$('category').append(o)});
}
function params(){
 const p=new URLSearchParams({q:$('q').value.trim(),source:$('source').value,category:$('category').value,
 audio:$('audio').checked?'1':'',subs:$('subs').checked?'1':'',status:$('status').value,sort:$('sort').value,page:String(page)});
 return p;
}
function sourceMark(s){return s==='z'?['Z','']:s==='arenabg'?['A','a']:['ZK','zk']}
function renderResult(r){
 const [mark,cls]=sourceMark(r.source);
 const tags=[r.category,r.size,r.is_bgaudio?'BG audio':null,r.is_bgsubs?'BG subtitles':null,r.is_ghost?'Ghost record':'Not marked ghost',r.can_download?'Magnet stored':'No info-hash'].filter(Boolean);
 const snippet=r.search_snippet||r.description||'';
 return `<article class="result" data-id="${Number(r.external_id)}">
   <div class="source-mark ${cls}">${mark}</div>
   <div class="item-main">
    <button class="item-title-button" type="button" data-toggle-detail aria-expanded="false">
      <span class="item-title">${esc(r.title||'(untitled)')}</span>
      <span class="title-hint">View description and download options</span>
    </button>
    <div class="meta">${tags.map(t=>`<span class="tag ${t==='BG audio'||t==='BG subtitles'?'green':''}">${esc(t)}</span>`).join('')}<span>ID ${r.external_id}</span></div>
    ${snippet?`<div class="desc">${esc(snippet)}</div>`:''}
   </div>
   <button class="expand-toggle" type="button" data-toggle-detail aria-label="Show details" aria-expanded="false" title="Show details">&gt;</button>
   <section class="detail-panel" data-detail-panel hidden><div class="detail-loading">Loading details…</div></section>
  </article>`;
}
async function search(){
 $('resultsList').innerHTML='<div class="empty">Searching archive…</div>';
 try{
  const response=await fetch('/api/search?'+params());
  if(!response.ok) throw new Error('Search request failed');
  const data=await response.json();pages=data.pages||1;page=data.page;
  $('resultSummary').textContent=`${fmt(data.total)} matching records`;
  $('pageInfo').textContent=`Page ${page} of ${pages}`;
  $('prev').disabled=page<=1;$('next').disabled=page>=pages;
  if(!data.results.length){$('resultsList').innerHTML='<div class="empty">No records found. Try a shorter search or remove a filter.</div>';return}
  $('resultsList').innerHTML=data.results.map(renderResult).join('');
 }catch(e){$('resultsList').innerHTML='<div class="empty">Could not search the database. Check the server window for errors.</div>'}
}
function detailMarkup(r){
 const description=r.description&&r.description.trim()
   ? `<div class="description-body">${esc(r.description)}</div>`
   : `<div class="description-missing">No description was included in this archive record.</div>`;
 const magnetActions=r.magnet_uri
   ? `<div class="download-actions"><a class="download-link" href="${esc(r.magnet_uri)}" title="Open this magnet in your default torrent application">↓ Download via magnet</a><button class="copy-magnet" type="button" data-copy-magnet>Copy magnet link</button></div><div class="hash-line">Info-hash: <code>${esc(r.info_hash)}</code></div>`
   : `<div class="magnet-unavailable"><b>Magnet link unavailable</b><span>This record has no valid BitTorrent info-hash in the archive. A title alone cannot be turned into a working magnet link.</span></div>`;
 const status=r.is_ghost?'Marked as ghost in the archive':'Not marked as ghost in the archive';
 return `<div class="detail-top"><div class="detail-heading">TORRENT DETAILS <span>ARCHIVE ID ${esc(r.external_id)}</span></div>
  <div class="detail-grid">
   <div><small>SOURCE</small><b>${esc(sourceLabel(r.source))}</b></div>
   <div><small>CATEGORY</small><b>${esc(r.category||'—')}</b></div>
   <div><small>SIZE</small><b>${esc(r.size||'—')}</b></div>
   <div><small>LAST UPDATED</small><b>${esc(r.last_updated||'—')}</b></div>
   <div><small>BULGARIAN AUDIO</small><b>${r.is_bgaudio?'Yes':'No'}</b></div>
   <div><small>BULGARIAN SUBTITLES</small><b>${r.is_bgsubs?'Yes':'No'}</b></div>
  </div>
  <div class="description-block"><h3>Description</h3>${description}</div>
  <div class="archive-status">${esc(status)}</div>
  ${magnetActions}
  <div class="download-note">The button hands the magnet URI to your default BitTorrent client (for example, qBittorrent). It does not download the files inside the browser, and the archive cannot guarantee that peers are still available.</div>
 </div>`;
}
function sourceLabel(s){return s==='z'?'Zamunda':s==='arenabg'?'ArenaBG':s==='zelka'?'Zelka':s||'Unknown'}
async function toggleDetails(article){
 const panel=article.querySelector('[data-detail-panel]');
 const toggles=article.querySelectorAll('[data-toggle-detail]');
 const isOpen=!panel.hidden;
 if(isOpen){panel.hidden=true;article.classList.remove('expanded');toggles.forEach(t=>t.setAttribute('aria-expanded','false'));return}
 // Keep the list tidy: only one expanded record at a time.
 document.querySelectorAll('.result.expanded').forEach(other=>{
  other.classList.remove('expanded');
  const p=other.querySelector('[data-detail-panel]');if(p)p.hidden=true;
  other.querySelectorAll('[data-toggle-detail]').forEach(t=>t.setAttribute('aria-expanded','false'));
 });
 panel.hidden=false;article.classList.add('expanded');toggles.forEach(t=>t.setAttribute('aria-expanded','true'));
 const id=article.dataset.id;
 if(detailCache.has(id)){panel.innerHTML=detailMarkup(detailCache.get(id));return}
 panel.innerHTML='<div class="detail-loading">Loading details…</div>';
 try{
  const response=await fetch('/api/item/'+encodeURIComponent(id));
  if(!response.ok) throw new Error('Could not load record details');
  const record=await response.json();detailCache.set(id,record);panel.innerHTML=detailMarkup(record);
 }catch(e){panel.innerHTML='<div class="detail-error">Could not load details. Please try again.</div>'}
}
async function copyMagnet(value){
 try{await navigator.clipboard.writeText(value);toast('Magnet link copied')}
 catch(e){const t=document.createElement('textarea');t.value=value;document.body.append(t);t.select();document.execCommand('copy');t.remove();toast('Magnet link copied')}
}
$('resultsList').addEventListener('click',e=>{
 const copy=e.target.closest('[data-copy-magnet]');
 if(copy){const article=copy.closest('.result');const r=detailCache.get(article.dataset.id);if(r&&r.magnet_uri)copyMagnet(r.magnet_uri);return}
 const toggle=e.target.closest('[data-toggle-detail]');
 if(toggle){const article=toggle.closest('.result');if(article)toggleDetails(article)}
});
$('searchBtn').onclick=()=>{page=1;search()};
$('q').addEventListener('keydown',e=>{if(e.key==='Enter'){page=1;search()}});
$('q').addEventListener('input',()=>{clearTimeout(debounce);debounce=setTimeout(()=>{page=1;search()},450)});
['source','category','status','sort','audio','subs'].forEach(id=>$(id).addEventListener('change',()=>{page=1;search()}));
$('reset').onclick=()=>{$('q').value='';$('source').value='';$('category').value='';$('status').value='';$('sort').value='relevance';$('audio').checked=false;$('subs').checked=false;page=1;search()};
$('prev').onclick=()=>{if(page>1){page--;search()}};
$('next').onclick=()=>{if(page<pages){page++;search()}};
loadStats();loadFilters().then(search);
