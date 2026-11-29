import {
  BUSICOM_KEY_BY_ID, BUSICOM_PRINTER_DRUM, BUSICOM_PRINTER_TIMING,
  type BusicomKeyDefinition,
} from '../data/busicom.ts';

export type BusicomOperation = 'add' | 'subtract' | 'multiply' | 'divide' | null;
export type BusicomRounding = 'floating' | 'round' | 'truncate';
export type BusicomInk = 'black' | 'red';

export interface DecimalValue {
  coefficient: bigint;
  scale: number;
}

export interface BusicomPrintLine {
  id: number;
  kind: 'entry' | 'result' | 'subtotal' | 'memory' | 'overflow';
  text: string;
  operation: string;
  cells: string[];
  ink: BusicomInk;
  detail: string;
}

export interface BusicomScanEvent {
  sequence: number;
  key: string;
  scanCode: number | null;
  column: number;
  row: number | null;
  source: 'key' | 'decimal-switch' | 'rounding-switch';
  switchValue?: number;
  rom1Input: number;
  keyboardShift: number;
  action: string;
  detail: string;
}

export interface BusicomPrinterSector {
  sector: number;
  character: string;
  hammerMask: bigint;
  testPin: 0 | 1;
  rom2Input: number;
  rom0Output: number;
  ram0Output: number;
  serialBitsMsbFirst: string;
  serialClockCount: number;
  elapsedMs: number;
}

export interface BusicomHardwareState {
  keyboardShift: number;
  rom0Output: number;
  rom1Input: number;
  rom2Input: number;
  ram0Output: number;
  ram1Output: number;
  testPin: 0 | 1;
  printerHammerMask: bigint;
  printerSerialBits: string;
  printerSerialClockCount: number;
  activeDrumSector: number | null;
  printerCycleElapsedMs: number;
  printerCycleComplete: boolean;
  paperAdvanceButton: boolean;
}

export interface BusicomSnapshot {
  entry: string;
  total: string;
  subtotal: string;
  memory: string;
  operandA: string;
  constant: string;
  firmwareState: { rrS2: number; drS2: number; crS2: number; srS2: number; wrS2: number; wrS3: number };
  pendingOperation: BusicomOperation;
  lastOperation: BusicomOperation;
  overflow: boolean;
  decimalPlaces: number;
  rounding: BusicomRounding;
  sqrtRomInstalled: boolean;
  memoryLamp: boolean;
  negativeLamp: boolean;
  paperLines: readonly BusicomPrintLine[];
  scanEvents: readonly BusicomScanEvent[];
  printerSectors: readonly BusicomPrinterSector[];
  hardware: BusicomHardwareState;
  status: string;
  lastKey: string;
}

const ZERO: DecimalValue = { coefficient: 0n, scale: 0 };
const POW10: bigint[] = [1n];
function pow10(power: number): bigint {
  const safe = Math.max(0, Math.min(40, Math.trunc(power)));
  while (POW10.length <= safe) POW10.push(POW10[POW10.length - 1] * 10n);
  return POW10[safe];
}

function abs(value: bigint): bigint { return value < 0n ? -value : value; }
function sign(value: bigint): bigint { return value < 0n ? -1n : value > 0n ? 1n : 0n; }

export function parseBusicomDecimal(text: string, defaultScale = 0): DecimalValue {
  const normalized = text.trim().replace(/,/g, '');
  if (!normalized || normalized === '-' || normalized === '.') return { ...ZERO };
  const negative = normalized.startsWith('-');
  const unsigned = normalized.replace(/^[+-]/, '');
  const [whole = '0', fraction = ''] = unsigned.split('.');
  const digits = `${whole || '0'}${fraction}`.replace(/\D/g, '') || '0';
  const scale = normalized.includes('.') ? fraction.length : Math.max(0, defaultScale);
  const coefficient = BigInt(digits) * (negative ? -1n : 1n);
  return { coefficient, scale };
}

function align(a: DecimalValue, b: DecimalValue): [bigint, bigint, number] {
  const scale = Math.max(a.scale, b.scale);
  return [a.coefficient * pow10(scale - a.scale), b.coefficient * pow10(scale - b.scale), scale];
}

export function addBusicomDecimal(a: DecimalValue, b: DecimalValue): DecimalValue {
  const [left, right, scale] = align(a, b);
  return { coefficient: left + right, scale };
}

export function subtractBusicomDecimal(a: DecimalValue, b: DecimalValue): DecimalValue {
  const [left, right, scale] = align(a, b);
  return { coefficient: left - right, scale };
}

function quantize(value: DecimalValue, places: number, rounding: BusicomRounding): DecimalValue {
  const target = Math.max(0, Math.min(13, places));
  if (value.scale <= target) return { coefficient: value.coefficient * pow10(target - value.scale), scale: target };
  const divisor = pow10(value.scale - target);
  let quotient = value.coefficient / divisor;
  const remainder = abs(value.coefficient % divisor);
  if (rounding === 'round' && remainder * 2n >= divisor) quotient += sign(value.coefficient);
  return { coefficient: quotient, scale: target };
}

