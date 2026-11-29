/**
 * Busicom 141-PF reference data transcribed from the 4004.com annotated firmware
 * and wiring tables. Keep source terminology and distinguish observed hardware
 * wiring from explanatory UI models.
 */
export interface BusicomKeyDefinition {
  id: string;
  label: string;
  scanCode: number;
  column: number;
  row: number;
  kind: 'digit' | 'operator' | 'function' | 'memory' | 'special';
}

const rawKeyColumns: readonly (readonly (readonly [string, string, number, BusicomKeyDefinition['kind']])[])[] = [
  [['cm', 'CM', 0x81, 'memory'], ['rm', 'RM', 0x82, 'memory'], ['memory-minus', 'M−', 0x83, 'memory'], ['memory-plus', 'M+', 0x84, 'memory']],
  [['sqrt', '√', 0x85, 'function'], ['percent', '%', 0x86, 'function'], ['memory-eq-minus', 'M=−', 0x87, 'memory'], ['memory-eq-plus', 'M=+', 0x88, 'memory']],
  [['diamond', '◇', 0x89, 'special'], ['divide', '÷', 0x8a, 'operator'], ['multiply', '×', 0x8b, 'operator'], ['equals', '=', 0x8c, 'operator']],
  [['subtract', '−', 0x8d, 'operator'], ['add', '+', 0x8e, 'operator'], ['diamond2', '◇²', 0x8f, 'special'], ['triple-zero', '000', 0x90, 'digit']],
  [['digit-9', '9', 0x91, 'digit'], ['digit-6', '6', 0x92, 'digit'], ['digit-3', '3', 0x93, 'digit'], ['decimal', '.', 0x94, 'digit']],
  [['digit-8', '8', 0x95, 'digit'], ['digit-5', '5', 0x96, 'digit'], ['digit-2', '2', 0x97, 'digit'], ['double-zero', '00', 0x98, 'digit']],
  [['digit-7', '7', 0x99, 'digit'], ['digit-4', '4', 0x9a, 'digit'], ['digit-1', '1', 0x9b, 'digit'], ['digit-0', '0', 0x9c, 'digit']],
  [['sign', 'S', 0x9d, 'function'], ['exchange', 'EX', 0x9e, 'function'], ['clear-entry', 'CE', 0x9f, 'function'], ['clear', 'C', 0xa0, 'function']],
];

export const BUSICOM_KEYS: readonly BusicomKeyDefinition[] = rawKeyColumns.flatMap((column, columnIndex) =>
  column.map(([id, label, scanCode, kind], row) => ({ id, label, scanCode, column: columnIndex, row, kind })),
);

export const BUSICOM_KEY_BY_ID: Readonly<Record<string, BusicomKeyDefinition>> = Object.freeze(
  Object.fromEntries(BUSICOM_KEYS.map((key) => [key.id, key])),
);

/** Rows are rendered left-to-right, but the original table is described by 10 scan columns × 4 row inputs. */
export const BUSICOM_KEY_ROWS: readonly (readonly BusicomKeyDefinition[])[] = [0, 1, 2, 3].map((row) =>
  BUSICOM_KEYS.filter((key) => key.row === row).sort((a, b) => a.column - b.column),
);

export interface BusicomRomRegion {
  start: number;
  end: number;
  label: string;
  description: string;
  optional?: boolean;
}

