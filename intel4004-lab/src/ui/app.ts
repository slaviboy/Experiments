import { assemble } from '../core/assembler.ts';
import { I4004 } from '../core/processor.ts';
import { clamp, hex } from '../core/utils.ts';
import { CALC_PROGRAMS, EXAMPLES } from '../data/examples.ts';

declare global {
  interface Window {
    Intel4004Lab: Readonly<{ assemble: typeof assemble; I4004: typeof I4004; examples: string[] }>;
  }
}

/** Bind the existing learning, emulator studio, calculator and die UI. */
export function initLabApp(): void {
  const $ = (selector: string, root: ParentNode = document): any => root.querySelector(selector);
  const $$ = (selector: string, root: ParentNode = document): any[] => [...root.querySelectorAll(selector)];
  const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

// UI navigation
function showTab(name) {
  $$('.tab').forEach((tab) => tab.classList.toggle('active', tab.dataset.tab === name));
  $$('.tab-panel').forEach((panel) => panel.classList.toggle('active', panel.id === `${name}Panel`));
  if (name === 'hardware') drawDie();
  window.dispatchEvent(new CustomEvent<string>('lab:tabchange', { detail: name }));
}
$$('.tab').forEach((tab) => tab.addEventListener('click', () => showTab(tab.dataset.tab)));
$$('[data-tab-target]').forEach((button) => button.addEventListener('click', () => showTab(button.dataset.tabTarget)));
$$('[data-load-example]').forEach((button) => button.addEventListener('click', () => { loadStudioExample(button.dataset.loadExample); showTab('studio'); }));
document.addEventListener('lab:loadsource', (event) => {
  const detail = (event as CustomEvent<{ source?: string }>).detail || {};
  stopStudioRun();
  sourceEditor.value = String(detail.source || '');
  updateEditorLineCount();
  assembleStudio();
  showTab('studio');
});

// Studio state
let studioCpu = new I4004();
let studioAssembly = null;
let studioHistory = [];
let studioTrace = [];
let studioTimer = null;
let studioStopAddress = null;
let studioRunCount = 0;

const sourceEditor = $('#sourceEditor');
function loadStudioExample(name) {
  stopStudioRun();
  $('#exampleSelect').value = name;
  sourceEditor.value = EXAMPLES[name] || EXAMPLES.add;
  updateEditorLineCount();
  assembleStudio();
}

function updateEditorLineCount() {
  $('#editorLineCount').textContent = `${sourceEditor.value.split('\n').length} LINES`;
}
sourceEditor.addEventListener('input', updateEditorLineCount);

function setStudioStatus(text, state = 'idle') {
  $('#studioStatus').textContent = text;
  const dot = $('#studioStatusDot');
  dot.style.background = state === 'error' ? 'var(--red)' : state === 'good' ? 'var(--green)' : 'var(--teal)';
  $('#runLed').textContent = state === 'running' ? 'RUNNING' : state === 'complete' ? 'COMPLETE' : state === 'error' ? 'ERROR' : 'IDLE';
  $('#runLed').classList.toggle('running', state === 'running');
  $('#runLed').classList.toggle('halted', state === 'complete' || state === 'error');
}

function assembleStudio() {
  stopStudioRun();
  const result = assemble(sourceEditor.value);
  studioAssembly = result;
  const output = $('#assembleOutput');
  if (!result.ok) {
    output.innerHTML = `<div class="output-error">${result.errors.map(escapeHTML).join('<br>')}</div>`;
    setStudioStatus('Assembly failed', 'error');
    $('#stepBtn').disabled = $('#runBtn').disabled = $('#resetBtn').disabled = true;
    $('#stepBackBtn').disabled = true;
    return;
  }
  studioCpu = new I4004();
  studioCpu.loadProgram(result);
  studioCpu.regs[0] = parseInt($('#initialR0').value || '4', 10) & 15;
  studioCpu.regs[1] = parseInt($('#initialR1').value || '3', 10) & 15;
  studioHistory = [];
  studioTrace = [];
  studioRunCount = 0;
  studioStopAddress = Object.prototype.hasOwnProperty.call(result.symbols, 'DONE') ? result.symbols.DONE : (Object.prototype.hasOwnProperty.call(result.symbols, 'END') ? result.symbols.END : null);
  const listing = result.records.map((record) => `<div class="byte-row"><span class="byte-chip"><span>${hex(record.address, 3)}</span><b>${record.bytes.map((byte) => hex(byte, 2)).join(' ')}</b></span><span>${escapeHTML(record.mnemonic)} ${escapeHTML(record.args.join(', '))}</span></div>`).join('');
  output.innerHTML = `<div class="output-success">ASSEMBLY OK · ${result.used} BYTE${result.used === 1 ? '' : 'S'} · ENTRY $${hex(result.origin, 3)}</div>${listing}`;
  $('#stepBtn').disabled = $('#runBtn').disabled = $('#resetBtn').disabled = false;
  $('#stepBackBtn').disabled = true;
  setStudioStatus(`${result.used} ROM bytes loaded`, 'good');
  $('#romByteCount').textContent = `${result.used} BYTES LOADED`;
  renderStudio();
}

function escapeHTML(text) {
  return String(text).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function studioStep() {
  if (!studioAssembly) return;
  if (studioStopAddress !== null && studioCpu.pc === studioStopAddress && studioCpu.instructionCount > 0) {
    stopStudioRun(); setStudioStatus('Program reached DONE', 'complete'); return;
  }
  studioHistory.push(studioCpu.snapshot());
  if (studioHistory.length > 400) studioHistory.shift();
  const result = studioCpu.step();
  studioTrace.push(result);
  if (studioTrace.length > 90) studioTrace.shift();
  studioRunCount++;
  renderStudio();
  $('#stepBackBtn').disabled = studioHistory.length === 0;
  if (studioStopAddress !== null && studioCpu.pc === studioStopAddress) {
    stopStudioRun(); setStudioStatus('Program reached DONE', 'complete');
  } else if (studioRunCount > 2000) {
    stopStudioRun(); setStudioStatus('Step limit reached', 'complete');
  } else setStudioStatus(`${studioCpu.instructionCount} instruction${studioCpu.instructionCount === 1 ? '' : 's'} executed`, 'good');
}

function studioBack() {
  stopStudioRun();
  const state = studioHistory.pop();
  if (!state) return;
  studioCpu.restore(state);
  studioTrace.pop();
  studioRunCount = Math.max(0, studioRunCount - 1);
  renderStudio();
  $('#stepBackBtn').disabled = studioHistory.length === 0;
  setStudioStatus('Stepped back one instruction', 'good');
}

function startStudioRun() {
  if (!studioAssembly) return;
  if (studioTimer) { stopStudioRun(); setStudioStatus('Execution paused', 'good'); return; }
  $('#runBtn').textContent = 'Pause Ⅱ';
  setStudioStatus('Executing instructions', 'running');
  studioTimer = window.setInterval(() => {
    if (studioStopAddress !== null && studioCpu.pc === studioStopAddress && studioCpu.instructionCount > 0) {
      stopStudioRun(); setStudioStatus('Program reached DONE', 'complete'); return;
    }
    studioHistory.push(studioCpu.snapshot());
    const result = studioCpu.step();
    studioTrace.push(result); if (studioTrace.length > 90) studioTrace.shift();
    studioRunCount++;
    renderStudio();
    $('#stepBackBtn').disabled = studioHistory.length === 0;
    if ((studioStopAddress !== null && studioCpu.pc === studioStopAddress) || studioRunCount >= 2000) {
      stopStudioRun(); setStudioStatus(studioRunCount >= 2000 ? 'Run limit reached' : 'Program reached DONE', 'complete');
    }
  }, 140);
}

function stopStudioRun() {
  if (studioTimer) window.clearInterval(studioTimer);
  studioTimer = null;
  const runButton = $('#runBtn');
  if (runButton) runButton.textContent = 'Run ▶';
}

function resetStudio() {
  stopStudioRun();
  if (!studioAssembly) return;
  studioCpu.reset(true);
  studioCpu.regs[0] = parseInt($('#initialR0').value || '4', 10) & 15;
  studioCpu.regs[1] = parseInt($('#initialR1').value || '3', 10) & 15;
  studioHistory = []; studioTrace = []; studioRunCount = 0;
  setStudioStatus('CPU reset · ROM retained', 'good');
  renderStudio(); $('#stepBackBtn').disabled = true;
}

function renderStudio() {
  if (!studioCpu) return;
  $('#pcValue').textContent = hex(studioCpu.pc, 3);
  $('#accValue').textContent = hex(studioCpu.acc);
  $('#carryValue').textContent = String(studioCpu.carry);
  $('#testValue').textContent = String(studioCpu.test);
  $('#stackValue').textContent = `${studioCpu.stack.length} / 3`;
  $('#cmdValue').textContent = `RAM ${studioCpu.cmdLine}`;
  $('#instructionCount').textContent = String(studioCpu.instructionCount);
  $('#elapsedValue').textContent = `${(studioCpu.totalClockTicks * (1e6 / 740000)).toFixed(1)} μs`;
  $('#registerGrid').innerHTML = Array.from(studioCpu.regs).map((value, index) => `<div class="reg-cell ${studioCpu.lastChangedReg === index ? 'changed' : ''}"><small>R${index}</small><b>${hex(value)}</b></div>`).join('');
  $('#lastInstruction').innerHTML = studioCpu.lastInstruction ? `<b>${hex(studioCpu.lastInstruction.address, 3)} · ${studioCpu.lastInstruction.bytes.map((byte) => hex(byte, 2)).join(' ')}</b><br><strong>${studioCpu.lastInstruction.mnemonic}</strong> — ${escapeHTML(studioCpu.lastInstruction.detail || studioCpu.lastInstruction.description)}` : '<span class="trace-empty">Assemble a program, then press Step or Run.</span>';
  $('#traceCount').textContent = `${studioCpu.instructionCount} EVENTS`;
  const phases = $$('#phaseStrip span');
  phases.forEach((phase, index) => phase.classList.toggle('active', studioCpu.lastInstruction && (studioCpu.lastCycleCount === 1 ? index < 8 : index < 8)));
  const bus = studioCpu.lastBus;
  $('#phaseDetail').textContent = bus.length ? bus.slice(0, 8).map((slot) => `${slot.name}:${slot.value}`).join('  ·  ') + (bus.length > 8 ? '  /  second memory cycle → 8 more phases' : '') : 'Address → memory → execute';
  $('#traceLog').innerHTML = studioTrace.slice().reverse().map((entry, index) => `<div class="trace-entry ${index === 0 ? 'current' : ''}"><span class="trace-pc">${hex(entry.address, 3)}</span><span class="trace-code">${entry.bytes.map((byte) => hex(byte, 2)).join(' ')}</span><span class="trace-desc">${entry.mnemonic} · ${escapeHTML(entry.detail || entry.description)}</span></div>`).join('') || '<div class="trace-empty">No instructions executed yet.</div>';
  $$('.dp-block').forEach((block) => block.classList.toggle('active', studioCpu.lastUnits.includes(block.dataset.unit)));
  $('#datapathState').textContent = studioCpu.lastInstruction ? `${studioCpu.lastInstruction.mnemonic} · ${studioCpu.lastInstruction.cycles} CYCLE${studioCpu.lastInstruction.cycles > 1 ? 'S' : ''}` : 'AWAITING INSTRUCTION';
  $('#datapathCaption').textContent = studioCpu.lastInstruction ? `${studioCpu.lastInstruction.description} ${studioCpu.lastInstruction.detail}` : 'The program counter selects a ROM byte. The decoder turns its opcode into control signals; the ALU and registers perform the operation.';
  renderMemory();
  renderRam();
}

function renderRam() {
  if (!studioCpu) return;
  const bank = studioCpu.cmdLine & 7;
  $('#ramBankBadge').textContent = `DCL ${bank}`;
  const headings = `<div class="ram-row ram-head"><span>REG</span>${Array.from({length:16},(_,i)=>`<span>${hex(i)}</span>`).join('')}</div>`;
  const rows = studioCpu.ram[bank].map((register, index) => `<div class="ram-row"><b>R${index}</b>${Array.from(register).map((value, char) => `<span class="ram-cell ${((studioCpu.cmdAddress >> 4) & 3) === index && (studioCpu.cmdAddress & 15) === char ? 'selected' : ''}">${hex(value)}</span>`).join('')}</div>`).join('');
  $('#ramGrid').innerHTML = headings + rows;
}

function renderMemory() {
  if (!studioAssembly) return;
  const bytes = [];
  for (const record of studioAssembly.records) record.bytes.forEach((byte, index) => bytes.push({ address: record.address + index, byte, first: index === 0 }));
  $('#memoryGrid').innerHTML = bytes.map((item) => `<div class="mem-byte ${item.first ? 'opcode' : ''}"><small>${hex(item.address, 3)}</small><b>${hex(item.byte, 2)}</b></div>`).join('') || '<span class="output-placeholder">No bytes generated.</span>';
}

$('#assembleBtn').addEventListener('click', assembleStudio);
$('#stepBtn').addEventListener('click', studioStep);
$('#stepBackBtn').addEventListener('click', studioBack);
$('#runBtn').addEventListener('click', startStudioRun);
$('#resetBtn').addEventListener('click', resetStudio);
$('#testToggle').addEventListener('click', () => { studioCpu.test ^= 1; $('#testValue').textContent = String(studioCpu.test); setStudioStatus(`External TEST input set to ${studioCpu.test}`, 'good'); });
$('#exampleSelect').addEventListener('change', (event) => loadStudioExample(event.target.value));
$('#restoreCodeBtn').addEventListener('click', () => loadStudioExample($('#exampleSelect').value));

// Calculator UI and its own independent 4004 instance.
let calcState = { a: null, b: null, op: null, result: null, started: false, complete: false };
let calcCpu = null;
let calcAssembly = null;
let calcDoneAddress = null;
let calcTrace = [];
let calcHistory = [];
const OP_SYMBOL = { add: '+', subtract: '−', multiply: '×', divide: '÷' };
const OP_NAMES = { add: 'ADD', subtract: 'SUB', multiply: 'MULTIPLY', divide: 'DIVIDE' };

function renderCalcInput() {
  const a = calcState.a === null ? '—' : calcState.a;
  const b = calcState.b === null ? '—' : calcState.b;
  const resultText = calcState.complete ? calcResultText() : (calcState.started ? '····' : (calcState.a === null ? '0' : String(calcState.a)));
  $('#calcA').textContent = a;
  $('#calcB').textContent = b;
  $('#calcOp').textContent = calcState.op ? OP_NAMES[calcState.op] : '—';
  $('#calcExpression').textContent = calcState.op ? `${a} ${OP_SYMBOL[calcState.op]} ${b === '—' ? '…' : b} ${calcState.complete ? '=' : ''}` : (calcState.a === null ? 'READY · ENTER A NUMBER' : `OPERAND A · ${a}`);
  $('#calcResult').textContent = resultText;
  $('#calcStatus').textContent = calcState.complete ? 'RESULT FROM EMULATED CPU' : calcState.started ? 'CPU EXECUTING ASSEMBLY' : 'CPU WAITING FOR INPUT';
  $('#calcStepBtn').disabled = !calcState.started || calcState.complete;
  $('#calcRunBtn').disabled = !calcState.started || calcState.complete;
  $('#calcResetBtn').disabled = !calcState.started;
}

function calcResultText() {
  if (!calcCpu) return '0';
  if (calcState.op === 'add') return String((calcCpu.regs[9] << 4) | calcCpu.regs[8]);
  if (calcState.op === 'subtract') return `${calcCpu.regs[9] ? '−' : ''}${calcCpu.regs[8]}`;
  if (calcState.op === 'multiply') return String((calcCpu.regs[9] << 4) | calcCpu.regs[8]);
  if (calcState.op === 'divide') {
    if (calcCpu.regs[10] === 1) return 'ERR';
    return `${calcCpu.regs[8]} R${calcCpu.regs[9]}`;
  }
  return '0';
}

function inputCalcDigit(digit) {
  if (calcState.op === null) {
    calcState.a = digit;
    calcState.b = null;
  } else {
    calcState.b = digit;
  }
  calcState.result = null; calcState.started = false; calcState.complete = false; calcCpu = null;
  calcTrace = []; calcAssembly = null;
  renderCalcInput(); renderCalcMachine();
}

function selectCalcOperation(op) {
  if (calcState.a === null) calcState.a = 0;
  calcState.op = op; calcState.b = null; calcState.started = false; calcState.complete = false; calcCpu = null;
  calcTrace = []; calcAssembly = null;
  renderCalcInput(); renderCalcMachine();
}

function clearCalc() {
  calcState = { a: null, b: null, op: null, result: null, started: false, complete: false };
  calcCpu = null; calcAssembly = null; calcDoneAddress = null; calcTrace = []; calcHistory = [];
  renderCalcInput(); renderCalcMachine();
  $('#calcCode').textContent = '; Select an operation to load its routine.\n; The answer will be computed by the CPU.';
  $('#calcMethod').textContent = 'Choose a number and an operation. On “=”, the emulator loads the operands into the index registers and runs an assembled program.';
}

function beginCalculation() {
  if (calcState.a === null || calcState.b === null || !calcState.op) return;
  const source = CALC_PROGRAMS[calcState.op];
  const assembled = assemble(source);
  if (!assembled.ok) {
    $('#calcStatus').textContent = `ASSEMBLER ERROR: ${assembled.errors.join(' ')}`;
    return;
  }
  calcCpu = new I4004();
  calcCpu.loadProgram(assembled);
  calcCpu.regs[0] = calcState.a & 15;
  calcCpu.regs[1] = calcState.b & 15;
  calcAssembly = assembled;
  calcDoneAddress = assembled.symbols.DONE;
  calcTrace = []; calcHistory = [];
  calcState.started = true; calcState.complete = false;
  $('#calcCode').textContent = source;
  const method = {
    add: 'The CPU adds R0 and R1 in the 4-bit ALU. The low nibble is saved in R8; TCC transfers the carry into R9.',
    subtract: 'SUB uses 4-bit complement arithmetic. The carry tells the program whether the result is non-negative; if it borrowed, CMA + IAC turns the nibble into a magnitude and R9 records the sign.',
    multiply: 'There is no multiply instruction. The program adds A to an 8-bit result B times, propagating each low-nibble carry into the high nibble.',
    divide: 'There is no divide instruction. The program repeatedly subtracts B from the remainder until the carry reports a borrow. The number of successful subtractions is the quotient.'
  }[calcState.op];
  $('#calcMethod').textContent = method;
  renderCalcInput(); renderCalcMachine();
}

function calcStep() {
  if (!calcCpu || calcState.complete) return;
  if (calcCpu.pc === calcDoneAddress && calcCpu.instructionCount > 0) { finishCalculation(); return; }
  calcHistory.push(calcCpu.snapshot());
  const entry = calcCpu.step();
  calcTrace.push(entry);
  if (calcCpu.pc === calcDoneAddress) finishCalculation();
  renderCalcMachine(); renderCalcInput();
}

function calcRun() {
  if (!calcCpu || calcState.complete) return;
  let limit = 0;
  while (!calcState.complete && limit < 1000) {
    if (calcCpu.pc === calcDoneAddress && calcCpu.instructionCount > 0) { finishCalculation(); break; }
    calcHistory.push(calcCpu.snapshot());
    calcTrace.push(calcCpu.step());
    limit++;
    if (calcCpu.pc === calcDoneAddress) finishCalculation();
  }
  renderCalcMachine(); renderCalcInput();
}

function finishCalculation() {
  calcState.complete = true;
  $('#calcStatus').textContent = 'RESULT FROM EMULATED CPU';
}

function calcResetCPU() {
  if (!calcAssembly) return;
  calcCpu = new I4004(); calcCpu.loadProgram(calcAssembly); calcCpu.regs[0] = calcState.a & 15; calcCpu.regs[1] = calcState.b & 15;
  calcTrace = []; calcHistory = []; calcState.started = true; calcState.complete = false;
  renderCalcInput(); renderCalcMachine();
}

function renderCalcMachine() {
  if (!calcCpu) {
    $('#calcRegisterGrid').innerHTML = Array.from({ length: 16 }, (_, index) => `<div class="reg-cell"><small>R${index}</small><b>0</b></div>`).join('');
    $('#calcCpuFooter').textContent = 'Run a calculation to see the processor state.';
    $('#calcTraceCount').textContent = '0 STEPS';
    $('#calcTrace').innerHTML = '<div class="trace-empty">The instruction trace will appear here after you press “=”.</div>';
    return;
  }
  $('#calcRegisterGrid').innerHTML = Array.from(calcCpu.regs as Uint8Array).map((value, index) => `<div class="reg-cell ${calcCpu.lastChangedReg === index ? 'changed' : ''}"><small>R${index}</small><b>${hex(value)}</b></div>`).join('');
  $('#calcCpuFooter').textContent = `PC $${hex(calcCpu.pc, 3)} · ACC $${hex(calcCpu.acc)} · CY ${calcCpu.carry} · ${calcCpu.instructionCount} instructions · ${(calcCpu.totalClockTicks * (1e6 / 740000)).toFixed(1)} μs simulated`;
  $('#calcTraceCount').textContent = `${calcTrace.length} STEPS`;
  $('#calcTrace').innerHTML = calcTrace.map((entry, index) => `<div class="calc-trace-row"><small>${hex(entry.address, 3)}</small><b>${entry.bytes.map((byte) => hex(byte, 2)).join(' ')}</b><span>${entry.mnemonic}</span><span>${escapeHTML(entry.detail || entry.description)}</span></div>`).join('') || '<div class="trace-empty">No steps recorded.</div>';
}

$('#calcKeypad').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-key]');
  if (!button) return;
  const key = button.dataset.key;
  if (/^\d$/.test(key)) inputCalcDigit(Number(key));
  else if (key === 'doubleZero') inputCalcDigit(0);
  else if (key in OP_SYMBOL) selectCalcOperation(key);
  else if (key === 'equals') beginCalculation();
  else if (key === 'clear') clearCalc();
  else if (key === 'clearEntry' || key === 'back') {
    if (calcState.op === null) calcState.a = 0; else calcState.b = 0;
    calcState.started = false; calcState.complete = false; calcCpu = null; calcTrace = []; calcAssembly = null;
    renderCalcInput(); renderCalcMachine();
  }
});
$('#calcStepBtn').addEventListener('click', calcStep);
$('#calcRunBtn').addEventListener('click', calcRun);
$('#calcResetBtn').addEventListener('click', calcResetCPU);