export function multiplyBusicomDecimal(a: DecimalValue, b: DecimalValue, places: number, rounding: BusicomRounding): DecimalValue {
  const product = { coefficient: a.coefficient * b.coefficient, scale: a.scale + b.scale };
  // Multiplication must not append thirteen meaningless fractional zeroes in floating mode.
  return product.scale > places ? quantize(product, places, rounding) : trimDecimal(product);
}

export function divideBusicomDecimal(a: DecimalValue, b: DecimalValue, places: number, rounding: BusicomRounding): DecimalValue | null {
  if (b.coefficient === 0n) return null;
  const target = Math.max(0, Math.min(13, places));
  const numerator = a.coefficient * pow10(target + b.scale);
  const denominator = b.coefficient * pow10(a.scale);
  let quotient = numerator / denominator;
  const remainder = abs(numerator % denominator);
  if (rounding === 'round' && remainder * 2n >= abs(denominator)) quotient += sign(numerator) * sign(denominator);
  return { coefficient: quotient, scale: target };
}

export function formatBusicomDecimal(value: DecimalValue, fixedPlaces: number | null = null): string {
  const normalized = fixedPlaces === null ? trimDecimal(value) : quantize(value, fixedPlaces, 'floating');
  const negative = normalized.coefficient < 0n;
  const digits = abs(normalized.coefficient).toString().padStart(normalized.scale + 1, '0');
  const whole = normalized.scale ? digits.slice(0, -normalized.scale) : digits;
  const fraction = normalized.scale ? digits.slice(-normalized.scale) : '';
  const body = fraction ? `${whole}.${fraction}` : whole;
  return `${negative && normalized.coefficient !== 0n ? '−' : ''}${body}`;
}

function trimDecimal(value: DecimalValue): DecimalValue {
  let coefficient = value.coefficient;
  let scale = value.scale;
  while (scale > 0 && coefficient % 10n === 0n) { coefficient /= 10n; scale -= 1; }
  return { coefficient, scale };
}

/** Decimal long-square-root using the source firmware's digit-pair method. */
function integerSquareRootByDigitPairs(n: bigint): bigint {
  if (n < 0n) throw new RangeError('Square root of negative value');
  const digits = n.toString();
  if (digits === '0') return 0n;
  const firstPairLength = digits.length % 2 === 0 ? 2 : 1;
  const pairs = [digits.slice(0, firstPairLength)];
  for (let index = firstPairLength; index < digits.length; index += 2) pairs.push(digits.slice(index, index + 2));

  let root = 0n;
  let remainder = 0n;
  for (const pair of pairs) {
    remainder = remainder * 100n + BigInt(pair);
    let nextDigit = 9n;
    while (nextDigit > 0n && (20n * root + nextDigit) * nextDigit > remainder) nextDigit -= 1n;
    remainder -= (20n * root + nextDigit) * nextDigit;
    root = root * 10n + nextDigit;
  }
  return root;
}

function squareRoot(value: DecimalValue, places: number): DecimalValue {
  const target = Math.max(0, Math.min(13, places));
  const exponent = target * 2 - value.scale;
  const radicand = exponent >= 0 ? abs(value.coefficient) * pow10(exponent) : abs(value.coefficient) / pow10(-exponent);
  const result = integerSquareRootByDigitPairs(radicand);
  return { coefficient: result, scale: target };
}

const NUMBER_SECTOR_BY_CHAR: Readonly<Record<string, number>> = Object.freeze({
  '0': 0, '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9,
  '.': 10, '−': 12, '-': 12,
});

interface SpecialDrumPrint { sector: number; column17: boolean; column18: boolean; }
const SPECIAL_DRUM_PRINTS: Readonly<Record<string, SpecialDrumPrint>> = Object.freeze({
  '◇': { sector: 0, column17: true, column18: false },
  '+': { sector: 1, column17: true, column18: false },
  '−': { sector: 2, column17: true, column18: false },
  '-': { sector: 2, column17: true, column18: false },
  '×': { sector: 3, column17: true, column18: false },
  'X': { sector: 3, column17: true, column18: false },
  '÷': { sector: 4, column17: true, column18: false },
  '/': { sector: 4, column17: true, column18: false },
  'M+': { sector: 5, column17: true, column18: true },
  'M−': { sector: 6, column17: true, column18: true },
  '^': { sector: 7, column17: true, column18: false },
  '=': { sector: 8, column17: true, column18: false },
  '√': { sector: 9, column17: true, column18: false },
  '%': { sector: 10, column17: true, column18: false },
  'EX': { sector: 10, column17: false, column18: true },
  'C': { sector: 11, column17: true, column18: true },
  'RM': { sector: 12, column17: true, column18: true },
  'M': { sector: 12, column17: false, column18: true },
});

function numberSectorForCharacter(character: string): number | null {
  if (!character || character === ' ') return null;
  return NUMBER_SECTOR_BY_CHAR[character] ?? null;
}

