import { hex } from './utils.ts';
import type { AssemblyRecord, AssemblyResult, ParsedAssemblyLine } from './types.ts';

/** Intel 4004 opcode descriptions shared with the CPU trace view. */
const CONDITION_BITS: Record<string, number> = { TZ: 0x1, C1: 0x2, AZ: 0x4, TN: 0x9, C0: 0xA, AN: 0xC };
const FIXED_OPS: Record<string, number> = {
  NOP: 0x00,
  WRM: 0xE0, WMP: 0xE1, WRR: 0xE2, WPM: 0xE3,
  WR0: 0xE4, WR1: 0xE5, WR2: 0xE6, WR3: 0xE7,
  SBM: 0xE8, RDM: 0xE9, RDR: 0xEA, ADM: 0xEB,
  RD0: 0xEC, RD1: 0xED, RD2: 0xEE, RD3: 0xEF,
  CLB: 0xF0, CLC: 0xF1, IAC: 0xF2, CMC: 0xF3,
  CMA: 0xF4, RAL: 0xF5, RAR: 0xF6, TCC: 0xF7,
  DAC: 0xF8, TCS: 0xF9, STC: 0xFA, DAA: 0xFB,
  KBP: 0xFC, DCL: 0xFD
};

export const DESCRIPTION: Record<string, string> = {
  NOP: 'No operation. The CPU advances to the next instruction.',
  JCN: 'Test the selected condition flags and branch within the current 256-byte program page.',
  FIM: 'Fetch an immediate 8-bit value from the next ROM byte into a register pair.',
  SRC: 'Send an index-register pair to the external RAM / ROM command-address interface.',
  FIN: 'Fetch an 8-bit table value indirectly using P0 (R0:R1) into the selected pair. FIN is one byte but takes two memory cycles.',
  JIN: 'Jump indirectly using the selected register pair as the low 8 bits of the address.',
  JUN: 'Load the 12-bit program counter with an absolute ROM address.',
  JMS: 'Push the return address onto the three-level stack, then jump to a subroutine.',
  INC: 'Increment one 4-bit index register modulo 16.',
  ISZ: 'Increment a register; skip to the supplied page-local address if the result is nonzero.',
  ADD: 'Add a register and the carry flag to the accumulator; save the 4-bit carry-out.',
  SUB: 'Subtract a register and the incoming borrow from the accumulator using 4-bit complement arithmetic.',
  LD: 'Copy an index register into the accumulator.',
  XCH: 'Exchange the accumulator and an index register.',
  BBL: 'Return from a subroutine and load an immediate nibble into the accumulator.',
  LDM: 'Load an immediate 4-bit constant into the accumulator.',
  WRM: 'Write the accumulator nibble into the selected main RAM character.',
  WMP: 'Write the accumulator to the selected 4002 RAM output port.',
  WRR: 'Write the accumulator to the selected 4001 ROM output port.',
  WPM: 'Program-memory write command for systems equipped with 4008 / 4009 support.',
  SBM: 'Subtract the selected RAM character and incoming borrow from the accumulator.',
  RDM: 'Read the selected RAM character into the accumulator.',
  RDR: 'Read the selected ROM input port into the accumulator.',
  ADM: 'Add the selected RAM character and carry to the accumulator.',
  CLB: 'Clear the accumulator and carry flag.', CLC: 'Clear the carry flag.',
  IAC: 'Increment the accumulator; set carry on overflow.', CMC: 'Complement the carry flag.',
  CMA: 'Complement all four accumulator bits.', RAL: 'Rotate the accumulator left through the carry flag.',
  RAR: 'Rotate the accumulator right through the carry flag.', TCC: 'Copy carry into the accumulator, then clear carry.',
  DAC: 'Decrement the accumulator; CY is 1 when no borrow occurs and 0 when a borrow occurs.', TCS: 'Transfer carry to the decimal subtract constant (9 or 10), then clear carry.',
  STC: 'Set the carry flag.', DAA: 'If ACC is greater than 9 or CY is 1, add six for BCD correction. Set CY on correction overflow; otherwise preserve CY.',
  KBP: 'Convert a one-hot keyboard nibble to its key number.', DCL: 'Select one of eight command-line banks using the low three accumulator bits.'
};

function parseNumber(token: string): number {
  const value = String(token ?? '').trim();
  if (!value) throw new Error('Expected a numeric value.');
  if (/^\$[0-9a-f]+$/i.test(value)) return parseInt(value.slice(1), 16);
  if (/^0x[0-9a-f]+$/i.test(value)) return parseInt(value.slice(2), 16);
  if (/^0b[01]+$/i.test(value)) return parseInt(value.slice(2), 2);
  if (/^[0-9a-f]+h$/i.test(value)) return parseInt(value.slice(0, -1), 16);
  if (/^\d+$/.test(value)) return parseInt(value, 10);
  throw new Error(`Cannot read number “${value}”. Use decimal, $hex or 0xhex.`);
}