export const BUSICOM_ROM_MAP: readonly BusicomRomRegion[] = [
  { start: 0x000, end: 0x027, label: 'Main loop', description: 'Regular keyboard scan, service pending input and return to the main loop.' },
  { start: 0x029, end: 0x04a, label: 'Pressed-key processing', description: 'Decode the key scan code, read the decimal-point and rounding switches, and dispatch a function.' },
  { start: 0x04b, end: 0x05f, label: 'Basic pseudo-code engine', description: 'Fetch and execute the application pseudo-instruction stream.' },
  { start: 0x061, end: 0x062, label: 'Keyboard-matrix handling', description: 'Small part of the keyboard-matrix service routine.' },
  { start: 0x063, end: 0x069, label: 'Keyboard shifter handling', description: 'Clock data through the keyboard 4003 shift register.' },
  { start: 0x06a, end: 0x076, label: 'Printer-drum synchronization', description: 'Synchronize the firmware with drum sector and index signals.' },
  { start: 0x077, end: 0x080, label: 'Keyboard-matrix handling', description: 'Continuation of the keyboard matrix service routine.' },
  { start: 0x081, end: 0x0a0, label: 'Scan-code translation table', description: 'Translate keyboard scan codes into function codes and parameters.' },
  { start: 0x0a1, end: 0x0af, label: 'Function dispatch table', description: 'Translate function codes into pseudo-code entry addresses.' },
  { start: 0x0b0, end: 0x0ff, label: 'Main keyboard driver', description: 'Scan the 10-column keyboard matrix and queue pressed keys.' },
  { start: 0x100, end: 0x1f8, label: 'Pseudo-instruction implementations', description: 'Calculator arithmetic, register, state and control primitives.' },
  { start: 0x1f9, end: 0x293, label: 'Printer pseudo-instructions', description: 'Printer data shifting, drum synchronization and paper handling.' },
  { start: 0x294, end: 0x2ff, label: 'Pseudo-instruction implementations', description: 'Additional shared virtual-machine primitives.' },
  { start: 0x300, end: 0x304, label: 'Pseudo-code fetch routines', description: 'Basic interpreter fetch and dispatch support.' },
  { start: 0x305, end: 0x3ff, label: 'Calculator pseudo-code', description: 'High-level calculator functions and state-machine routines.' },
  { start: 0x400, end: 0x418, label: 'SQRT pseudo-code engine', description: 'Entry and control engine for the optional square-root implementation.', optional: true },
  { start: 0x419, end: 0x427, label: 'Unused / NOP area', description: 'Unused locations in the optional fifth 4001 ROM page.', optional: true },
  { start: 0x428, end: 0x446, label: 'SQRT implementation', description: 'Square-root calculator routine.', optional: true },
  { start: 0x447, end: 0x44f, label: 'Unused / NOP area', description: 'Unused locations in the optional fifth 4001 ROM page.', optional: true },
  { start: 0x450, end: 0x450, label: 'SQRT pseudo-code jump', description: 'Jump entry for the optional SQRT pseudo-instructions.', optional: true },
  { start: 0x451, end: 0x4aa, label: 'SQRT pseudo-instructions', description: 'Pseudo-instruction implementation for square-root operations.', optional: true },
  { start: 0x4ab, end: 0x4ff, label: 'Unused / NOP area', description: 'Unused locations in the optional fifth 4001 ROM page.', optional: true },
];

export interface BusicomRamRole {
  nr: number;
  alias: string;
  purpose: string;
}

export const BUSICOM_RAM_ROLES: readonly BusicomRamRole[] = [
  { nr: 0, alias: 'KR', purpose: 'Keyboard buffer and key-press state; not a number register.' },
  { nr: 1, alias: 'WR', purpose: 'Working/input register, usually the second operand.' },
  { nr: 2, alias: 'DR', purpose: 'Dividend or multiplicand; usually the first multiply/divide operand.' },
  { nr: 3, alias: 'RR', purpose: 'Temporary result register for arithmetic.' },
  { nr: 4, alias: 'CR', purpose: 'Constant register for chained multiply/divide operations.' },
  { nr: 5, alias: 'SR', purpose: 'Subtotal accumulator for addition/subtraction.' },
  { nr: 6, alias: 'TR', purpose: 'Main total accumulator for addition/subtraction.' },
  { nr: 7, alias: 'MR', purpose: 'Calculator memory register.' },
];

export interface BusicomStatusCellRole {
  register: string;
  cell: 'S0' | 'S1' | 'S2' | 'S3';
  meaning: string;
}

/** Special 4002 status-character uses described by the annotated Busicom listing. */
export const BUSICOM_STATUS_CELL_ROLES: readonly BusicomStatusCellRole[] = [
  { register: 'NR(1–7)', cell: 'S0', meaning: 'Sign: 0 = positive; 1 or 15 = negative.' },
  { register: 'NR(1–7)', cell: 'S1', meaning: 'Decimal-point position: count of digits after the point.' },
  { register: 'KR', cell: 'S0', meaning: 'Keyboard-buffer pointer.' },
  { register: 'KR', cell: 'S3', meaning: 'Key state: 0 = no key held; 15 = a key is held.' },
  { register: 'WR', cell: 'S2', meaning: 'Rounding switch: 0 = floating; 1 = rounding; 8 = truncating.' },
  { register: 'WR', cell: 'S3', meaning: 'Decimal-point switch: 0, 1, 2, 3, 4, 5, 6 or 8.' },
  { register: 'DR', cell: 'S2', meaning: 'Multiply/divide state.' },
  { register: 'RR', cell: 'S2', meaning: 'Last operation state.' },
  { register: 'CR', cell: 'S2', meaning: 'Digit-entry mode state.' },
  { register: 'SR', cell: 'S2', meaning: 'Overflow state: 0 = clear; 1 = overflow.' },
  { register: 'TR', cell: 'S2', meaning: 'Regularly cleared, but not read by the application.' },
];