/** Annotated firmware encoding for WR.S2: 0=floating, 1=rounding, 8=truncating. */
export function busicomRoundingSwitchCode(value: BusicomRounding): 0 | 1 | 8 {
  return value === 'floating' ? 0 : value === 'round' ? 1 : 8;
}

/**
 * Behavioural model of the Busicom 141-PF front panel and I/O. The original ROM
 * is not executed here: arithmetic/state handling follows the annotated firmware
 * tables while keyboard, ROM/RAM port, 4003 and printer signals are exposed.
 */
export class Busicom141PF {
  private entryText = '';
  private totalValue: DecimalValue = { ...ZERO };
  private subtotalValue: DecimalValue = { ...ZERO };
  private memoryValue: DecimalValue = { ...ZERO };
  private operandAValue: DecimalValue | null = null;
  private constantValue: DecimalValue | null = null;
  private replaceOnNextDigit = false;
  private rrS2 = 0;
  private drS2 = 0;
  private crS2 = 0;
  private srS2 = 0;
  private pendingOp: BusicomOperation = null;
  private lastOp: BusicomOperation = null;
  private lastResult: DecimalValue | null = null;
  private overflowFlag = false;
  private decimalSwitch = 8;
  private roundingSwitch: BusicomRounding = 'floating';
  private sqrtInstalled = false;
  private printColor: BusicomInk = 'black';
  private printLines: BusicomPrintLine[] = [];
  private scanLog: BusicomScanEvent[] = [];
  private printerScan: BusicomPrinterSector[] = [];
  private sequence = 0;
  private activeKey = '';
  private hardware: BusicomHardwareState = {
    keyboardShift: 0, rom0Output: 0, rom1Input: 0, rom2Input: 0,
    ram0Output: 0, ram1Output: 0, testPin: 0, printerHammerMask: 0n, printerSerialBits: "", printerSerialClockCount: 0, activeDrumSector: null,
    printerCycleElapsedMs: 0, printerCycleComplete: false, paperAdvanceButton: false,
  };
  private statusText = 'Ready. The original machine printed results on paper instead of displaying an electronic answer.';

  snapshot(): BusicomSnapshot {
    const places = this.fixedPlaces();
    const current = this.entryText ? this.currentEntryValue() : ZERO;
    return {
      entry: this.entryText ? this.format(current, places) : '—',
      total: this.format(this.totalValue, places),
      subtotal: this.format(this.subtotalValue, places),
      memory: this.format(this.memoryValue, places),
      operandA: this.operandAValue ? this.format(this.operandAValue, places) : '—',
      constant: this.constantValue ? this.format(this.constantValue, places) : '—',
      firmwareState: { rrS2: this.rrS2, drS2: this.drS2, crS2: this.crS2, srS2: this.srS2, wrS2: busicomRoundingSwitchCode(this.roundingSwitch), wrS3: this.decimalSwitch },
      pendingOperation: this.pendingOp,
      lastOperation: this.lastOp,
      overflow: this.overflowFlag,
      decimalPlaces: this.decimalSwitch,
      rounding: this.roundingSwitch,
      sqrtRomInstalled: this.sqrtInstalled,
      memoryLamp: this.memoryValue.coefficient !== 0n,
      negativeLamp: current.coefficient < 0n || this.totalValue.coefficient < 0n,
      paperLines: [...this.printLines],
      scanEvents: [...this.scanLog],
      printerSectors: [...this.printerScan],
      hardware: { ...this.hardware },
      status: this.statusText,
      lastKey: this.activeKey,
    };
  }

  setDecimalPlaces(value: number): void {
    if (![0, 1, 2, 3, 4, 5, 6, 8].includes(value)) return;
    this.decimalSwitch = value;
    this.scanSwitch('decimal-switch', value);
    this.statusText = value === 8 ? 'Decimal switch: floating point (matrix column 8, ROM1 code 8).' : `Decimal switch: ${value} digit${value === 1 ? '' : 's'} after the point (ROM1 code ${value}).`;
  }

  setRounding(value: BusicomRounding): void {
    this.roundingSwitch = value;
    const switchCode = busicomRoundingSwitchCode(value);
    this.scanSwitch('rounding-switch', switchCode);
    this.statusText = `Rounding switch: ${value} (WR.S2 / matrix column 9 / ROM1 code ${switchCode}).`;
  }

  setSqrtRomInstalled(enabled: boolean): void {
    this.sqrtInstalled = enabled;
    this.statusText = enabled ? 'Optional fifth 4001 ROM page ($400–$4FF) enabled: square-root function available.' : 'Optional square-root ROM page is not installed.';
  }

  setInk(value: BusicomInk): void {
    this.printColor = value;
    this.statusText = `Printer ribbon select: ${value}. RAM0 bit 0 carries this control signal.`;
  }

  clearPaper(): void {
    this.printLines = [];
    this.printerScan = [];
    this.statusText = 'Paper roll cleared in the teaching view.';
  }