function splitOperands(text: string): string[] {
  return text.trim() ? text.split(',').map((part) => part.trim()).filter(Boolean) : [];
}

function parseRegister(token: string): number {
  const match = /^R(\d{1,2})$/i.exec(token.trim());
  if (!match) throw new Error(`Expected register R0–R15, got “${token}”.`);
  const value = Number(match[1]);
  if (value < 0 || value > 15) throw new Error(`Register R${value} is outside R0–R15.`);
  return value;
}

function parsePair(token: string): number {
  const match = /^P([0-7])$/i.exec(token.trim());
  if (!match) throw new Error(`Expected register pair P0–P7, got “${token}”.`);
  return Number(match[1]);
}

function parseCondition(token: string): number {
  const value = token.toUpperCase().replace(/\s/g, '');
  if (Object.prototype.hasOwnProperty.call(CONDITION_BITS, value)) return CONDITION_BITS[value];
  if (/^(?:\$|0X)?[0-9A-F]+$/.test(value)) return parseNumber(value);
  const pieces = value.split(/[|+]/).filter(Boolean);
  if (!pieces.length) throw new Error('JCN needs a condition (TZ, C1, AZ, TN, C0 or AN).');
  return pieces.reduce((mask, piece) => {
    if (!(piece in CONDITION_BITS)) throw new Error(`Unknown JCN condition “${piece}”.`);
    return mask | CONDITION_BITS[piece];
  }, 0);
}

export function assemble(source: string): AssemblyResult {
  const errors: string[] = [];
  const parsed: ParsedAssemblyLine[] = [];
  const symbols: Record<string, number> = Object.create(null);
  let pc = 0;
  const rawLines = String(source).replace(/\r/g, '').split('\n');

  rawLines.forEach((raw, index) => {
    const lineNo = index + 1;
    let text = raw.split(';')[0].trim();
    if (!text) { parsed.push({ lineNo, raw, empty: true }); return; }
    let label = null;
    const labelMatch = /^([A-Za-z_][\w]*):\s*(.*)$/.exec(text);
    if (labelMatch) {
      label = labelMatch[1].toUpperCase();
      if (Object.prototype.hasOwnProperty.call(symbols, label)) errors.push(`Line ${lineNo}: duplicate label ${label}.`);
      else symbols[label] = pc;
      text = labelMatch[2].trim();
    }
    if (!text) { parsed.push({ lineNo, raw, label, empty: true, address: pc }); return; }
    const match = /^([A-Za-z][A-Za-z0-9]*)\s*(.*)$/.exec(text);
    if (!match) { errors.push(`Line ${lineNo}: cannot parse “${text}”.`); parsed.push({ lineNo, raw, label, error: true }); return; }
    const mnemonic = match[1].toUpperCase();
    const operandText = match[2] || '';
    const args = splitOperands(operandText);
    const address = pc;
    let size = 1;
    try {
      if (mnemonic === 'ORG') {
        if (args.length !== 1) throw new Error('ORG needs one address.');
        pc = parseNumber(args[0]);
        if (pc < 0 || pc > 0xFFF) throw new Error('ORG must be within $000–$FFF.');
      } else if (mnemonic === 'DB') {
        if (!args.length) throw new Error('DB needs one or more byte values.');
        size = args.length;
        pc += size;
      } else if (mnemonic === 'END') {
        if (args.length) throw new Error('END takes no operands.');
      } else {
        size = instructionSize(mnemonic);
        pc += size;
      }
      if (pc > 0x1000) throw new Error('Program exceeds the 4 KB ROM address space.');
    } catch (error) {
      errors.push(`Line ${lineNo}: ${error.message}`);
    }
    parsed.push({ lineNo, raw, label, mnemonic, args, address, size, text });
  });

  const image = new Uint8Array(4096);
  const occupied = new Set();
  const records: AssemblyRecord[] = [];
  for (const line of parsed) {
    if (line.empty || line.error || !line.mnemonic || line.mnemonic === 'ORG' || line.mnemonic === 'END') continue;
    try {
      const bytes = encodeInstruction(line.mnemonic, line.args, line.address, symbols);
      if (bytes.length !== line.size) throw new Error('Internal size mismatch.');
      if (line.address < 0 || line.address + bytes.length > 4096) throw new Error('Instruction is outside the 4 KB ROM address space.');
      bytes.forEach((byte, i) => {
        const location = line.address + i;
        if (occupied.has(location)) throw new Error(`Address $${hex(location, 3)} is defined more than once.`);
        occupied.add(location);
        image[location] = byte;
      });
      records.push({
        lineNo: line.lineNo,
        raw: line.raw,
        label: line.label ?? null,
        mnemonic: line.mnemonic,
        args: line.args ?? [],
        address: line.address,
        size: line.size,
        text: line.text ?? '',
        bytes
      });
    } catch (error) {
      errors.push(`Line ${line.lineNo}: ${error.message}`);
    }
  }
  return { ok: errors.length === 0, errors, image, records, symbols, used: occupied.size, origin: records.length ? Math.min(...records.map((record) => record.address)) : 0 };
}