export interface BusicomStateCode {
  register: 'RR.S2' | 'DR.S2' | 'CR.S2' | 'SR.S2' | 'WR.S2' | 'WR.S3';
  code: number;
  meaning: string;
}

/** Explicit finite-state codes used by the calculator's interpreted application. */
export const BUSICOM_STATE_CODES: readonly BusicomStateCode[] = [
  { register: 'RR.S2', code: 0x0, meaning: 'New number entered, or an operation ended and its result can be reused.' },
  { register: 'RR.S2', code: 0x1, meaning: 'Last operation was multiplication or division.' },
  { register: 'RR.S2', code: 0x8, meaning: 'Last operation was addition or subtraction.' },
  { register: 'DR.S2', code: 0x0, meaning: 'No multiplication/division started; default divide state.' },
  { register: 'DR.S2', code: 0x3, meaning: 'Multiplication started.' },
  { register: 'DR.S2', code: 0x4, meaning: 'Division started.' },
  { register: 'DR.S2', code: 0x8, meaning: 'Default division with a constant in CR.' },
  { register: 'DR.S2', code: 0xb, meaning: 'Multiplication with a constant in CR.' },
  { register: 'DR.S2', code: 0xc, meaning: 'Division with a constant in CR.' },
  { register: 'CR.S2', code: 0x0, meaning: 'Digit entry has not started.' },
  { register: 'CR.S2', code: 0x1, meaning: 'Digit entry started with a decimal point.' },
  { register: 'CR.S2', code: 0x8, meaning: 'Digit entry started without a decimal point.' },
  { register: 'SR.S2', code: 0x0, meaning: 'No overflow.' },
  { register: 'SR.S2', code: 0x1, meaning: 'Overflow occurred.' },
  { register: 'WR.S2', code: 0x0, meaning: 'Floating-point rounding mode.' },
  { register: 'WR.S2', code: 0x1, meaning: 'Round half up (5/4) at the selected precision.' },
  { register: 'WR.S2', code: 0x8, meaning: 'Truncate at the selected precision.' },
  { register: 'WR.S3', code: 0x0, meaning: 'Decimal point setting: zero places.' },
  { register: 'WR.S3', code: 0x1, meaning: 'Decimal point setting: one place.' },
  { register: 'WR.S3', code: 0x2, meaning: 'Decimal point setting: two places.' },
  { register: 'WR.S3', code: 0x3, meaning: 'Decimal point setting: three places.' },
  { register: 'WR.S3', code: 0x4, meaning: 'Decimal point setting: four places.' },
  { register: 'WR.S3', code: 0x5, meaning: 'Decimal point setting: five places.' },
  { register: 'WR.S3', code: 0x6, meaning: 'Decimal point setting: six places.' },
  { register: 'WR.S3', code: 0x8, meaning: 'Floating-point setting.' },
];

export interface BusicomTraceStep {
  key: string;
  state: string;
  registerEffect: string;
}

/** Source-listing example: the 24 × 3 = 72 state transition. */
export const BUSICOM_MULTIPLY_TRACE: readonly BusicomTraceStep[] = [
  { key: '2', state: 'RR.S2=0 · DR.S2=0', registerEffect: 'WR ← 2' },
  { key: '4', state: 'RR.S2=0 · DR.S2=0', registerEffect: 'WR ← 24' },
  { key: '×', state: 'RR.S2=1 · DR.S2=3', registerEffect: 'DR ← 24 · CR ← 24' },
  { key: '3', state: 'RR.S2=1 · DR.S2=3', registerEffect: 'WR ← 3' },
  { key: '=', state: 'RR.S2=0 · DR.S2=B', registerEffect: 'RR ← DR × WR = 72 · DR ← 0 · WR ← RR' },
];


export interface BusicomFirmwareBlock {
  key: string;
  address: string;
  behaviour: string;
}