  press(keyId: string): BusicomSnapshot {
    const key = BUSICOM_KEY_BY_ID[keyId];
    if (!key) { this.statusText = `Unknown key: ${keyId}`; return this.snapshot(); }
    this.activeKey = key.label;
    this.scanKey(key);

    if (this.overflowFlag && keyId !== 'clear' && keyId !== 'clear-entry') {
      this.logScan(key, 'BLOCKED', 'Overflow state blocks new functions; press CE or C.');
      this.statusText = 'OVERFLOW: only CE and C are accepted until the error is cleared.';
      this.updateStatusPort();
      return this.snapshot();
    }

    if (keyId.startsWith('digit-')) {
      const digit = key.label;
      this.appendDigits(digit);
      this.action(key, `Digit ${digit} appended to the working register.`);
    } else {
      switch (keyId) {
        case 'double-zero': this.appendDigits('00'); this.action(key, 'Two zeros appended to the working register.'); break;
        case 'triple-zero': this.appendDigits('000'); this.action(key, 'Three zeros appended to the working register.'); break;
        case 'decimal': this.appendDecimalPoint(); this.action(key, 'Decimal point marked in the working number.'); break;
        case 'sign': this.toggleSign(); this.action(key, 'Sign of the working number changed.'); break;
        case 'clear-entry': this.entryText = ''; this.crS2 = 0; this.replaceOnNextDigit = false; this.action(key, 'Working register cleared; totals and memory preserved.'); break;
        case 'clear': this.clearTotals(); this.action(key, 'C clears WR, DR, SR and TR; MR is preserved. RR and CR can retain values until EX.'); break;
        case 'cm': this.memoryValue = { ...ZERO }; this.action(key, 'Memory register MR cleared.'); break;
        case 'rm': this.entryText = this.valueToEntry(this.memoryValue); this.crS2 = this.entryText.includes('.') ? 1 : 8; this.replaceOnNextDigit = false; this.action(key, 'Memory register MR recalled into the working register.'); break;
        case 'add': this.accumulate('add', key); break;
        case 'subtract': this.accumulate('subtract', key); break;
        case 'multiply': this.beginProduct('multiply', key); break;
        case 'divide': this.beginProduct('divide', key); break;
        case 'equals': this.executeEquals(key); break;
        case 'memory-plus': this.updateMemory('add', key, false); break;
        case 'memory-minus': this.updateMemory('subtract', key, false); break;
        case 'memory-eq-plus': this.executeEquals(key, 'add'); break;
        case 'memory-eq-minus': this.executeEquals(key, 'subtract'); break;
        case 'diamond': this.printOrRecallSubtotal(key); break;
        case 'diamond2': this.action(key, 'Scan code $8F exists in the keyboard matrix; the annotated firmware table does not assign it a calculator action.'); break;
        case 'exchange': this.exchange(key); break;
        case 'percent': this.calculatePercent(key); break;
        case 'sqrt': this.calculateSquareRoot(key); break;
        default: this.action(key, 'No calculator action is mapped for this key.'); break;
      }
    }

    this.updateStatusPort();
    return this.snapshot();
  }

  private scanKey(key: BusicomKeyDefinition): void {
    // One-hot scan-column teaching model of the 10-bit keyboard 4003.
    const shift = 1 << key.column;
    const rowInput = 1 << key.row;
    this.hardware.keyboardShift = shift;
    this.hardware.rom0Output = 0x1 | (key.column === 0 ? 0x2 : 0); // bit 0 clock, bit 1 serial data
    this.hardware.rom1Input = rowInput;
    this.hardware.rom2Input = 0;
    this.hardware.testPin = 0;
    this.hardware.activeDrumSector = null;
  }

  private scanSwitch(source: 'decimal-switch' | 'rounding-switch', value: number): void {
    const column = source === 'decimal-switch' ? 8 : 9;
    this.hardware.keyboardShift = 1 << column;
    // These switch columns are diode-encoded directly onto the four ROM1 input bits.
    this.hardware.rom0Output = 0x1;
    this.hardware.rom1Input = value & 0x0f;
    this.hardware.rom2Input = 0;
    this.hardware.testPin = 0;
    this.hardware.activeDrumSector = null;
    this.sequence += 1;
    this.scanLog.unshift({
      sequence: this.sequence,
      key: source === 'decimal-switch' ? `D.P. switch = ${value}` : `Rounding switch = ${value}`,
      scanCode: null,
      column,
      row: null,
      source,
      switchValue: value,
      rom1Input: this.hardware.rom1Input,
      keyboardShift: this.hardware.keyboardShift,
      action: 'SWITCH',
      detail: source === 'decimal-switch'
        ? 'The ninth keyboard-matrix column is diode-encoded to ROM1 and stored in WR.S3: 0, 1, 2, 3, 4, 5, 6 or 8.'
        : `The tenth keyboard-matrix column is diode-encoded to ROM1 and stored in WR.S2: ${value === 0 ? 'floating' : value === 1 ? 'rounding' : 'truncating'}.`,
    });
    this.scanLog = this.scanLog.slice(0, 12);
  }

  private logScan(key: BusicomKeyDefinition, action: string, detail: string): void {
    this.sequence += 1;
    this.scanLog.unshift({
      sequence: this.sequence, key: key.label, scanCode: key.scanCode,
      column: key.column, row: key.row, source: 'key', rom1Input: this.hardware.rom1Input,
      keyboardShift: this.hardware.keyboardShift, action, detail,
    });
    this.scanLog = this.scanLog.slice(0, 12);
  }