function instructionSize(mnemonic: string): number {
  if (['JCN', 'FIM', 'JUN', 'JMS', 'ISZ'].includes(mnemonic)) return 2;
  if (mnemonic in FIXED_OPS) return 1;
  if (['SRC', 'FIN', 'JIN'].includes(mnemonic)) return 1;
  if (['INC', 'ADD', 'SUB', 'LD', 'XCH', 'BBL', 'LDM'].includes(mnemonic)) return 1;
  throw new Error(`Unknown instruction or directive “${mnemonic}”.`);
}

function resolveTarget(token: string, symbols: Record<string, number>): number {
  const name = token.toUpperCase();
  if (Object.prototype.hasOwnProperty.call(symbols, name)) return symbols[name];
  return parseNumber(token);
}

function requireArgs(mnemonic: string, args: string[], count: number): void {
  if (args.length !== count) throw new Error(`${mnemonic} expects ${count} operand${count === 1 ? '' : 's'}.`);
}

function encodeInstruction(mnemonic: string, args: string[], address: number, symbols: Record<string, number>): number[] {
  const bytes = [];
  if (mnemonic === 'DB') return args.map((arg) => {
    const value = parseNumber(arg);
    if (value < 0 || value > 255) throw new Error(`DB value ${arg} is outside 0–255.`);
    return value;
  });
  if (mnemonic in FIXED_OPS) {
    requireArgs(mnemonic, args, 0);
    return [FIXED_OPS[mnemonic]];
  }
  if (['INC', 'ADD', 'SUB', 'LD', 'XCH'].includes(mnemonic)) {
    requireArgs(mnemonic, args, 1);
    const r = parseRegister(args[0]);
    const base = { INC: 0x60, ADD: 0x80, SUB: 0x90, LD: 0xA0, XCH: 0xB0 }[mnemonic];
    return [base | r];
  }
  if (['BBL', 'LDM'].includes(mnemonic)) {
    requireArgs(mnemonic, args, 1);
    const value = parseNumber(args[0]);
    if (value < 0 || value > 15) throw new Error(`${mnemonic} immediate must be 0–15.`);
    return [({ BBL: 0xC0, LDM: 0xD0 })[mnemonic] | value];
  }
  if (['FIM', 'SRC', 'FIN', 'JIN'].includes(mnemonic)) {
    requireArgs(mnemonic, args, mnemonic === 'FIM' ? 2 : 1);
    const pair = parsePair(args[0]);
    const base = { FIM: 0x20, SRC: 0x21, FIN: 0x30, JIN: 0x31 }[mnemonic];
    const opcode = base | (pair << 1);
    if (mnemonic === 'FIM') {
      const value = parseNumber(args[1]);
      if (value < 0 || value > 255) throw new Error('FIM immediate must be 0–255.');
      return [opcode, value];
    }
    return [opcode];
  }
  if (['JUN', 'JMS'].includes(mnemonic)) {
    requireArgs(mnemonic, args, 1);
    const target = resolveTarget(args[0], symbols);
    if (target < 0 || target > 0xFFF) throw new Error(`${mnemonic} target must be within $000–$FFF.`);
    return [({ JUN: 0x40, JMS: 0x50 })[mnemonic] | ((target >> 8) & 0x0F), target & 0xFF];
  }
  if (mnemonic === 'JCN') {
    requireArgs(mnemonic, args, 2);
    const condition = parseCondition(args[0]);
    const target = resolveTarget(args[1], symbols);
    if (condition < 0 || condition > 15) throw new Error('JCN condition mask must be 0–15.');
    if (target < 0 || target > 0xFFF) throw new Error('JCN target must be within $000–$FFF.');
    const nextPage = (address + 2) & 0xF00;
    if ((target & 0xF00) !== nextPage) throw new Error(`JCN is page-local: target $${hex(target, 3)} must be in page $${hex(nextPage, 3)}.`);
    return [0x10 | condition, target & 0xFF];
  }
  if (mnemonic === 'ISZ') {
    requireArgs(mnemonic, args, 2);
    const r = parseRegister(args[0]);
    const target = resolveTarget(args[1], symbols);
    if (target < 0 || target > 0xFFF) throw new Error('ISZ target must be within $000–$FFF.');
    const nextPage = (address + 2) & 0xF00;
    if ((target & 0xF00) !== nextPage) throw new Error(`ISZ is page-local: target $${hex(target, 3)} must be in page $${hex(nextPage, 3)}.`);
    return [0x70 | r, target & 0xFF];
  }
  throw new Error(`Unknown instruction “${mnemonic}”.`);
}