export const BUSICOM_FIRMWARE_FUNCTIONS: readonly BusicomFirmwareBlock[] = [
  { key: '+', address: '$391', behaviour: 'Add the entered working number to both subtotal (SR) and main total (TR).' },
  { key: '−', address: '$391', behaviour: 'Subtract the entered working number from subtotal (SR) and main total (TR).' },
  { key: '× / ÷', address: '$306', behaviour: 'Save the first operand in DR and CR; the next number becomes the second operand.' },
  { key: '=', address: '$38A', behaviour: 'Complete multiply/divide, or recall and clear the accumulated main total after add/subtract.' },
  { key: 'M+ / M−', address: '$398', behaviour: 'Add to or subtract from the memory number register (MR).' },
  { key: 'M=+ / M=−', address: '$38A', behaviour: 'Complete the pending calculation, then add or subtract its result from MR.' },
  { key: 'RM / CM', address: '$3FD / $3F9', behaviour: 'Recall memory, or clear the memory register.' },
  { key: 'EX', address: '$3F1', behaviour: 'Exchange working and arithmetic intermediate values.' },
  { key: 'CE / C', address: '$3CA / $3C5', behaviour: 'Clear the current entry, or clear working/operand/subtotal/total state.' },
  { key: '√', address: '$305', behaviour: 'Enter the optional square-root pseudo-code routine in ROM page 4.' },
];

export interface BusicomKeyboardConnectorRow {
  function: string;
  componentWire: string;
  componentPin: number;
  solderWire: string;
  solderPin: number;
  solderFunction: string;
}

/** Keyboard connector assignments transcribed from the 4004.com wiring table. */
export const BUSICOM_KEYBOARD_CONNECTOR: readonly BusicomKeyboardConnectorRow[] = [
  { function: 'CM, RM, M−, M+', componentWire: 'Black', componentPin: 16, solderWire: 'Brown', solderPin: 1, solderFunction: 'Lamp return' },
  { function: '√, %, (M=), M=', componentWire: 'Brown', componentPin: 17, solderWire: 'White', solderPin: 2, solderFunction: '9, 6, 3, .' },
  { function: 'M lamp', componentWire: 'White', componentPin: 18, solderWire: 'White', solderPin: 3, solderFunction: '9, 6, 3, .' },
  { function: 'NEG lamp', componentWire: 'Green', componentPin: 19, solderWire: 'Orange', solderPin: 4, solderFunction: '−, +' },
  { function: 'OVF lamp', componentWire: 'Red', componentPin: 20, solderWire: 'Red', solderPin: 5, solderFunction: '◇, /, ×, =' },
  { function: '8, 5, 2, 00', componentWire: 'Green', componentPin: 21, solderWire: 'Blue', solderPin: 6, solderFunction: '7, 4, 1, 0' },
  { function: '8, 5, 2, 00', componentWire: 'Brown', componentPin: 22, solderWire: 'Blue', solderPin: 7, solderFunction: '7, 4, 1, 0' },
  { function: 'Rounding return', componentWire: 'White', componentPin: 23, solderWire: 'Purple', solderPin: 8, solderFunction: 'S, EX, C, CE' },
  { function: 'Paper advance', componentWire: 'Black', componentPin: 24, solderWire: 'Gray', solderPin: 9, solderFunction: 'D.P. return' },
  { function: 'C, 0, 00, ., =, M=, M+', componentWire: 'Gray', componentPin: 25, solderWire: 'Red', solderPin: 10, solderFunction: 'EX, 4, 5, 6, +, %, RM' },
  { function: 'Round down', componentWire: 'Gray', componentPin: 26, solderWire: 'Red', solderPin: 11, solderFunction: 'D.P. 2' },
  { function: 'D.P. 1, round 5/4', componentWire: 'Brown', componentPin: 27, solderWire: 'Yellow', solderPin: 12, solderFunction: 'CE, 1, 2, 3, ×, (M=), M−' },
  { function: 'S, 7, 8, 9, −, ◇, √, CM', componentWire: 'Brown', componentPin: 28, solderWire: 'Yellow', solderPin: 13, solderFunction: 'D.P. 4' },
  { function: 'D.P. 5', componentWire: 'Green', componentPin: 29, solderWire: 'Orange', solderPin: 14, solderFunction: 'D.P. 3' },
  { function: 'Paper advance', componentWire: 'Green', componentPin: 30, solderWire: 'Blue', solderPin: 15, solderFunction: 'D.P. 6' },
];


/** Electrical selector positions on the two non-key columns of the keyboard matrix. */
export const BUSICOM_DECIMAL_SWITCH_VALUES = [0, 1, 2, 3, 4, 5, 6, 8] as const;
export const BUSICOM_ROUNDING_SWITCH_VALUES = [0, 1, 8] as const;

export interface BusicomPrinterDrumSector {
  sector: number;
  numberColumn: string;
  specialColumn17: string;
  specialColumn18: string;
}