  private action(key: BusicomKeyDefinition, detail: string): void {
    this.statusText = detail;
    this.logScan(key, 'DECODE', detail);
  }

  private appendDigits(digits: string): void {
    if (this.replaceOnNextDigit) { this.entryText = ''; this.replaceOnNextDigit = false; }
    this.rrS2 = 0;
    if (!this.entryText) this.entryText = '0';
    const signPrefix = this.entryText.startsWith('−') ? '−' : '';
    const unsigned = this.entryText.replace(/^−/, '');
    const [whole, fraction] = unsigned.split('.');
    const currentDigits = `${whole}${fraction ?? ''}`.replace(/^0+(?=\d)/, '');
    if (currentDigits.length + digits.length > 14) {
      this.setOverflow('The Busicom number register is limited to 14 decimal digits.');
      return;
    }
    if (this.entryText.includes('.')) this.entryText = `${signPrefix}${whole}.${(fraction ?? '')}${digits}`;
    else this.entryText = `${signPrefix}${unsigned === '0' ? '' : unsigned}${digits}` || '0';
    this.entryText = this.entryText.replace(/^−$/, '−0');
    this.crS2 = this.entryText.includes('.') ? 1 : 8;
  }

  private appendDecimalPoint(): void {
    if (this.replaceOnNextDigit) { this.entryText = ''; this.replaceOnNextDigit = false; }
    this.rrS2 = 0;
    if (!this.entryText) this.entryText = '0';
    if (!this.entryText.includes('.')) this.entryText += '.';
    this.crS2 = 1;
  }

  private toggleSign(): void {
    if (this.replaceOnNextDigit) this.replaceOnNextDigit = false;
    this.rrS2 = 0;
    if (!this.entryText) this.entryText = '0';
    this.entryText = this.entryText.startsWith('−') ? this.entryText.slice(1) : `−${this.entryText}`;
  }

  private currentEntryValue(): DecimalValue {
    const raw = this.entryText.replace('−', '-');
    const defaultScale = raw.includes('.') ? 0 : (this.decimalSwitch === 8 ? 0 : this.decimalSwitch);
    return parseBusicomDecimal(raw, defaultScale);
  }

  private fixedPlaces(): number | null {
    return this.decimalSwitch === 8 ? null : this.decimalSwitch;
  }

  private outputPlaces(): number {
    return this.decimalSwitch === 8 ? 13 : this.decimalSwitch;
  }

  private format(value: DecimalValue, fixedPlaces: number | null = this.fixedPlaces()): string {
    return formatBusicomDecimal(value, fixedPlaces);
  }

  private valueToEntry(value: DecimalValue): string {
    return formatBusicomDecimal(value, null).replace('−', '-');
  }

  private valueWithinCapacity(value: DecimalValue): boolean {
    // The reconstructed application stores up to 14 BCD digits per normal number.
    return abs(trimDecimal(value).coefficient).toString().length <= 14;
  }

  private setOverflow(detail: string): void {
    this.overflowFlag = true;
    this.srS2 = 1;
    this.statusText = `OVERFLOW: ${detail}`;
    this.printRecord('overflow', '..............', 'OVF', detail, 'red');
    this.updateStatusPort();
  }

  private clearTotals(): void {
    // The annotated firmware's C routine clears WR, DR, SR and TR. RR and CR
    // may retain old values; the documented CM → C → EX reset sequence clears
    // those remaining working registers too.
    this.entryText = '';
    this.totalValue = { ...ZERO };
    this.subtotalValue = { ...ZERO };
    this.operandAValue = null;
    this.pendingOp = null;
    this.lastOp = null;
    this.replaceOnNextDigit = false;
    this.crS2 = 0;
    this.drS2 = 0;
    this.srS2 = 0;
    this.overflowFlag = false;
  }

  private accumulate(operation: 'add' | 'subtract', key: BusicomKeyDefinition): void {
    const value = this.currentEntryValue();
    const nextTotal = operation === 'add' ? addBusicomDecimal(this.totalValue, value) : subtractBusicomDecimal(this.totalValue, value);
    const nextSubtotal = operation === 'add' ? addBusicomDecimal(this.subtotalValue, value) : subtractBusicomDecimal(this.subtotalValue, value);
    if (!this.valueWithinCapacity(nextTotal)) { this.setOverflow('Accumulated total exceeds the 14-digit working range.'); this.action(key, this.statusText); return; }
    this.totalValue = nextTotal;
    this.subtotalValue = nextSubtotal;
    this.lastOp = operation;
    this.pendingOp = null;
    this.rrS2 = 8;
    this.drS2 = 0;
    this.crS2 = 0;
    this.replaceOnNextDigit = false;
    this.printRecord('entry', this.format(value), operation === 'add' ? '+' : '−', `${operation === 'add' ? 'Added' : 'Subtracted'} this entered value into subtotal SR and main total TR.`);
    this.entryText = '';
    this.action(key, `${operation === 'add' ? 'SR and TR incremented' : 'SR and TR decremented'} by ${this.format(value)}.`);
  }

