import { Busicom141PF, type BusicomInk } from '../core/busicom.ts';
import {
  BUSICOM_FIRMWARE_FUNCTIONS, BUSICOM_KEY_ROWS, BUSICOM_KEY_BY_ID,
  BUSICOM_KEYBOARD_CONNECTOR, BUSICOM_RAM_ROLES, BUSICOM_ROM_MAP,
  BUSICOM_STATUS_CELL_ROLES, BUSICOM_STATE_CODES, BUSICOM_MULTIPLY_TRACE,
  BUSICOM_PRINTER_DRUM, BUSICOM_PRINTER_TIMING, BUSICOM_PRINTER_CHARACTER_MATRIX, BUSICOM_PRINTER_HAMMER_BITS,
  BUSICOM_SQRT2_PRINTER_SEQUENCE,
} from '../data/busicom.ts';

const $ = <T extends Element = HTMLElement>(selector: string, root: ParentNode = document): T | null => root.querySelector<T>(selector);
const escapeHtml = (value: string): string => value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] ?? character);
const hex = (value: number, width = 1): string => value.toString(16).toUpperCase().padStart(width, '0');

let machine = new Busicom141PF();
let drumTimer: number | null = null;

const DEMOS: Record<string, string[]> = {
  add: ['digit-1', 'digit-8', 'add', 'digit-4', 'digit-2', 'add', 'equals'],
  subtract: ['digit-2', 'digit-0', 'digit-0', 'digit-7', 'add', 'digit-1', 'digit-9', 'digit-7', 'digit-1', 'subtract', 'equals'],
  multiply: ['digit-1', 'digit-2', 'digit-5', 'multiply', 'digit-5', 'equals'],
  divide: ['digit-6', 'digit-2', 'digit-5', 'divide', 'digit-5', 'equals'],
  chain: ['digit-2', 'digit-4', 'multiply', 'digit-3', 'equals', 'digit-2', 'equals'],
  sqrt: ['digit-8', 'digit-1', 'sqrt'],
  sqrt2: ['digit-2', 'sqrt'],
};

export function initBusicomSimulator(): void {
  renderStaticReference();
  renderKeypad();
  renderMachine();

  $('#busicomKeypad')?.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-busicom-key]');
    if (!button) return;
    machine.press(button.dataset.busicomKey ?? '');
    renderMachine();
  });

  document.querySelectorAll<HTMLButtonElement>('[data-busicom-demo]').forEach((button) => {
    button.addEventListener('click', () => {
      if (button.dataset.busicomDemo === 'sqrt' || button.dataset.busicomDemo === 'sqrt2') {
        const sqrtOption = $('#busicomSqrtRom') as HTMLInputElement | null;
        if (sqrtOption) sqrtOption.checked = true;
      }
      resetMachine();
      const sequence = DEMOS[button.dataset.busicomDemo ?? ''];
      sequence?.forEach((key) => machine.press(key));
      renderMachine();
    });
  });

  $('#busicomResetBtn')?.addEventListener('click', () => { stopDrumPlayback(); resetMachine(); renderMachine(); });
  $('#busicomClearPaper')?.addEventListener('click', () => { stopDrumPlayback(); machine.clearPaper(); renderMachine(); });
  $('#busicomDrumStep')?.addEventListener('click', () => { stopDrumPlayback(); machine.stepPrinterSector(); renderMachine(); });
  $('#busicomDrumReset')?.addEventListener('click', () => { stopDrumPlayback(); machine.resetPrinterCycle(); renderMachine(); });
  $('#busicomDrumPlay')?.addEventListener('click', () => {
    if (drumTimer !== null) { stopDrumPlayback(); renderMachine(); return; }
    if (!machine.snapshot().printerSectors.length) { machine.stepPrinterSector(); renderMachine(); return; }
    drumTimer = window.setInterval(() => {
      const state = machine.stepPrinterSector();
      renderMachine();
      if (state.hardware.printerCycleComplete) { stopDrumPlayback(); renderMachine(); }
    }, BUSICOM_PRINTER_TIMING.sectorMs);
    renderMachine();
  });
  const paperAdvance = $('#busicomPaperAdvance');
  paperAdvance?.addEventListener('click', () => {
    machine.setPaperAdvanceButton(true); renderMachine();
    window.setTimeout(() => { machine.setPaperAdvanceButton(false); renderMachine(); }, 180);
  });
  $('#busicomDecimalPlaces')?.addEventListener('change', (event) => {
    machine.setDecimalPlaces(Number((event.target as HTMLSelectElement).value)); renderMachine();
  });
  $('#busicomRounding')?.addEventListener('change', (event) => {
    const value = (event.target as HTMLSelectElement).value as 'floating' | 'round' | 'truncate';
    machine.setRounding(value); renderMachine();
  });
  $('#busicomSqrtRom')?.addEventListener('change', (event) => {
    machine.setSqrtRomInstalled((event.target as HTMLInputElement).checked); renderMachine();
  });
  $('#busicomInk')?.addEventListener('change', (event) => {
    machine.setInk((event.target as HTMLSelectElement).value as BusicomInk); renderMachine();
  });

  window.addEventListener('keydown', (event) => {
    const target = event.target as HTMLElement | null;
    if (target && (target.matches('input,textarea,select') || target.isContentEditable)) return;
    const mapped: Record<string, string> = {
      '+': 'add', '-': 'subtract', '*': 'multiply', '/': 'divide', 'Enter': 'equals', '=': 'equals',
      'Escape': 'clear', 'Backspace': 'clear-entry', '.': 'decimal',
    };
    if (/^\d$/.test(event.key)) mapped[event.key] = `digit-${event.key}`;
    const key = mapped[event.key];
    if (!key || !$('#busicomPanel')?.classList.contains('active')) return;
    event.preventDefault(); machine.press(key); renderMachine();
  });
}

