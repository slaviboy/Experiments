/*
 * CTT-inspired in-browser MOS circuit tracer.
 * Original educational implementation; not the original CTT source code.
 * Simulation is switch-level and intentionally excludes analog device physics.
 */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const canvas = $('cttCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const GRID = 20;
  const W = canvas.width, H = canvas.height;
  const COLORS = {
    wire: '#536e7d', high: '#e9a64b', low: '#7e97a5', unknown: '#d77c70',
    device: '#b8ccd4', teal: '#77e0d0', selected: '#f0bd72', grid: '#203748',
    panel: '#101e2a', text: '#d8e5e9', muted: '#7893a2'
  };
  const TYPES = ['pmos','nmos','vcc','gnd','input','output','pullup','pulldown'];
  const LABELS = {pmos:'PMOS',nmos:'NMOS',vcc:'VCC',gnd:'GND',input:'INPUT',output:'OUTPUT',pullup:'PULL-UP',pulldown:'PULL-DOWN'};
  const state = {
    components: [], wires: [], selected: null, selectedWire: null, selectedIds: [], layer: null,
    tool: 'select', placeType: null, pendingWire: null, simulation: true,
    camera: {x:0,y:0,zoom:1}, spaceDown: false, panning: null, drag: null,
    undo: [], redo: [], lastAnalysis: null, truthRows: [], nextId: 1
  };

  const clone = (value) => JSON.parse(JSON.stringify(value));
  const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
  const snap = (v) => Math.round(v / GRID) * GRID;
  const nodeKey = (p) => `${Math.round(p.x)},${Math.round(p.y)}`;
  const samePoint = (a,b) => Math.round(a.x) === Math.round(b.x) && Math.round(a.y) === Math.round(b.y);
  const round3 = (v) => Math.round(v * 1000) / 1000;

  function projectData() {
    const layer=state.layer?{dataUrl:state.layer.dataUrl,x:state.layer.x,y:state.layer.y,scale:state.layer.scale,opacity:state.layer.opacity,visible:state.layer.visible}:null;
    return {format:'ctt-browser-project',version:1,components:clone(state.components),wires:clone(state.wires),layer};
  }
  function remember(before = projectData()) {
    state.undo.push(JSON.stringify(before));
    if (state.undo.length > 80) state.undo.shift();
    state.redo.length = 0;
    updateHistoryButtons();
  }
  function updateHistoryButtons() {
    $('cttUndoBtn').disabled = !state.undo.length;
    $('cttRedoBtn').disabled = !state.redo.length;
    $('cttUndoBtn').style.opacity = state.undo.length ? '1' : '.45';
    $('cttRedoBtn').style.opacity = state.redo.length ? '1' : '.45';
  }
  function restoreData(data, clearHistory = true) {
    if (!data || data.format !== 'ctt-browser-project' || !Array.isArray(data.components) || !Array.isArray(data.wires)) {
      throw new Error('This is not a supported CTT Lab project JSON file.');
    }
    const components = data.components.filter(c => c && TYPES.includes(c.type) && Number.isFinite(c.x) && Number.isFinite(c.y));
    if (components.length > 1500 || data.wires.length > 5000) throw new Error('Project is too large for the browser editor.');
    state.components = components.map((c,i) => ({id:String(c.id || `C${i+1}`),type:c.type,x:clamp(c.x,-5000,5000),y:clamp(c.y,-5000,5000),name:String(c.name || `${LABELS[c.type]}_${i+1}`).slice(0,40),inputValue:c.inputValue ? 1 : 0,rotation:((Number(c.rotation)||0)%360+360)%360,group:c.group?String(c.group).slice(0,32):null}));
    state.wires = data.wires.map((w,i) => ({id:String(w.id || `W${i+1}`),a:{x:clamp(Number(w.a?.x)||0,-5000,5000),y:clamp(Number(w.a?.y)||0,-5000,5000)},b:{x:clamp(Number(w.b?.x)||0,-5000,5000),y:clamp(Number(w.b?.y)||0,-5000,5000)}})).filter(w=>!samePoint(w.a,w.b));
    state.nextId = 1 + Math.max(0,...state.components.map(c=>parseInt(String(c.id).replace(/\D/g,''),10)||0),...state.wires.map(w=>parseInt(String(w.id).replace(/\D/g,''),10)||0));
    state.selected = null; state.selectedWire = null; state.selectedIds = []; state.pendingWire = null;
    loadReferenceLayer(data.layer || null);
    if (clearHistory) { state.undo.length=0; state.redo.length=0; }
    state.lastAnalysis = null; state.truthRows=[]; updateHistoryButtons(); renderAll();
  }
  function makeId(prefix) { return `${prefix}${state.nextId++}`; }
  function status(message) { $('cttStatus').textContent = message; }
  function componentById(id) { return state.components.find(c=>c.id===id); }

  function rotateVector(x,y,deg) {
    const a = (deg || 0) * Math.PI / 180;
    return {x:Math.round(x*Math.cos(a)-y*Math.sin(a)),y:Math.round(x*Math.sin(a)+y*Math.cos(a))};
  }
  function terminalOffsets(c) {
    switch(c.type) {
      case 'pmos': case 'nmos': return {G:{x:-38,y:0},S:{x:0,y:-36},D:{x:0,y:36}};
      case 'vcc': case 'pullup': return {P:{x:0,y:26}};
      case 'gnd': case 'pulldown': return {P:{x:0,y:-26}};
      case 'input': return {P:{x:34,y:0}};
      case 'output': return {P:{x:-34,y:0}};
      default: return {};
    }
  }
  function terminals(c) {
    const out=[];
    for (const [pin,offset] of Object.entries(terminalOffsets(c))) {
      const r=rotateVector(offset.x,offset.y,c.rotation||0);
      out.push({id:c.id,pin,x:c.x+r.x,y:c.y+r.y});
    }
    return out;
  }
  function term(c,pin) { const t=terminals(c).find(v=>v.pin===pin); return t ? {x:t.x,y:t.y} : {x:c.x,y:c.y}; }
  function addComponent(type,x,y,name) {
    if (!TYPES.includes(type)) return;
    remember();
    const c={id:makeId('C'),type,x:snap(x),y:snap(y),name:name || `${LABELS[type]}_${state.components.filter(v=>v.type===type).length+1}`,inputValue:0,rotation:0};
    state.components.push(c); state.selected=c.id; state.selectedIds=[c.id]; state.selectedWire=null; state.placeType=null; state.tool='select'; state.truthRows=[];
    $('cttTruthTable').innerHTML=''; $('cttTruthSummary').textContent='Circuit changed. Generate the truth table again.';
    setToolButtons(); status(`${LABELS[type]} placed. Connect its terminal pins with the Wire tool.`); renderAll();
  }
  function addWire(a,b) {
    if (!a || !b || samePoint(a,b)) return;
    remember();
    state.wires.push({id:makeId('W'),a:{x:snap(a.x),y:snap(a.y)},b:{x:snap(b.x),y:snap(b.y)}});
    state.truthRows=[]; $('cttTruthTable').innerHTML=''; $('cttTruthSummary').textContent='Circuit changed. Generate the truth table again.';
    state.selectedWire=state.wires[state.wires.length-1].id; state.selected=null; state.selectedIds=[];
    state.lastAnalysis=null; renderAll();
  }
  function moveComponent(c,dx,dy) {
    if (!dx && !dy) return;
    const old=terminals(c).map(t=>({x:t.x,y:t.y}));
    c.x=snap(c.x+dx); c.y=snap(c.y+dy);
    const next=terminals(c);
    old.forEach((p,i)=>{
      const q=next[i];
      for (const w of state.wires) {
        if (samePoint(w.a,p)) {w.a.x=q.x;w.a.y=q.y;}
        if (samePoint(w.b,p)) {w.b.x=q.x;w.b.y=q.y;}
      }
    });
  }
  function rotateSelected() {
    const c=componentById(state.selected); if (!c || state.selectedIds.length>1) return;
    remember();
    const old=terminals(c).map(t=>({x:t.x,y:t.y}));
    c.rotation=((c.rotation||0)+90)%360; state.truthRows=[]; $('cttTruthTable').innerHTML=''; $('cttTruthSummary').textContent='Circuit changed. Generate the truth table again.';
    const next=terminals(c);
    old.forEach((p,i)=>{
      const q=next[i];
      for (const w of state.wires) {
        if (samePoint(w.a,p)) {w.a.x=q.x;w.a.y=q.y;}
        if (samePoint(w.b,p)) {w.b.x=q.x;w.b.y=q.y;}
      }
    });
    renderAll(); status(`${c.name} rotated to ${c.rotation}°; attached wires followed the pins.`);
  }
  function deleteSelected() {
    const selectedIds=state.selectedIds.length?state.selectedIds:(state.selected?[state.selected]:[]);
    if (selectedIds.length) {
      const targets=state.components.filter(c=>selectedIds.includes(c.id)); if (!targets.length) return;
      remember();
      const pins=targets.flatMap(terminals);
      state.wires=state.wires.filter(w=>!pins.some(p=>samePoint(w.a,p)||samePoint(w.b,p)));
      state.components=state.components.filter(c=>!selectedIds.includes(c.id));
      state.selected=null; state.selectedIds=[]; state.truthRows=[]; $('cttTruthTable').innerHTML=''; $('cttTruthSummary').textContent='Circuit changed. Generate the truth table again.';
      state.lastAnalysis=null; status(`${targets.length} component(s) removed.`);
    } else if (state.selectedWire) {
      remember(); state.wires=state.wires.filter(w=>w.id!==state.selectedWire); state.selectedWire=null; state.lastAnalysis=null; state.truthRows=[]; $('cttTruthTable').innerHTML=''; $('cttTruthSummary').textContent='Circuit changed. Generate the truth table again.'; status('Wire removed.');
    } else return;
    renderAll();
  }

  function worldPoint(event) {
    const r=canvas.getBoundingClientRect();
    const sx=(event.clientX-r.left)*(W/r.width), sy=(event.clientY-r.top)*(H/r.height);
    return {x:(sx-state.camera.x)/state.camera.zoom,y:(sy-state.camera.y)/state.camera.zoom,sx,sy};
  }
  function screenPoint(world) {return {x:world.x*state.camera.zoom+state.camera.x,y:world.y*state.camera.zoom+state.camera.y};}
  function nearestSnap(p) {
    let best=null,bestD=30;
    for (const c of state.components) for (const t of terminals(c)) {
      const d=Math.hypot(t.x-p.x,t.y-p.y); if(d<bestD){bestD=d;best={x:t.x,y:t.y};}
    }
    for (const w of state.wires) for (const q of [w.a,w.b]) {
      const d=Math.hypot(q.x-p.x,q.y-p.y); if(d<bestD){bestD=d;best={x:q.x,y:q.y};}
    }
    return best || {x:snap(p.x),y:snap(p.y)};
  }
  function distanceToSegment(p,a,b) {
    const dx=b.x-a.x,dy=b.y-a.y,den=dx*dx+dy*dy;
    if(!den) return Math.hypot(p.x-a.x,p.y-a.y);
    const t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/den,0,1);
    return Math.hypot(p.x-(a.x+t*dx),p.y-(a.y+t*dy));
  }
  function hitComponent(p) {
    let best=null,dist=Infinity;
    for(const c of [...state.components].reverse()){
      const radius=(c.type==='pmos'||c.type==='nmos')?42:31;
      const d=Math.hypot(c.x-p.x,c.y-p.y);
      if(d<radius && d<dist){best=c;dist=d;}
    }
    return best;
  }
  function hitWire(p) {
    let best=null,dist=9;
    for(const w of state.wires){const d=distanceToSegment(p,w.a,w.b);if(d<dist){best=w;dist=d;}}
    return best;
  }

  class UnionFind {
    constructor(){this.p=new Map();}
    find(x){if(!this.p.has(x))this.p.set(x,x);const p=this.p.get(x);if(p!==x)this.p.set(x,this.find(p));return this.p.get(x);}
    union(a,b){const ra=this.find(a),rb=this.find(b);if(ra!==rb)this.p.set(rb,ra);}
  }
  function analyseCircuit() {
    let active=new Set(); let finalUF=null, finalValues=new Map(), conflicts=[];
    const trans=state.components.filter(c=>c.type==='pmos'||c.type==='nmos');
    const allNodes=[];
    for(const c of state.components) for(const t of terminals(c)) allNodes.push({key:nodeKey(t),c,pin:t.pin});
    for(const w of state.wires){allNodes.push({key:nodeKey(w.a)});allNodes.push({key:nodeKey(w.b)});}
    for(let pass=0;pass<14;pass++){
      const uf=new UnionFind();
      allNodes.forEach(n=>uf.find(n.key));
      for(const w of state.wires) uf.union(nodeKey(w.a),nodeKey(w.b));
      for(const c of trans) if(active.has(c.id)) uf.union(nodeKey(term(c,'S')),nodeKey(term(c,'D')));
      const drivers=new Map();
      function drive(point,value,kind,label){const root=uf.find(nodeKey(point));if(!drivers.has(root))drivers.set(root,{strong:[],weak:[],labels:[]});const d=drivers.get(root);(kind==='strong'?d.strong:d.weak).push(value);d.labels.push(label);}
      for(const c of state.components){
        if(c.type==='vcc')drive(term(c,'P'),1,'strong',c.name);
        else if(c.type==='gnd')drive(term(c,'P'),0,'strong',c.name);
        else if(c.type==='input')drive(term(c,'P'),c.inputValue?1:0,'strong',c.name);
        else if(c.type==='pullup')drive(term(c,'P'),1,'weak',c.name);
        else if(c.type==='pulldown')drive(term(c,'P'),0,'weak',c.name);
      }
      const values=new Map(); conflicts=[];
      for(const [root,d] of drivers){
        const hi=d.strong.includes(1),lo=d.strong.includes(0);
        if(hi&&lo){values.set(root,'X');conflicts.push({root,labels:d.labels});}
        else if(hi)values.set(root,1);
        else if(lo)values.set(root,0);
        else {
          const wh=d.weak.includes(1),wl=d.weak.includes(0);
          values.set(root,wh&&wl?'X':wh?1:wl?0:'Z');
          if(wh&&wl)conflicts.push({root,labels:d.labels});
        }
      }
      const next=new Set();
      for(const c of trans){const g=values.get(uf.find(nodeKey(term(c,'G'))));if((c.type==='pmos'&&g===0)||(c.type==='nmos'&&g===1))next.add(c.id);}
      finalUF=uf;finalValues=values;
      if(next.size===active.size && [...next].every(v=>active.has(v))) break;
      active=next;
    }
    const nodeStates=new Map();
    for(const n of allNodes){const root=finalUF.find(n.key);nodeStates.set(n.key,finalValues.has(root)?finalValues.get(root):'Z');}
    const outputs=state.components.filter(c=>c.type==='output').map(c=>({component:c,value:nodeStates.get(nodeKey(term(c,'P')))??'Z'}));
    return {active,nodeStates,outputs,conflicts,uf:finalUF};
  }
  function stateLabel(v) {return v===1?'HIGH':v===0?'LOW':v==='X'?'CONFLICT':v==='Z'?'FLOATING':'UNKNOWN';}
  function stateClass(v) {return v===1?'high':v===0?'low':'unknown';}
  function valColor(v) {return v===1?COLORS.high:v===0?COLORS.low:COLORS.unknown;}
  function getNodeVal(analysis,p){return analysis?.nodeStates?.get(nodeKey(p))??'Z';}

  function renderAll() {
    if(state.simulation) state.lastAnalysis=analyseCircuit(); else state.lastAnalysis=null;
    draw(); renderInspector(); renderSignals(); renderMosAnalyzer(); renderCounts(); renderTruthTable(); updateHistoryButtons();
  }
  function setTool(name,type=null) {
    state.tool=name; state.placeType=type; state.pendingWire=null; setToolButtons();
    if(name==='wire') status('WIRE TOOL: click a component terminal, then click another terminal or junction.');
    else if(type) status(`Place ${LABELS[type]}: click a clear point on the canvas.`);
    else status('SELECT TOOL: click and drag components. Use Delete to remove a selected object.');
  }
  function setToolButtons() {
    document.querySelectorAll('[data-ctt-tool]').forEach(b=>b.classList.toggle('active',b.dataset.cttTool===state.tool));
    document.querySelectorAll('[data-ctt-add]').forEach(b=>b.classList.toggle('active',b.dataset.cttAdd===state.placeType));
    canvas.classList.toggle('wire-mode',state.tool==='wire');canvas.classList.toggle('select-mode',state.tool==='select');
  }

  function loadReferenceLayer(layer) {
    state.layer=null;
    if(!layer?.dataUrl){updateLayerInfo();return;}
    const img=new Image();
    img.onload=()=>{state.layer={dataUrl:layer.dataUrl,image:img,x:Number(layer.x)||80,y:Number(layer.y)||60,scale:Number(layer.scale)||Math.min(900/img.width,600/img.height,1),opacity:clamp(Number(layer.opacity??.45),0,1),visible:layer.visible!==false};updateLayerInfo();draw();};
    img.onerror=()=>{state.layer=null;updateLayerInfo('Image layer could not be decoded.');};
    img.src=layer.dataUrl;
  }
  function updateLayerInfo(message) {
    const el=$('cttLayerInfo');
    if(message){el.textContent=message;return;}
    if(!state.layer){el.textContent='No reference image loaded. Add a microscope image to trace its metal or silicon paths.';$('cttLayerToggleBtn').textContent='SHOW LAYER';$('cttLayerToggleBtn').disabled=true;return;}
    el.textContent=`${state.layer.image.width} × ${state.layer.image.height}px · ${state.layer.visible?'VISIBLE':'HIDDEN'} · ${Math.round(state.layer.opacity*100)}% opacity`;
    $('cttLayerOpacity').value=Math.round(state.layer.opacity*100);
    $('cttLayerToggleBtn').textContent=state.layer.visible?'HIDE LAYER':'SHOW LAYER';$('cttLayerToggleBtn').disabled=false;
  }
  function drawReferenceLayer() {
    const l=state.layer;if(!l||!l.visible||!l.image?.complete)return;
    ctx.save();ctx.globalAlpha=l.opacity;ctx.drawImage(l.image,l.x,l.y,l.image.width*l.scale,l.image.height*l.scale);ctx.restore();
  }
  function drawGroupOutlines() {
    const groups=new Map();
    for(const c of state.components)if(c.group){if(!groups.has(c.group))groups.set(c.group,[]);groups.get(c.group).push(c);}
    for(const [name,items] of groups){
      const xs=items.map(c=>c.x),ys=items.map(c=>c.y);const x=Math.min(...xs)-70,y=Math.min(...ys)-65,w=Math.max(...xs)-Math.min(...xs)+140,h=Math.max(...ys)-Math.min(...ys)+125;
      ctx.save();ctx.strokeStyle='rgba(111,191,185,.65)';ctx.lineWidth=1.2/state.camera.zoom;ctx.setLineDash([7/state.camera.zoom,5/state.camera.zoom]);ctx.strokeRect(x,y,w,h);ctx.setLineDash([]);ctx.fillStyle='rgba(111,191,185,.12)';ctx.fillRect(x,y-17,Math.max(90,name.length*7+16),16);ctx.fillStyle='#83cfc3';ctx.font=`${10/state.camera.zoom}px monospace`;ctx.fillText(name,x+7,y-5);ctx.restore();
    }
  }
  function fitView() {
    const points=state.components.map(c=>({x:c.x,y:c.y}));
    if(state.layer&&state.layer.visible){points.push({x:state.layer.x,y:state.layer.y},{x:state.layer.x+state.layer.image.width*state.layer.scale,y:state.layer.y+state.layer.image.height*state.layer.scale});}
    if(!points.length){state.camera={x:0,y:0,zoom:1};draw();return;}
    const minX=Math.min(...points.map(p=>p.x)),maxX=Math.max(...points.map(p=>p.x)),minY=Math.min(...points.map(p=>p.y)),maxY=Math.max(...points.map(p=>p.y));
    const zoom=clamp(Math.min((W-150)/Math.max(1,maxX-minX+140),(H-130)/Math.max(1,maxY-minY+120)),.35,1.8);
    state.camera.zoom=zoom;state.camera.x=W/2-((minX+maxX)/2)*zoom;state.camera.y=H/2-((minY+maxY)/2)*zoom;draw();status('View fitted to the current circuit and reference layer.');
  }

  function groupSelected() {
    const ids=state.selectedIds.length?state.selectedIds:(state.selected?[state.selected]:[]);
    if(ids.length<2){status('Select at least two components with Shift-click before grouping them.');return;}
    const name=window.prompt('Name this logical circuit group (for example: ALU_SLICE):','GROUP_'+(state.components.filter(c=>c.group).length+1));
    if(!name||!name.trim())return;
    remember();for(const id of ids){const c=componentById(id);if(c)c.group=name.trim().slice(0,32);}renderAll();status(`Grouped ${ids.length} components as “${name.trim()}”. Groups are visual/logical labels; simulation remains flat.`);
  }

  function drawGrid() {
    ctx.save();ctx.setTransform(state.camera.zoom,0,0,state.camera.zoom,state.camera.x,state.camera.y);
    const left=(-state.camera.x/state.camera.zoom),top=(-state.camera.y/state.camera.zoom);
    const right=left+W/state.camera.zoom,bottom=top+H/state.camera.zoom;
    ctx.lineWidth=1/state.camera.zoom;ctx.strokeStyle='rgba(83,116,135,.11)';
    for(let x=Math.floor(left/GRID)*GRID;x<right;x+=GRID){ctx.beginPath();ctx.moveTo(x,top);ctx.lineTo(x,bottom);ctx.stroke();}
    for(let y=Math.floor(top/GRID)*GRID;y<bottom;y+=GRID){ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(right,y);ctx.stroke();}
    ctx.restore();
  }
  function drawWire(w) {
    const a=w.a,b=w.b;const selected=w.id===state.selectedWire;
    const value=state.lastAnalysis?getNodeVal(state.lastAnalysis,a):'Z';
    ctx.save();ctx.strokeStyle=state.simulation?valColor(value):(selected?COLORS.selected:COLORS.wire);ctx.lineWidth=(selected?3.5:2.3)/(state.camera.zoom||1);ctx.lineCap='round';
    if(!selected && value==='Z')ctx.setLineDash([5/(state.camera.zoom||1),4/(state.camera.zoom||1)]);
    ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.setLineDash([]);
    for(const p of [a,b]){ctx.beginPath();ctx.arc(p.x,p.y,2.6/(state.camera.zoom||1),0,Math.PI*2);ctx.fillStyle=selected?COLORS.selected:'#88a0ad';ctx.fill();}
    ctx.restore();
  }
  function drawPort(x,y,label,active) {
    ctx.save();ctx.beginPath();ctx.arc(x,y,4.2,0,Math.PI*2);ctx.fillStyle=active?'#f2c57a':'#0c1a25';ctx.fill();ctx.strokeStyle=active?'#f2c57a':'#82a0ae';ctx.lineWidth=1.3;ctx.stroke();
    if(label){ctx.font='10px monospace';ctx.fillStyle='#90a8b4';ctx.fillText(label,x+7,y-6);}
    ctx.restore();
  }
  function drawMos(c,active) {
    const selected=state.selectedIds.includes(c.id)||c.id===state.selected; const rotation=c.rotation||0;
    ctx.save();ctx.translate(c.x,c.y);ctx.rotate(rotation*Math.PI/180);
    ctx.strokeStyle=selected?COLORS.selected:'#8ba5b2';ctx.lineWidth=2.3;ctx.lineCap='round';
    // source and drain pins
    ctx.beginPath();ctx.moveTo(0,-36);ctx.lineTo(0,-17);ctx.moveTo(0,17);ctx.lineTo(0,36);ctx.stroke();
    // channel body and gate
    ctx.strokeStyle=active?COLORS.high:(selected?COLORS.selected:'#9db2bc');ctx.lineWidth=active?4:3;
    ctx.beginPath();ctx.moveTo(0,-16);ctx.lineTo(0,16);ctx.stroke();
    ctx.strokeStyle='#8ba5b2';ctx.lineWidth=2.3;ctx.beginPath();ctx.moveTo(-38,0);ctx.lineTo(-18,0);ctx.moveTo(-15,-15);ctx.lineTo(-15,15);ctx.stroke();
    if(c.type==='pmos'){ctx.beginPath();ctx.arc(-10,0,5,0,Math.PI*2);ctx.fillStyle='#0d1b26';ctx.fill();ctx.strokeStyle='#8ba5b2';ctx.lineWidth=1.8;ctx.stroke();}
    if(selected){ctx.setLineDash([3,3]);ctx.strokeStyle='rgba(240,189,114,.6)';ctx.lineWidth=1;ctx.beginPath();ctx.arc(0,0,49,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);}
    ctx.restore();
    ctx.save();ctx.fillStyle=selected?COLORS.selected:'#c2d1d7';ctx.font='10px monospace';ctx.textAlign='center';ctx.fillText(c.name,c.x,c.y+57);ctx.fillStyle=active?COLORS.high:COLORS.muted;ctx.fillText(active?'ON':'OFF',c.x,c.y+70);ctx.restore();
    for(const t of terminals(c)){const activePort=(state.tool==='wire');drawPort(t.x,t.y,t.pin,activePort);}
  }
  function drawSimple(c) {
    const selected=state.selectedIds.includes(c.id)||c.id===state.selected;const r=c.rotation||0;const labels={vcc:'VCC',gnd:'GND',input:'IN',output:'OUT',pullup:'PULL-UP',pulldown:'PULL-DOWN'};
    ctx.save();ctx.translate(c.x,c.y);ctx.rotate(r*Math.PI/180);
    ctx.lineWidth=2;ctx.strokeStyle=selected?COLORS.selected:'#91a8b4';ctx.fillStyle='#142b39';
    if(c.type==='vcc'){
      ctx.beginPath();ctx.moveTo(0,-16);ctx.lineTo(-12,4);ctx.lineTo(12,4);ctx.closePath();ctx.fill();ctx.stroke();ctx.beginPath();ctx.moveTo(0,4);ctx.lineTo(0,26);ctx.stroke();
    } else if(c.type==='gnd'){
      ctx.beginPath();ctx.moveTo(0,-26);ctx.lineTo(0,-5);ctx.moveTo(-15,-5);ctx.lineTo(15,-5);ctx.moveTo(-10,1);ctx.lineTo(10,1);ctx.moveTo(-5,7);ctx.lineTo(5,7);ctx.stroke();
    } else if(c.type==='input'||c.type==='output'){
      const out=c.type==='output';ctx.beginPath();ctx.roundRect(out?-28:-8,-16,36,32,4);ctx.fill();ctx.stroke();
      ctx.fillStyle=COLORS.text;ctx.font='bold 11px monospace';ctx.textAlign='center';ctx.fillText(c.type==='input'?(c.inputValue?'1':'0'):'OUT',out? -10:10,4);
      if(c.type==='input'){ctx.fillStyle=c.inputValue?COLORS.high:COLORS.low;ctx.fillRect(13,-3,6,6);}
    } else {
      // weak pull device / resistor symbol
      ctx.beginPath();ctx.moveTo(0,c.type==='pullup'? -13:-26);ctx.lineTo(0,c.type==='pullup'?-5:-15);ctx.lineTo(-8,c.type==='pullup'?0:-10);ctx.lineTo(8,c.type==='pullup'?8: -2);ctx.lineTo(-8,c.type==='pullup'?16:6);ctx.lineTo(0,c.type==='pullup'?21:15);ctx.lineTo(0,c.type==='pullup'?26:26);ctx.stroke();
    }
    ctx.restore();
    ctx.save();ctx.fillStyle=selected?COLORS.selected:'#b4c6cd';ctx.font='10px monospace';ctx.textAlign='center';ctx.fillText(c.name,c.x,c.y+42);ctx.restore();
    for(const t of terminals(c))drawPort(t.x,t.y,t.pin,state.tool==='wire');
  }
  function draw() {
    ctx.clearRect(0,0,W,H);ctx.fillStyle='#0a1520';ctx.fillRect(0,0,W,H);drawGrid();
    ctx.save();ctx.setTransform(state.camera.zoom,0,0,state.camera.zoom,state.camera.x,state.camera.y);
    drawReferenceLayer(); drawGroupOutlines();
    for(const w of state.wires)drawWire(w);
    if(state.pendingWire){ctx.save();ctx.strokeStyle=COLORS.selected;ctx.lineWidth=2/state.camera.zoom;ctx.setLineDash([5/state.camera.zoom,4/state.camera.zoom]);ctx.beginPath();ctx.moveTo(state.pendingWire.x,state.pendingWire.y);ctx.lineTo(state.pendingWire.previewX??state.pendingWire.x,state.pendingWire.previewY??state.pendingWire.y);ctx.stroke();ctx.restore();}
    for(const c of state.components){
      const active=state.lastAnalysis?.active?.has(c.id)||false;
      if(c.type==='pmos'||c.type==='nmos')drawMos(c,active);else drawSimple(c);
    }
    ctx.restore();
    $('cttCameraLabel').textContent=`ZOOM ${Math.round(state.camera.zoom*100)}% · PAN WITH SPACE + DRAG`;
  }

  function renderInspector() {
    const box=$('cttInspector'),extra=$('cttInputInspector');extra.innerHTML='';
    const c=componentById(state.selected);
    if(state.selectedIds.length>1){box.innerHTML=`<div class="ctt-inspector-row"><span>SELECTION</span><b>${state.selectedIds.length} COMPONENTS</b></div><div class="ctt-empty">Shift-click to add or remove items. Group Selected assigns a named logical group to this selection.</div>`;return;}
    if(!c){
      box.innerHTML=state.selectedWire?`<div class="ctt-inspector-row"><span>WIRE</span><b>${state.selectedWire}</b></div><div class="ctt-empty">Straight connection between two electrical nodes.</div>`:'<div class="ctt-inspector-empty">Select a transistor, pin, or power component to inspect it.</div>';
      return;
    }
    const analysis=state.lastAnalysis;const on=analysis?.active?.has(c.id);
    box.innerHTML=`<div class="ctt-inspector-row"><span>TYPE</span><b>${LABELS[c.type]}</b></div><div class="ctt-inspector-row"><span>ID</span><b>${c.id}</b></div><div class="ctt-inspector-row"><span>POSITION</span><b>${c.x}, ${c.y}</b></div><div class="ctt-inspector-row"><span>ROTATION</span><b>${c.rotation||0}°</b></div>${c.group?`<div class="ctt-inspector-row"><span>GROUP</span><b>${escapeText(c.group)}</b></div>`:''}${c.type==='pmos'||c.type==='nmos'?`<div class="ctt-inspector-row"><span>CHANNEL</span><b>${on?'CONDUCTING':'OPEN'}</b></div>`:''}`;
    const label=document.createElement('label');label.textContent='COMPONENT NAME';
    const input=document.createElement('input');input.value=c.name;input.maxLength=40;input.addEventListener('change',()=>{remember();c.name=input.value.trim()||c.name;renderAll();});
    extra.append(label,input);
    if(c.type==='input'){
      const button=document.createElement('button');button.className='ctt-input-toggle';button.textContent=`SET INPUT ${c.inputValue?'LOW 0':'HIGH 1'}`;button.addEventListener('click',()=>toggleInput(c.id));extra.append(button);
    }
  }
  function renderSignals() {
    const box=$('cttOutputSignals');const outputs=state.components.filter(c=>c.type==='output');
    if(!outputs.length){box.innerHTML='<div class="ctt-empty">Add an output pin to monitor a net.</div>';}
    else box.innerHTML=outputs.map(c=>{const v=state.lastAnalysis?getNodeVal(state.lastAnalysis,term(c,'P')):'Z';return `<div class="ctt-signal"><span>${escapeText(c.name)}</span><b class="${stateClass(v)}">${stateLabel(v)}</b></div>`;}).join('');
    const ins=$('cttInputControls');const inputs=state.components.filter(c=>c.type==='input');
    if(!inputs.length)ins.innerHTML='<div class="ctt-empty">Add an input pin to drive the circuit.</div>';
    else ins.innerHTML=inputs.map(c=>`<div class="ctt-input-control"><span>${escapeText(c.name)} · ${c.inputValue?'HIGH':'LOW'}</span><button data-ctt-toggle="${c.id}">${c.inputValue?'1 → 0':'0 → 1'}</button></div>`).join('');
    ins.querySelectorAll('[data-ctt-toggle]').forEach(b=>b.addEventListener('click',()=>toggleInput(b.dataset.cttToggle)));
  }
  function renderMosAnalyzer() {
    const box=$('cttMosAnalyzer');const trans=state.components.filter(c=>c.type==='pmos'||c.type==='nmos');
    if(!trans.length){box.textContent='No MOS transistors in the current project.';return;}
    if(!state.lastAnalysis){box.textContent='Simulation paused. Press SIMULATE to update signal states.';return;}
    const on=trans.filter(c=>state.lastAnalysis.active.has(c.id));
    const off=trans.filter(c=>!state.lastAnalysis.active.has(c.id));
    const conflicts=state.lastAnalysis.conflicts.length;
    box.innerHTML=`<div><b style="color:#e9a64b">${on.length} ON</b> · <b style="color:#8fa9b5">${off.length} OFF</b> · ${conflicts?`<b style="color:#dc8275">${conflicts} conflict(s)</b>`:'NO CONTENTION'}</div><div style="margin-top:6px">${on.length?`Conducting: ${on.map(c=>escapeText(c.name)).join(', ')}`:'No channels are currently conducting.'}</div>`;
  }
  function renderCounts() {$('cttComponentCount').textContent=`${state.components.length} COMPONENTS · ${state.wires.length} WIRES`;}
  function renderTruthTable() {
    if(!state.truthRows.length){$('cttTruthTable').innerHTML='';return;}
    const inputs=state.components.filter(c=>c.type==='input');const outputs=state.components.filter(c=>c.type==='output');
    const head=`<tr>${inputs.map(c=>`<th>${escapeText(c.name)}</th>`).join('')}${outputs.map(c=>`<th>${escapeText(c.name)}</th>`).join('')}</tr>`;
    $('cttTruthTable').innerHTML=`<table class="ctt-truth-table"><thead>${head}</thead><tbody>${state.truthRows.map(row=>`<tr>${row.input.map(v=>`<td class="${v?'one':''}">${v}</td>`).join('')}${row.output.map(v=>`<td class="${v===1?'one':''}">${v===1?'1':v===0?'0':v==='X'?'X':'Z'}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }
  function escapeText(text){return String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}

  function toggleInput(id) {
    const c=componentById(id);if(!c||c.type!=='input')return;
    remember();c.inputValue=c.inputValue?0:1;state.truthRows=[];renderAll();status(`${c.name} driven ${c.inputValue?'HIGH (1)':'LOW (0)'}.`);
  }
  function generateTruthTable() {
    const inputs=state.components.filter(c=>c.type==='input').sort((a,b)=>a.name.localeCompare(b.name));
    const outputs=state.components.filter(c=>c.type==='output').sort((a,b)=>a.name.localeCompare(b.name));
    if(!inputs.length||!outputs.length){$('cttTruthSummary').textContent='Add at least one input and one output pin before generating a truth table.';return;}
    if(inputs.length>5){$('cttTruthSummary').textContent=`${inputs.length} inputs found. The table is limited to 5 inputs (32 combinations) to keep it readable.`;return;}
    const original=inputs.map(c=>c.inputValue);const rows=[];
    for(let mask=0;mask<(1<<inputs.length);mask++){
      inputs.forEach((c,i)=>c.inputValue=(mask>>(inputs.length-1-i))&1);
      const a=analyseCircuit();
      rows.push({input:inputs.map(c=>c.inputValue),output:outputs.map(c=>getNodeVal(a,term(c,'P')))});
    }
    inputs.forEach((c,i)=>c.inputValue=original[i]);
    state.truthRows=rows;state.lastAnalysis=analyseCircuit();renderAll();
    $('cttTruthSummary').textContent=`${rows.length} input combinations · ${inputs.length} input(s) · ${outputs.length} output(s). X = contention, Z = floating.`;
    status(`Generated ${rows.length}-row truth table.`);
  }

  function saveJSON() {
    const blob=new Blob([JSON.stringify(projectData(),null,2)],{type:'application/json'});downloadBlob(blob,'ctt-project.json');status('Project JSON exported.');
  }
  function downloadBlob(blob,name) {
    const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function buildVerilog() {
    const comps=state.components;const ins=comps.filter(c=>c.type==='input');const outs=comps.filter(c=>c.type==='output');
    const uf=new UnionFind();
    comps.forEach(c=>terminals(c).forEach(t=>uf.find(nodeKey(t))));
    state.wires.forEach(w=>{uf.find(nodeKey(w.a));uf.find(nodeKey(w.b));uf.union(nodeKey(w.a),nodeKey(w.b));});
    const roots=[...new Set([...uf.p.keys()].map(k=>uf.find(k)))];const net=new Map(roots.map((r,i)=>[r,`n${i}`]));
    const netAt=(c,p)=>net.get(uf.find(nodeKey(term(c,p))))||'n_unused';
    const clean=(s,i)=>{let n=String(s||`sig${i}`).replace(/[^A-Za-z0-9_$]/g,'_');if(!/^[A-Za-z_$]/.test(n))n='sig_'+n;return n;};
    const ports=[...ins.map((c,i)=>clean(c.name,`in${i}`)),...outs.map((c,i)=>clean(c.name,`out${i}`))];
    const wires=roots.map(r=>net.get(r));
    const lines=['// Generated from 4004 Microprocessor Lab — Circuit Tracer','// Switch-level MOS topology; transistor primitive order: (drain, source, gate).',`module ctt_netlist(${ports.join(', ')});`,...(ins.map((c,i)=>`  input ${clean(c.name,`in${i}`)};`)),...(outs.map((c,i)=>`  output ${clean(c.name,`out${i}`)};`)),`  wire ${wires.join(', ')};`,'  supply1 VDD;','  supply0 GND;'];
    comps.forEach((c,i)=>{
      if(c.type==='pmos')lines.push(`  pmos ${clean(c.name,`MP${i}`)} (${netAt(c,'D')}, ${netAt(c,'S')}, ${netAt(c,'G')});`);
      else if(c.type==='nmos')lines.push(`  nmos ${clean(c.name,`MN${i}`)} (${netAt(c,'D')}, ${netAt(c,'S')}, ${netAt(c,'G')});`);
      else if(c.type==='vcc')lines.push(`  assign ${netAt(c,'P')} = 1'b1;`);
      else if(c.type==='gnd')lines.push(`  assign ${netAt(c,'P')} = 1'b0;`);
      else if(c.type==='input')lines.push(`  assign ${netAt(c,'P')} = ${clean(c.name,`in${i}`)};`);
      else if(c.type==='output')lines.push(`  assign ${clean(c.name,`out${i}`)} = ${netAt(c,'P')};`);
      else if(c.type==='pullup')lines.push(`  pullup (${netAt(c,'P')});`);
      else if(c.type==='pulldown')lines.push(`  pulldown (${netAt(c,'P')});`);
    });
    lines.push('endmodule','');return lines.join('\n');
  }
  function showVerilog() {
    $('cttVerilogCode').textContent=buildVerilog();$('cttVerilogModal').classList.add('open');
  }

  function loadInverter() {
    state.components=[];state.wires=[];state.nextId=1;state.selected=null;state.selectedWire=null;state.selectedIds=[];state.truthRows=[];state.layer=null;updateLayerInfo();
    const c={};
    c.v=addSeed('vcc',600,150,'VDD');c.p=addSeed('pmos',600,270,'MP1');c.n=addSeed('nmos',600,455,'MN1');c.g=addSeed('gnd',600,590,'VSS');c.i=addSeed('input',250,365,'A');c.o=addSeed('output',900,365,'Y');
    const jGate={x:420,y:365},jOut={x:740,y:365};
    seedWire(term(c.v,'P'),term(c.p,'S'));
    seedWire(term(c.p,'D'),jOut);seedWire(term(c.n,'S'),jOut);seedWire(jOut,term(c.o,'P'));
    seedWire(term(c.n,'D'),term(c.g,'P'));
    seedWire(term(c.i,'P'),jGate);seedWire(jGate,term(c.p,'G'));seedWire(jGate,term(c.n,'G'));
    finishLoad('CMOS INVERTER · SWITCH-LEVEL NETLIST','Loaded a 1-input CMOS inverter. Toggle A: LOW should produce Y=HIGH; HIGH should produce Y=LOW.');
  }
  function addSeed(type,x,y,name){const c={id:makeId('C'),type,x,y,name,inputValue:0,rotation:0};state.components.push(c);return c;}
  function seedWire(a,b){if(!samePoint(a,b))state.wires.push({id:makeId('W'),a:{...a},b:{...b}});}
  function loadNand() {
    state.components=[];state.wires=[];state.nextId=1;state.selected=null;state.selectedWire=null;state.selectedIds=[];state.truthRows=[];state.layer=null;updateLayerInfo();const c={};
    c.v=addSeed('vcc',535,105,'VDD');c.g=addSeed('gnd',535,675,'VSS');
    c.pa=addSeed('pmos',420,220,'MP_A');c.pb=addSeed('pmos',650,220,'MP_B');
    c.na=addSeed('nmos',535,420,'MN_A');c.nb=addSeed('nmos',535,555,'MN_B');
    c.ia=addSeed('input',160,290,'A');c.ib=addSeed('input',160,470,'B');c.o=addSeed('output',900,330,'Y');
    const vRail={x:535,y:150},outNode={x:760,y:330},mid={x:535,y:490},aNode={x:300,y:330},bNode={x:330,y:470};
    seedWire(term(c.v,'P'),vRail);seedWire(vRail,term(c.pa,'S'));seedWire(vRail,term(c.pb,'S'));
    seedWire(term(c.pa,'D'),outNode);seedWire(term(c.pb,'D'),outNode);seedWire(outNode,term(c.na,'S'));seedWire(outNode,term(c.o,'P'));
    seedWire(term(c.na,'D'),mid);seedWire(mid,term(c.nb,'S'));seedWire(term(c.nb,'D'),term(c.g,'P'));
    seedWire(term(c.ia,'P'),aNode);seedWire(aNode,term(c.pa,'G'));seedWire(aNode,term(c.na,'G'));
    seedWire(term(c.ib,'P'),bNode);seedWire(bNode,term(c.pb,'G'));seedWire(bNode,term(c.nb,'G'));
    finishLoad('2-INPUT NAND · CMOS SWITCH-LEVEL NETLIST','Loaded a two-input NAND. Y is HIGH unless A and B are both HIGH; both NMOS devices must conduct to pull Y LOW.');
  }
  function addBlank(){state.components=[];state.wires=[];state.nextId=1;state.selected=null;state.selectedWire=null;state.selectedIds=[];state.truthRows=[];state.layer=null;updateLayerInfo();finishLoad('EMPTY PROJECT · PLACE COMPONENTS','Blank circuit ready. Add power, MOS transistors, inputs, outputs, then trace wires.');}
  function finishLoad(title,message){state.camera={x:0,y:0,zoom:1};state.undo.length=0;state.redo.length=0;state.pendingWire=null;state.simulation=true;$('cttCanvasTitle').textContent=title;$('cttTruthTable').innerHTML='';$('cttTruthSummary').textContent='Generate the truth table for up to 5 inputs.';renderAll();setTool('select');status(message);}

  // Canvas interaction
  canvas.addEventListener('pointerdown',event=>{
    if(event.button===2){event.preventDefault();return;}
    const p=worldPoint(event);
    if(state.spaceDown||event.button===1){state.panning={x:p.sx,y:p.sy,ox:state.camera.x,oy:state.camera.y};canvas.setPointerCapture(event.pointerId);return;}
    if(state.placeType){addComponent(state.placeType,p.x,p.y);canvas.setPointerCapture(event.pointerId);return;}
    if(state.tool==='wire'){
      const q=nearestSnap(p);
      if(!state.pendingWire){state.pendingWire={x:q.x,y:q.y,previewX:q.x,previewY:q.y};status(`Wire start set at ${q.x}, ${q.y}. Select the destination terminal.`);draw();}
      else {const start={x:state.pendingWire.x,y:state.pendingWire.y};if(!samePoint(start,q))addWire(start,q);state.pendingWire=null;status('Wire connected. Continue tracing or switch to Select.');renderAll();}
      return;
    }
    const c=hitComponent(p);
    if(c){
      if(event.shiftKey){
        const wasSelected=state.selectedIds.includes(c.id);
        if(wasSelected)state.selectedIds=state.selectedIds.filter(id=>id!==c.id);
        else state.selectedIds.push(c.id);
        state.selected=wasSelected?(state.selectedIds[state.selectedIds.length-1]||null):c.id;
        if(wasSelected){state.selectedWire=null;renderAll();return;}
      } else {
        if(!state.selectedIds.includes(c.id))state.selectedIds=[c.id];
        state.selected=c.id;
      }
      state.selectedWire=null;
      const before=projectData();state.drag={ids:[...state.selectedIds],px:p.x,py:p.y,moved:false,before};
      canvas.setPointerCapture(event.pointerId);renderAll();return;
    }
    const w=hitWire(p);
    if(w){state.selectedWire=w.id;state.selected=null;state.selectedIds=[];renderAll();return;}
    state.selected=null;state.selectedIds=[];state.selectedWire=null;renderAll();
  });
  canvas.addEventListener('pointermove',event=>{
    const p=worldPoint(event);
    if(state.panning){const sx=(event.clientX-canvas.getBoundingClientRect().left)*(W/canvas.getBoundingClientRect().width),sy=(event.clientY-canvas.getBoundingClientRect().top)*(H/canvas.getBoundingClientRect().height);state.camera.x=state.panning.ox+(sx-state.panning.x);state.camera.y=state.panning.oy+(sy-state.panning.y);draw();return;}
    if(state.drag){const dx=snap(p.x)-snap(state.drag.px),dy=snap(p.y)-snap(state.drag.py);if(dx||dy){state.drag.moved=true;for(const id of state.drag.ids){const c=componentById(id);if(c)moveComponent(c,dx,dy);}state.drag.px=p.x;state.drag.py=p.y;state.lastAnalysis=null;draw();}return;}
    if(state.pendingWire){const q=nearestSnap(p);state.pendingWire.previewX=q.x;state.pendingWire.previewY=q.y;draw();return;}
  });
  function finishPointer(){
    if(state.panning){state.panning=null;return;}
    if(state.drag){if(state.drag.moved){state.undo.push(JSON.stringify(state.drag.before));if(state.undo.length>80)state.undo.shift();state.redo.length=0;state.truthRows=[];$('cttTruthTable').innerHTML='';$('cttTruthSummary').textContent='Circuit changed. Generate the truth table again.';updateHistoryButtons();}state.drag=null;renderAll();}
  }
  canvas.addEventListener('pointerup',finishPointer);canvas.addEventListener('pointercancel',finishPointer);
  canvas.addEventListener('contextmenu',event=>{event.preventDefault();if(state.pendingWire){state.pendingWire=null;draw();status('Wire placement cancelled.');}});
  canvas.addEventListener('wheel',event=>{
    event.preventDefault();const p=worldPoint(event);const old=state.camera.zoom;const factor=event.deltaY<0?1.12:.89;const next=clamp(old*factor,.35,3.2);const sx=p.sx,sy=p.sy;const wx=p.x,wy=p.y;state.camera.zoom=next;state.camera.x=sx-wx*next;state.camera.y=sy-wy*next;draw();},{passive:false});
  window.addEventListener('keydown',event=>{
    if(event.code==='Space'&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)){state.spaceDown=true;event.preventDefault();}
    if(['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName))return;
    if(event.key==='Delete'||event.key==='Backspace'){deleteSelected();}
    if(event.key.toLowerCase()==='w'){setTool('wire');}
    if(event.key.toLowerCase()==='s'){setTool('select');}
    if(event.key.toLowerCase()==='r'){rotateSelected();}
    if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='z'){event.preventDefault();undo();}
    if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='y'){event.preventDefault();redo();}
  });
  window.addEventListener('keyup',event=>{if(event.code==='Space'){state.spaceDown=false;}});

  function undo(){if(!state.undo.length)return;state.redo.push(JSON.stringify(projectData()));const data=JSON.parse(state.undo.pop());restoreData(data,false);status('Undo completed.');}
  function redo(){if(!state.redo.length)return;state.undo.push(JSON.stringify(projectData()));const data=JSON.parse(state.redo.pop());restoreData(data,false);status('Redo completed.');}

  document.querySelectorAll('[data-ctt-tool]').forEach(b=>b.addEventListener('click',()=>setTool(b.dataset.cttTool)));
  document.querySelectorAll('[data-ctt-add]').forEach(b=>b.addEventListener('click',()=>setTool('select',b.dataset.cttAdd)));
  $('cttDeleteBtn').addEventListener('click',deleteSelected);$('cttRotateBtn').addEventListener('click',rotateSelected);$('cttGroupBtn').addEventListener('click',groupSelected);
  $('cttLayerLoadBtn').addEventListener('click',()=>$('cttLayerFile').click());
  $('cttLayerFile').addEventListener('change',event=>{const file=event.target.files?.[0];if(!file)return;const previousLayerState=projectData();if(file.size>15*1024*1024){status('Image too large. Choose a file smaller than 15 MB.');event.target.value='';return;}if(!file.type.startsWith('image/')){status('Choose a supported image file.');event.target.value='';return;}const reader=new FileReader();reader.onload=()=>{const dataUrl=String(reader.result);const img=new Image();img.onload=()=>{state.layer={dataUrl,image:img,x:60,y:40,scale:Math.min(1000/img.width,620/img.height,1),opacity:Number($('cttLayerOpacity').value)/100,visible:true};remember(previousLayerState);updateLayerInfo();draw();status(`Reference image loaded: ${file.name}. It is embedded in exported project JSON.`);};img.onerror=()=>status('Could not decode that image.');img.src=dataUrl;};reader.onerror=()=>status('Could not read image file.');reader.readAsDataURL(file);event.target.value='';});
  $('cttLayerOpacity').addEventListener('input',event=>{if(state.layer){state.layer.opacity=Number(event.target.value)/100;updateLayerInfo();draw();}});
  $('cttLayerToggleBtn').addEventListener('click',()=>{if(!state.layer)return;state.layer.visible=!state.layer.visible;updateLayerInfo();draw();});
  $('cttLayerClearBtn').addEventListener('click',()=>{if(state.layer){remember();state.layer=null;updateLayerInfo();draw();status('Reference image removed.');}});
  $('cttUndoBtn').addEventListener('click',undo);$('cttRedoBtn').addEventListener('click',redo);
  $('cttClearSelectionBtn').addEventListener('click',()=>{state.selected=null;state.selectedIds=[];state.selectedWire=null;renderAll();});
  $('cttSimulateBtn').addEventListener('click',()=>{state.simulation=!state.simulation;$('cttSimulateBtn').classList.toggle('active',state.simulation);$('cttSimulateBtn').textContent=state.simulation?'Ⅱ PAUSE SIM':'▶ SIMULATE';renderAll();status(state.simulation?'Switch-level simulation running.':'Simulation paused.');});
  $('cttTruthBtn').addEventListener('click',generateTruthTable);$('cttFitViewBtn').addEventListener('click',fitView);
  document.querySelector('[data-tab="circuits"]')?.addEventListener('click',()=>requestAnimationFrame(draw));
  $('cttLoadExampleBtn').addEventListener('click',()=>{const v=$('cttExampleSelect').value;if(v==='inverter')loadInverter();else if(v==='nand')loadNand();else addBlank();});
  $('cttSaveBtn').addEventListener('click',saveJSON);
  $('cttImportBtn').addEventListener('click',()=>$('cttImportFile').click());
  $('cttImportFile').addEventListener('change',async event=>{const file=event.target.files?.[0];if(!file)return;try{restoreData(JSON.parse(await file.text()));status(`Imported ${file.name}.`);}catch(e){status(`Import failed: ${e.message}`);}event.target.value='';});
  $('cttVerilogBtn').addEventListener('click',showVerilog);
  $('cttModalClose').addEventListener('click',()=>$('cttVerilogModal').classList.remove('open'));
  $('cttVerilogModal').addEventListener('click',e=>{if(e.target===$('cttVerilogModal'))$('cttVerilogModal').classList.remove('open');});
  $('cttCopyVerilog').addEventListener('click',async()=>{const txt=$('cttVerilogCode').textContent;try{await navigator.clipboard.writeText(txt);status('Verilog copied to clipboard.');}catch{status('Clipboard unavailable. Select and copy the Verilog text manually.');}});
  $('cttDownloadVerilog').addEventListener('click',()=>downloadBlob(new Blob([buildVerilog()],{type:'text/plain'}),'ctt-netlist.v'));

  // Initial project and CTT-style editor startup
  loadInverter();$('cttSimulateBtn').classList.add('active');$('cttSimulateBtn').textContent='Ⅱ PAUSE SIM';updateHistoryButtons();

  // Expose model hooks for optional browser-console experiments.
  window.ChipTracerLab=Object.freeze({project:projectData,analyse:analyseCircuit,loadInverter,loadNand,generateTruthTable,exportVerilog:buildVerilog,fitView,importProject:data=>restoreData(data)});
})();