  private beginProduct(operation: 'multiply' | 'divide', key: BusicomKeyDefinition): void {
    const value = this.currentEntryValue();
    this.operandAValue = value;
    this.constantValue = operation === 'multiply' ? value : this.constantValue;
    this.pendingOp = operation;
    this.lastOp = operation;
    this.rrS2 = 1;
    this.drS2 = operation === 'multiply' ? 3 : 4;
    this.crS2 = 0;
    this.replaceOnNextDigit = false;
    this.entryText = '';
    this.printRecord('entry', this.format(value), operation === 'multiply' ? '×' : '÷', `Saved the first operand in DR${operation === 'multiply' ? ' and CR' : ''} for ${operation}.`);
    this.action(key, `First operand ${this.format(value)} stored in DR/CR. Enter the second operand, then press =.`);
  }

  private executeEquals(key: BusicomKeyDefinition, memoryAction: 'add' | 'subtract' | null = null): void {
    let result: DecimalValue | null = null;
    const working = this.currentEntryValue();
    if (this.pendingOp === 'multiply' && this.operandAValue) {
      result = multiplyBusicomDecimal(this.operandAValue, working, this.outputPlaces(), this.roundingSwitch);
      this.constantValue = this.operandAValue; // CR retains the original multiplicand for constant multiplication.
      this.drS2 = 0xb;
      this.rrS2 = 0;
    } else if (this.pendingOp === 'divide' && this.operandAValue) {
      result = divideBusicomDecimal(this.operandAValue, working, this.outputPlaces(), this.roundingSwitch);
      this.constantValue = working; // CR retains the divisor for subsequent constant-division entries.
      this.drS2 = 0xc;
      this.rrS2 = 0;
    } else if (this.lastOp === 'multiply' && this.constantValue) {
      // After a multiply, another entered value followed by = is multiplied by CR.
      result = multiplyBusicomDecimal(working, this.constantValue, this.outputPlaces(), this.roundingSwitch);
      this.drS2 = 0xb;
      this.rrS2 = 0;
    } else if (this.lastOp === 'divide' && this.constantValue) {
      // After a divide, another entered value followed by = is divided by CR.
      result = divideBusicomDecimal(working, this.constantValue, this.outputPlaces(), this.roundingSwitch);
      this.drS2 = 0xc;
      this.rrS2 = 0;
    } else if (this.lastOp === 'add' || this.lastOp === 'subtract') {
      result = this.totalValue;
      this.subtotalValue = { ...ZERO };
      this.totalValue = { ...ZERO };
      this.rrS2 = 0;
      this.drS2 = 0;
    } else {
      // The annotated firmware's no-operation state takes its default divide path.
      this.drS2 = 8;
      this.setOverflow('Fresh = follows the documented default divide path (0 ÷ 0). Press C to clear.');
      this.action(key, this.statusText);
      return;
    }

    if (!result) {
      this.setOverflow('Division by zero.');
      this.action(key, 'Division by zero sets the overflow state.');
      return;
    }
    if (!this.valueWithinCapacity(result)) {
      this.setOverflow('Result exceeds the 14-digit number-register range.');
      this.action(key, this.statusText);
      return;
    }

    this.lastResult = result;
    this.entryText = this.valueToEntry(result);
    this.crS2 = 0;
    this.replaceOnNextDigit = true;
    const activeOperation = this.pendingOp ?? this.lastOp;
    const opLabel = activeOperation === 'multiply' ? '×' : activeOperation === 'divide' ? '÷' : '=';
    this.printRecord('result', this.format(result), opLabel, `Result ${this.format(result)} printed.`);
    this.pendingOp = null;
    this.operandAValue = null;
    if (memoryAction) this.applyMemory(memoryAction, result);
    this.action(key, `Result ${this.format(result)} loaded back into WR.${memoryAction ? ` MR ${memoryAction === 'add' ? 'increased' : 'decreased'} too.` : ''}`);
  }

  private updateMemory(operation: 'add' | 'subtract', key: BusicomKeyDefinition, _fromEquals: boolean): void {
    const value = this.currentEntryValue();
    this.applyMemory(operation, value);
    this.printRecord('memory', this.format(value), operation === 'add' ? 'M+' : 'M−', `Memory register MR ${operation === 'add' ? 'increased' : 'decreased'}.`);
    this.action(key, `MR ← MR ${operation === 'add' ? '+' : '−'} WR.`);
  }

  private applyMemory(operation: 'add' | 'subtract', value: DecimalValue): void {
    this.memoryValue = operation === 'add' ? addBusicomDecimal(this.memoryValue, value) : subtractBusicomDecimal(this.memoryValue, value);
    if (!this.valueWithinCapacity(this.memoryValue)) this.setOverflow('Memory register exceeds the 14-digit number-register range.');
  }