function stopDrumPlayback(): void {
  if (drumTimer !== null) window.clearInterval(drumTimer);
  drumTimer = null;
}

function resetMachine(): void {
  machine = new Busicom141PF();
  const dp = $('#busicomDecimalPlaces') as HTMLSelectElement | null;
  const rounding = $('#busicomRounding') as HTMLSelectElement | null;
  const sqrt = $('#busicomSqrtRom') as HTMLInputElement | null;
  const ink = $('#busicomInk') as HTMLSelectElement | null;
  if (dp) machine.setDecimalPlaces(Number(dp.value));
  if (rounding) machine.setRounding(rounding.value as 'floating' | 'round' | 'truncate');
  if (sqrt) machine.setSqrtRomInstalled(sqrt.checked);
  if (ink) machine.setInk(ink.value as BusicomInk);
}

function renderKeypad(): void {
  const host = $('#busicomKeypad');
  if (!host) return;
  host.innerHTML = BUSICOM_KEY_ROWS.map((row) => row.map((key) => {
    const tone = key.kind === 'digit' ? 'digit' : key.kind === 'operator' ? 'operator' : key.kind === 'memory' ? 'memory' : 'function';
    return `<button type="button" class="busicom-key ${tone}" data-busicom-key="${key.id}" title="Scan code $${hex(key.scanCode, 2)} · 4003 shifter bit ${key.column} · ROM1 input bit ${key.row}"><b>${escapeHtml(key.label)}</b><small>$${hex(key.scanCode, 2)}</small></button>`;
  }).join('')).join('');
}