// Die marker grid (count representation only; not extracted layout data).
const dieCanvas = $('#dieCanvas');
const dieCtx = dieCanvas.getContext('2d');
let selectedDieMarker = -1;
const DIE_COLS = 46, DIE_ROWS = 50;
function drawDie() {
  if (!dieCtx) return;
  const width = dieCanvas.width, height = dieCanvas.height;
  dieCtx.clearRect(0, 0, width, height);
  const left = 19, right = width - 19, top = 17, bottom = height - 17;
  dieCtx.fillStyle = '#111f29';
  dieCtx.fillRect(7, 7, width - 14, height - 14);
  const dx = (right - left) / (DIE_COLS - 1), dy = (bottom - top) / (DIE_ROWS - 1);
  for (let index = 0; index < DIE_COLS * DIE_ROWS; index++) {
    const col = index % DIE_COLS, row = Math.floor(index / DIE_COLS);
    const x = left + col * dx, y = top + row * dy;
    const shade = 90 + ((index * 17 + row * 7) % 42);
    dieCtx.beginPath();
    dieCtx.arc(x, y, index === selectedDieMarker ? 4.5 : 2.25, 0, Math.PI * 2);
    dieCtx.fillStyle = index === selectedDieMarker ? '#f0ba68' : `rgb(${Math.round(shade * .55)}, ${Math.round(shade * .91)}, ${Math.round(shade * .94)})`;
    dieCtx.fill();
    if (index === selectedDieMarker) { dieCtx.strokeStyle = '#fff0d4'; dieCtx.lineWidth = 1.3; dieCtx.stroke(); }
  }
  dieCtx.strokeStyle = '#355467'; dieCtx.lineWidth = 1; dieCtx.strokeRect(7.5, 7.5, width - 15, height - 15);
}
dieCanvas.addEventListener('click', (event) => {
  const rect = dieCanvas.getBoundingClientRect();
  const x = (event.clientX - rect.left) * (dieCanvas.width / rect.width);
  const y = (event.clientY - rect.top) * (dieCanvas.height / rect.height);
  const left = 19, right = dieCanvas.width - 19, top = 17, bottom = dieCanvas.height - 17;
  const dx = (right - left) / (DIE_COLS - 1), dy = (bottom - top) / (DIE_ROWS - 1);
  const col = clamp(Math.round((x - left) / dx), 0, DIE_COLS - 1);
  const row = clamp(Math.round((y - top) / dy), 0, DIE_ROWS - 1);
  selectedDieMarker = row * DIE_COLS + col;
  $('#dieSelection').textContent = `SYMBOLIC DEVICE T${String(selectedDieMarker + 1).padStart(4, '0')} · ROW ${row + 1} / COL ${col + 1}`;
  drawDie();
});

// Simplified PMOS gate demonstration.
function setPmos(on) {
  $('#gateLowBtn').classList.toggle('active', on);
  $('#gateHighBtn').classList.toggle('active', !on);
  $('#pmosChannel').classList.toggle('off', !on);
  $('.switch-indicator').classList.toggle('off', !on);
  $('.switch-indicator').classList.toggle('on', on);
  const state = $('#switchState');
  state.querySelector('b').textContent = on ? 'CONDUCTING' : 'NOT CONDUCTING';
  state.querySelector('b').classList.toggle('off', !on);
  state.querySelector('small').textContent = on ? 'Gate low → PMOS on → output pulled toward source' : 'Gate high → PMOS off → channel is open';
}
$('#gateLowBtn').addEventListener('click', () => setPmos(true));
$('#gateHighBtn').addEventListener('click', () => setPmos(false));

// Initial page state and first program.
sourceEditor.value = EXAMPLES.add;
updateEditorLineCount();
assembleStudio();
renderCalcInput();
renderCalcMachine();
drawDie();

// Expose a tiny read-only console handle for optional experimentation.
window.Intel4004Lab = Object.freeze({ assemble, I4004, examples: Object.keys(EXAMPLES) });
}