  private printOrRecallSubtotal(key: BusicomKeyDefinition): void {
    if (this.lastOp === 'add' || this.lastOp === 'subtract') {
      this.entryText = this.valueToEntry(this.subtotalValue);
      this.subtotalValue = { ...ZERO };
      this.printRecord('subtotal', this.format(this.currentEntryValue()), '◇', 'Subtotal SR recalled and printed.');
      this.action(key, 'Subtotal SR recalled into WR and cleared.');
    } else {
      const value = this.currentEntryValue();
      this.printRecord('entry', this.format(value), '◇', 'Print-only key: current number printed without adding it to totals.');
      this.action(key, 'Current working number printed; totals are unchanged.');
    }
  }

  private exchange(key: BusicomKeyDefinition): void {
    // Preserve the transfer order printed in the annotated pseudo-code table.
    // CR←WR, RR←DR, DR←WR, WR←RR; the final WR therefore receives the value
    // just copied into RR from DR (not the pre-EX RR value).
    const oldWorking = this.currentEntryValue();
    const oldDividend = this.operandAValue ?? ZERO;
    this.constantValue = oldWorking;
    this.lastResult = oldDividend;
    this.operandAValue = oldWorking;
    this.entryText = this.valueToEntry(oldDividend);
    this.pendingOp = null;
    this.rrS2 = 0;
    this.crS2 = this.entryText.includes('.') ? 1 : 8;
    this.replaceOnNextDigit = true;
    this.action(key, `EX transfers CR←WR (${this.format(oldWorking)}), RR←DR (${this.format(oldDividend)}), DR←WR, then WR←RR (${this.format(oldDividend)}).`);
  }

  private calculatePercent(key: BusicomKeyDefinition): void {
    const right = this.currentEntryValue();
    const base = this.operandAValue ?? this.totalValue;
    const hundred: DecimalValue = { coefficient: 100n, scale: 0 };
    const product = multiplyBusicomDecimal(base, right, this.outputPlaces(), this.roundingSwitch);
    const result = divideBusicomDecimal(product, hundred, this.outputPlaces(), this.roundingSwitch);
    if (!result) { this.setOverflow('Percentage divisor is zero.'); this.action(key, this.statusText); return; }
    this.lastResult = result;
    this.entryText = this.valueToEntry(result);
    this.printRecord('result', this.format(result), '%', 'Percentage result printed.');
    this.action(key, 'Percentage = base × entered percentage ÷ 100. This is a teaching-level interpretation of the % key.');
  }

  private calculateSquareRoot(key: BusicomKeyDefinition): void {
    if (!this.sqrtInstalled) {
      this.action(key, 'Square-root ROM is optional and is not installed. Enable the fifth 4001 ROM page to use √.');
      return;
    }
    const input = this.currentEntryValue();
    const result = squareRoot({ coefficient: abs(input.coefficient), scale: input.scale }, this.outputPlaces());
    this.lastResult = result;
    this.entryText = this.valueToEntry(result);
    // The commented listing's floating-mode printer example shows 13 places,
    // including the final zero in SQRT(2) = 1.4142135623730.
    const printedResult = this.decimalSwitch === 8 ? formatBusicomDecimal(result, 13) : this.format(result);
    this.printRecord('result', printedResult, '√', 'Square-root result printed (digit-pair algorithm model).');
    this.action(key, `√ABS(${this.format(input)}) = ${this.format(result)}. The firmware uses a decimal digit-pair, trial-subtraction method; this model uses that same long-square-root method.`);
  }

  private printRecord(kind: BusicomPrintLine['kind'], valueText: string, operation: string, detail: string, forcedInk?: BusicomInk): void {
    const ink: BusicomInk = forcedInk ?? this.printColor;
    const numeric = valueText.replace(/^−/, '-');
    const numberCells = numeric.slice(-15).padStart(15, ' ').split('');
    const special = SPECIAL_DRUM_PRINTS[operation] ?? null;
    const special17 = special ? BUSICOM_PRINTER_DRUM[special.sector].specialColumn17 : '';
    const special18 = special
      ? BUSICOM_PRINTER_DRUM[special.sector].specialColumn18
      : '';
    // Columns 1–15 hold the number, 16 is physically blank, and 17–18 are special.
    const cells = [...numberCells, ' ', special17, special18];
    const sectors: BusicomPrinterSector[] = [];
    for (let sector = 0; sector < BUSICOM_PRINTER_TIMING.sectorsPerRevolution; sector += 1) {
      let mask = 0n;
      numberCells.forEach((character, cellIndex) => {
        if (numberSectorForCharacter(character) === sector) mask |= 1n << BigInt(cellIndex + 3);
      });
      if (special?.sector === sector && special.column17) mask |= 1n;
      if (special?.sector === sector && special.column18) mask |= 1n << 1n;
      const ram0 = (ink === 'red' ? 1 : 0) | (mask !== 0n ? 2 : 0);
      const serialBitsMsbFirst = Array.from({ length: 20 }, (_, bitIndex) =>
        ((mask >> BigInt(19 - bitIndex)) & 1n) === 1n ? '1' : '0',
      ).join('');
      sectors.push({
        sector,
        character: BUSICOM_PRINTER_DRUM[sector].numberColumn,
        hammerMask: mask,
        testPin: 1,
        rom2Input: sector === 0 ? 1 : 0,
        // The 20-bit word is shifted MSB-first through two cascaded 4003s.
        // After the load, ROM0 bit 2 (clock) is idle low; bit 1 retains the last serial data level.
        rom0Output: serialBitsMsbFirst.endsWith('1') ? 0x2 : 0,
        ram0Output: ram0,
        serialBitsMsbFirst,
        serialClockCount: 20,
        elapsedMs: sector * BUSICOM_PRINTER_TIMING.sectorMs,
      });
    }
    this.printerScan = sectors;
    this.hardware.printerHammerMask = 0n;
    this.hardware.printerSerialBits = '';
    this.hardware.printerSerialClockCount = 0;
    this.hardware.activeDrumSector = null;
    this.hardware.testPin = 0;
    this.hardware.rom0Output = 0;
    this.hardware.rom2Input = 0;
    this.hardware.ram0Output = ink === 'red' ? 1 : 0;
    this.hardware.printerCycleElapsedMs = 0;
    this.hardware.printerCycleComplete = false;
    this.printLines.unshift({ id: ++this.sequence, kind, text: valueText, operation, cells, ink, detail });
    this.printLines = this.printLines.slice(0, 80);
  }