function renderStaticReference(): void {
  const romList = $('#busicomRomList');
  if (romList) {
    romList.innerHTML = BUSICOM_ROM_MAP.map((region) => `<div class="busicom-rom-item ${region.optional ? 'optional' : ''}"><b>$${hex(region.start, 3)}–$${hex(region.end, 3)}</b><span><strong>${escapeHtml(region.label)}</strong><small>${escapeHtml(region.description)}</small></span>${region.optional ? '<em>OPTIONAL</em>' : ''}</div>`).join('');
  }
  const romBar = $('#busicomRomBar');
  if (romBar) romBar.innerHTML = Array.from({ length: 5 }, (_, page) => `<div class="busicom-rom-page ${page === 4 ? 'optional' : ''}"><b>4001 #${page}</b><small>$${hex(page * 0x100, 3)}–$${hex(page * 0x100 + 0xff, 3)}</small></div>`).join('');

  const ramRoles = $('#busicomRamRoles');
  if (ramRoles) ramRoles.innerHTML = BUSICOM_RAM_ROLES.map((role) => `<div class="busicom-ram-role"><b>NR(${role.nr})</b><strong>${role.alias}</strong><span>${escapeHtml(role.purpose)}</span></div>`).join('');

  const ramLayout = $('#busicomRamLayout');
  if (ramLayout) ramLayout.innerHTML = [0, 1].map((chip) => {
    const rows = BUSICOM_RAM_ROLES.filter((role) => Math.floor(role.nr / 4) === chip).map((role) => `
      <div class="busicom-ram-register" title="NR(${role.nr}) ${escapeHtml(role.alias)}">
        <label>NR(${role.nr})</label>
        <div class="busicom-ram-nibbles">${Array.from({ length: 16 }, (_, index) => `<i title="M${index}: 4-bit BCD digit cell">M${index}</i>`).join('')}</div>
        <div class="busicom-ram-status">${['S0','S1','S2','S3'].map((name) => `<i title="${name}">${name}</i>`).join('')}</div>
      </div>`).join('');
    return `<div class="busicom-ram-chip"><strong>4002 #${chip} · NR(${chip * 4})–NR(${chip * 4 + 3})</strong>${rows}</div>`;
  }).join('');

  const statusRoles = $('#busicomStatusCellRoles');
  if (statusRoles) statusRoles.innerHTML = BUSICOM_STATUS_CELL_ROLES.map((role) => `<div><b>${escapeHtml(role.register)}.${role.cell}</b><span>${escapeHtml(role.meaning)}</span></div>`).join('');

  const liveState = $('#busicomLiveState');
  if (liveState) liveState.innerHTML = [['RR.S2', 'RR'], ['DR.S2', 'DR'], ['CR.S2', 'CR'], ['SR.S2', 'SR'], ['WR.S2', 'WR'], ['WR.S3', 'WS']].map(([name, suffix]) => `<div><small>${name}</small><b id="busicomState${suffix}">$0</b></div>`).join('');

  const stateCodes = $('#busicomStateCodes');
  if (stateCodes) stateCodes.innerHTML = BUSICOM_STATE_CODES.map((item) => `<div><b>${item.register}</b><code>$${hex(item.code)}</code><span>${escapeHtml(item.meaning)}</span></div>`).join('');

  const multiplyTrace = $('#busicomMultiplyTrace');
  if (multiplyTrace) multiplyTrace.innerHTML = BUSICOM_MULTIPLY_TRACE.map((step, index) => `<div><b>${index + 1}. ${escapeHtml(step.key)}</b><code>${escapeHtml(step.state)}</code><span>${escapeHtml(step.registerEffect)}</span></div>`).join('');

  const drumMatrix = $('#busicomDrumMatrix');
  if (drumMatrix) {
    const headers = Array.from({ length: 15 }, (_, index) => `<th>${index + 1}</th>`).join('');
    drumMatrix.innerHTML = `<table><thead><tr><th>SEC</th>${headers}<th>16</th><th>17</th><th>18</th></tr></thead><tbody>${BUSICOM_PRINTER_CHARACTER_MATRIX.map((row, sector) => `<tr data-drum-row="${sector}"><th>${sector}</th>${row.map((character, column) => `<td class="${column === 15 ? 'blank' : ''}">${escapeHtml(character)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }

  const sqrt2Trace = $('#busicomSqrt2PrinterTrace');
  if (sqrt2Trace) sqrt2Trace.innerHTML = BUSICOM_SQRT2_PRINTER_SEQUENCE.map((row) => `
    <tr><th>${row.sector}</th><td><code>${row.hex}</code></td><td><code>${row.binaryMsbFirst}</code></td><td>${escapeHtml(row.meaning)}</td></tr>`).join('');

  const hammerMap = $('#busicomHammerMap');
  if (hammerMap) hammerMap.innerHTML = BUSICOM_PRINTER_HAMMER_BITS.map((entry) => `<span class="${entry.column === null ? 'unused' : ''}"><b>${entry.bit}</b><small>${entry.column === null ? '—' : `C${entry.column}`}</small></span>`).join('');

  const functions = $('#busicomFunctionMap');
  if (functions) functions.innerHTML = BUSICOM_FIRMWARE_FUNCTIONS.map((item) => `<div><b>${escapeHtml(item.key)}</b><code>${item.address}</code><span>${escapeHtml(item.behaviour)}</span></div>`).join('');

  const wiring = $('#busicomWiringBody');
  if (wiring) wiring.innerHTML = BUSICOM_KEYBOARD_CONNECTOR.map((row) => `<tr><td>${escapeHtml(row.function)}</td><td>${escapeHtml(row.componentWire)}</td><td>${row.componentPin}</td><td>${escapeHtml(row.solderWire)}</td><td>${row.solderPin}</td><td>${escapeHtml(row.solderFunction)}</td></tr>`).join('');
}

function bitStrip(value: number | bigint, count: number): string {
  const bits = Array.from({ length: count }, (_, index) => {
    const position = count - index - 1;
    const active = (BigInt(value) & (1n << BigInt(position))) !== 0n;
    return `<i class="${active ? 'on' : ''}" title="bit ${position}: ${active ? 1 : 0}"></i>`;
  });
  return bits.join('');
}

function renderMachine(): void {
  const state = machine.snapshot();
  const setText = (selector: string, text: string): void => { const node = $(selector); if (node) node.textContent = text; };
  setText('#busicomEntry', state.entry);
  setText('#busicomTotal', state.total);
  setText('#busicomSubtotal', state.subtotal);
  setText('#busicomMemory', state.memory);
  setText('#busicomOperand', state.operandA);
  setText('#busicomConstant', state.constant);
  setText('#busicomStateRR', `$${hex(state.firmwareState.rrS2)}`);
  setText('#busicomStateDR', `$${hex(state.firmwareState.drS2)}`);
  setText('#busicomStateCR', `$${hex(state.firmwareState.crS2)}`);
  setText('#busicomStateSR', `$${hex(state.firmwareState.srS2)}`);
  setText('#busicomStateWR', `$${hex(state.firmwareState.wrS2)}`);
  setText('#busicomStateWS', `$${hex(state.firmwareState.wrS3)}`);
  setText('#busicomStatus', state.status);
  const lastScan = state.scanEvents[0];
  setText('#busicomLastKey', lastScan ? `${lastScan.key} · ${lastScan.scanCode === null ? 'SWITCH' : `$${hex(lastScan.scanCode, 2)}`}` : '—');
  $('#busicomMemoryLamp')?.classList.toggle('on', state.memoryLamp);
  $('#busicomOverflowLamp')?.classList.toggle('on', state.overflow);
  $('#busicomNegativeLamp')?.classList.toggle('on', state.negativeLamp);

  const paper = $('#busicomPaper');
  if (paper) {
    paper.innerHTML = state.paperLines.length ? state.paperLines.map((line) => `
      <div class="busicom-paper-row ink-${line.ink}" title="${escapeHtml(line.detail)}">
        <span class="paper-number">${escapeHtml(line.cells.slice(0, 15).join(''))}</span><span class="paper-spacer"></span><span class="paper-operation">${escapeHtml(line.cells[16] || '')}</span><span class="paper-mark">${escapeHtml(line.cells[17] || '')}</span>
      </div>`).join('') : '<div class="busicom-paper-empty">PAPER READY · ENTER A NUMBER, THEN PRESS A FUNCTION KEY</div>';
  }
  setText('#busicomPaperCount', `${state.paperLines.length} PRINT LINES`);

  const keyboardBits = $('#busicomKeyboardBits');
  if (keyboardBits) keyboardBits.innerHTML = bitStrip(state.hardware.keyboardShift, 10);
  setText('#busicomKeyboardHex', hex(state.hardware.keyboardShift, 3));
  const scanColumn = lastScan ? `${lastScan.column} / ${lastScan.column < 8 ? 'KEY' : lastScan.column === 8 ? 'D.P. SWITCH' : 'ROUNDING SWITCH'}` : '—';
  setText('#busicomScanColumn', scanColumn);
  setText('#busicomRom1', `$${hex(state.hardware.rom1Input)}`);
  setText('#busicomRom0', `$${hex(state.hardware.rom0Output)}`);
  setText('#busicomScanCode', lastScan ? (lastScan.scanCode === null ? `SW ${lastScan.switchValue ?? ''}` : `$${hex(lastScan.scanCode, 2)}`) : '—');
  const scanLog = $('#busicomScanLog');
  if (scanLog) scanLog.innerHTML = state.scanEvents.length ? state.scanEvents.map((event) => `<div class="busicom-event"><b>${escapeHtml(event.key)}</b><code>${event.scanCode === null ? 'SW' : `$${hex(event.scanCode, 2)}`}</code><span>4003 col ${event.column} · ${event.row === null ? 'ROM1 switch value' : `ROM1 row ${event.row}`} → $${hex(event.rom1Input)}</span><small>${escapeHtml(event.action)} · ${escapeHtml(event.detail)}</small></div>`).join('') : '<div class="trace-empty">Press a key or change a switch to see the 4003 and ROM1 scan.</div>';

  const drum = $('#busicomDrumSectors');
  if (drum) drum.innerHTML = BUSICOM_PRINTER_DRUM.map((sector) => {
    const scanned = state.printerSectors[sector.sector];
    const active = state.hardware.activeDrumSector === sector.sector;
    const firing = !!scanned && scanned.hammerMask !== 0n;
    return `<span class="${active ? 'active' : ''} ${firing ? 'fired' : ''}" title="Sector ${sector.sector} · number columns: ${escapeHtml(sector.numberColumn)} · col 17: ${escapeHtml(sector.specialColumn17)} · col 18: ${escapeHtml(sector.specialColumn18)}${scanned ? ` · hammer mask ${scanned.hammerMask.toString(16).toUpperCase()}` : ''}"><b>${sector.sector}</b><small>${escapeHtml(sector.numberColumn)}</small></span>`;
  }).join('');
  document.querySelectorAll<HTMLElement>('[data-drum-row]').forEach((row) => {
    row.classList.toggle('active', Number(row.dataset.drumRow) === state.hardware.activeDrumSector);
  });
  const printerMask = state.hardware.printerHammerMask;
  const hammerBits = $('#busicomHammerBits');
  if (hammerBits) hammerBits.innerHTML = bitStrip(printerMask, 20);
  setText('#busicomHammerHex', printerMask.toString(16).toUpperCase().padStart(5, '0'));
  const serialBits = $('#busicomSerialBits');
  if (serialBits) {
    serialBits.innerHTML = state.hardware.printerSerialBits
      ? state.hardware.printerSerialBits.split('').map((bit, index) => `<i class="${bit === '1' ? 'on' : ''}" title="serial bit ${19 - index}: ${bit}">${bit}</i>`).join('')
      : '<span class="trace-empty">Step a printer sector to load its 20-bit 4003 word.</span>';
  }
  setText('#busicomSerialClockCount', `${state.hardware.printerSerialClockCount} / 20 CLOCKS`);
  setText('#busicomTestPin', String(state.hardware.testPin));
  setText('#busicomRom2', `$${hex(state.hardware.rom2Input)}`);
  setText('#busicomRam0', `$${hex(state.hardware.ram0Output)}`);
  setText('#busicomRam1', `$${hex(state.hardware.ram1Output)}`);
  const detail = $('#busicomPrinterDetail');
  if (detail) {
    if (state.printerSectors.length) {
      const active = state.hardware.activeDrumSector;
      detail.textContent = active === null
        ? `Prepared pattern: 13 drum sectors × 28 ms = ${BUSICOM_PRINTER_TIMING.revolutionMs} ms per revolution. Step or play the drum to inspect TEST and hammer signals.`
        : `Sector ${active}/12 · elapsed ${state.hardware.printerCycleElapsedMs} / ${BUSICOM_PRINTER_TIMING.revolutionMs} ms · TEST=${state.hardware.testPin} · ROM2 index=${state.hardware.rom2Input & 1} · 4003 shift=${state.hardware.printerSerialClockCount}/20 clocks · RAM0 hammer=${(state.hardware.ram0Output >> 1) & 1} · paper advance=${(state.hardware.ram0Output >> 3) & 1}.`;
    } else detail.textContent = 'Print a line, then step through 13 sectors. Each sector is modelled as a 28 ms TEST interval (364 ms per revolution).';
  }
  setText('#busicomDrumElapsed', `${state.hardware.printerCycleElapsedMs} / ${BUSICOM_PRINTER_TIMING.revolutionMs} ms`);
  setText('#busicomDrumPeriod', `${BUSICOM_PRINTER_TIMING.sectorMs} ms / sector`);
  const playButton = $('#busicomDrumPlay');
  if (playButton) playButton.textContent = drumTimer === null ? '▶ PLAY 28 ms / SECTOR' : 'Ⅱ PAUSE DRUM';

  // Reflect the current model options if machine reset was used.
  const dp = $('#busicomDecimalPlaces') as HTMLSelectElement | null;
  const rounding = $('#busicomRounding') as HTMLSelectElement | null;
  const sqrt = $('#busicomSqrtRom') as HTMLInputElement | null;
  if (dp && Number(dp.value) !== state.decimalPlaces) dp.value = String(state.decimalPlaces);
  if (rounding && rounding.value !== state.rounding) rounding.value = state.rounding;
  if (sqrt) sqrt.checked = state.sqrtRomInstalled;
}