/** The original 13-sector, 18-column character drum table (column 16 is blank). */
export const BUSICOM_PRINTER_DRUM: readonly BusicomPrinterDrumSector[] = [
  { sector: 0, numberColumn: '0', specialColumn17: '◇', specialColumn18: '#' },
  { sector: 1, numberColumn: '1', specialColumn17: '+', specialColumn18: '*' },
  { sector: 2, numberColumn: '2', specialColumn17: '−', specialColumn18: 'I' },
  { sector: 3, numberColumn: '3', specialColumn17: 'X', specialColumn18: 'II' },
  { sector: 4, numberColumn: '4', specialColumn17: '/', specialColumn18: 'III' },
  { sector: 5, numberColumn: '5', specialColumn17: 'M+', specialColumn18: 'M+' },
  { sector: 6, numberColumn: '6', specialColumn17: 'M−', specialColumn18: 'M−' },
  { sector: 7, numberColumn: '7', specialColumn17: '^', specialColumn18: 'T' },
  { sector: 8, numberColumn: '8', specialColumn17: '=', specialColumn18: 'K' },
  { sector: 9, numberColumn: '9', specialColumn17: '√', specialColumn18: 'E' },
  { sector: 10, numberColumn: '.', specialColumn17: '%', specialColumn18: 'Ex' },
  { sector: 11, numberColumn: '.', specialColumn17: 'C', specialColumn18: 'C' },
  { sector: 12, numberColumn: '−', specialColumn17: 'R', specialColumn18: 'M' },
] as const;

export const BUSICOM_PRINTER_COLUMN_COUNT = 18;
export const BUSICOM_PRINTER_HAMMER_BITS: readonly { bit: number; column: number | null; label: string }[] = [
  { bit: 0, column: 17, label: 'Special column 17' },
  { bit: 1, column: 18, label: 'Special column 18' },
  { bit: 2, column: null, label: 'Unused' },
  ...Array.from({ length: 15 }, (_, index) => ({ bit: index + 3, column: index + 1, label: `Number column ${index + 1}` })),
  { bit: 18, column: null, label: 'Unused' },
  { bit: 19, column: null, label: 'Unused' },
];

/** Expanded 13-sector × 18-column character matrix; column 16 is physically empty. */
export const BUSICOM_PRINTER_CHARACTER_MATRIX: readonly (readonly string[])[] = BUSICOM_PRINTER_DRUM.map((sector) => [
  ...Array.from({ length: 15 }, () => sector.numberColumn),
  '',
  sector.specialColumn17,
  sector.specialColumn18,
]);



export interface BusicomSqrt2PrinterRow {
  sector: number;
  hex: string;
  binaryMsbFirst: string;
  meaning: string;
}

/** Exact 20-bit 4003 shift patterns printed in the annotated listing for SQRT(2)=1.4142135623730. */
export const BUSICOM_SQRT2_PRINTER_SEQUENCE: readonly BusicomSqrt2PrinterRow[] = [
  { sector: 0, hex: '20000', binaryMsbFirst: '00100000000000000000', meaning: 'One digit 0 in the number columns.' },
  { sector: 1, hex: '00248', binaryMsbFirst: '00000000001001001000', meaning: 'Three digit 1 hammers.' },
  { sector: 2, hex: '02100', binaryMsbFirst: '00000010000100000000', meaning: 'Two digit 2 hammers.' },
  { sector: 3, hex: '14400', binaryMsbFirst: '00010100010000000000', meaning: 'Three digit 3 hammers.' },
  { sector: 4, hex: '000A0', binaryMsbFirst: '00000000000010100000', meaning: 'Two digit 4 hammers.' },
  { sector: 5, hex: '00800', binaryMsbFirst: '00000000100000000000', meaning: 'One digit 5 hammer.' },
  { sector: 6, hex: '01000', binaryMsbFirst: '00000001000000000000', meaning: 'One digit 6 hammer.' },
  { sector: 7, hex: '08000', binaryMsbFirst: '00001000000000000000', meaning: 'One digit 7 hammer.' },
  { sector: 8, hex: '00000', binaryMsbFirst: '00000000000000000000', meaning: 'Digit 8 is not used.' },
  { sector: 9, hex: '00001', binaryMsbFirst: '00000000000000000001', meaning: 'Special square-root glyph in column 17.' },
  { sector: 10, hex: '00010', binaryMsbFirst: '00000000000000010000', meaning: 'Decimal point hammer.' },
  { sector: 11, hex: '00000', binaryMsbFirst: '00000000000000000000', meaning: 'No character used in this sector.' },
  { sector: 12, hex: '00000', binaryMsbFirst: '00000000000000000000', meaning: 'No character used in this sector.' },
] as const;

export const BUSICOM_PRINTER_TIMING = Object.freeze({
  sectorMs: 28,
  sectorsPerRevolution: 13,
  revolutionMs: 364,
  sectorHz: 35.7,
  revolutionHz: 2.74,
});