  /** Advance the virtual drum by one of its source-documented 28 ms sectors. */
  stepPrinterSector(): BusicomSnapshot {
    if (!this.printerScan.length) {
      this.statusText = 'No pending print line. Enter a number and press a print/function key first.';
      return this.snapshot();
    }
    const current = this.hardware.activeDrumSector;
    const next = current === null ? 0 : current + 1;
    if (next >= BUSICOM_PRINTER_TIMING.sectorsPerRevolution) {
      this.statusText = 'Printer revolution complete. Paper advance has been asserted on RAM0 bit 3.';
      this.hardware.printerCycleComplete = true;
      this.hardware.ram0Output |= 0x8;
      return this.snapshot();
    }
    const sector = this.printerScan[next];
    this.hardware.activeDrumSector = next;
    this.hardware.testPin = sector.testPin;
    this.hardware.rom2Input = sector.rom2Input;
    this.hardware.rom0Output = sector.rom0Output;
    this.hardware.printerHammerMask = sector.hammerMask;
    this.hardware.printerSerialBits = sector.serialBitsMsbFirst;
    this.hardware.printerSerialClockCount = sector.serialClockCount;
    this.hardware.ram0Output = sector.ram0Output | (next === BUSICOM_PRINTER_TIMING.sectorsPerRevolution - 1 ? 0x8 : 0);
    this.hardware.printerCycleElapsedMs = (next + 1) * BUSICOM_PRINTER_TIMING.sectorMs;
    this.hardware.printerCycleComplete = next === BUSICOM_PRINTER_TIMING.sectorsPerRevolution - 1;
    this.statusText = `Printer sector ${next}/12: TEST active for ${BUSICOM_PRINTER_TIMING.sectorMs} ms; ${sector.hammerMask.toString(16).toUpperCase().padStart(5, '0')} hammer pattern.`;
    if (this.hardware.printerCycleComplete) this.statusText += ' Last sector reached; RAM0 bit 3 requests paper advance.';
    return this.snapshot();
  }

  resetPrinterCycle(): BusicomSnapshot {
    this.hardware.activeDrumSector = null;
    this.hardware.testPin = 0;
    this.hardware.rom2Input = 0;
    this.hardware.rom0Output = 0;
    this.hardware.printerHammerMask = 0n;
    this.hardware.printerSerialBits = '';
    this.hardware.printerSerialClockCount = 0;
    this.hardware.printerCycleElapsedMs = 0;
    this.hardware.printerCycleComplete = false;
    this.hardware.ram0Output &= 0x1;
    this.statusText = 'Viewer phase reset to sector-0 index. The physical 141-PF drum rotates continuously; this home control is only a repeatable simulation reference.';
    return this.snapshot();
  }

  setPaperAdvanceButton(pressed: boolean): BusicomSnapshot {
    this.hardware.paperAdvanceButton = pressed;
    if (pressed) this.hardware.rom2Input |= 0x8;
    else this.hardware.rom2Input &= ~0x8;
    this.statusText = pressed ? 'Paper-advance pushbutton asserted on ROM2 input bit 3.' : 'Paper-advance pushbutton released.';
    return this.snapshot();
  }

  private updateStatusPort(): void {
    this.hardware.ram1Output = (this.memoryValue.coefficient !== 0n ? 1 : 0)
      | (this.overflowFlag ? 2 : 0)
      | ((this.entryText.startsWith('−') || this.totalValue.coefficient < 0n) ? 4 : 0);
  }
}

export function busicomDrumSectorForCharacter(character: string): number | null {
  return numberSectorForCharacter(character);
}

export function busicomPrinterTiming(): Readonly<typeof BUSICOM_PRINTER_TIMING> {
  return BUSICOM_PRINTER_TIMING;
}
