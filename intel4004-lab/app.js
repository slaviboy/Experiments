/*
 * 4004 Microprocessor Lab
 * Educational instruction-level emulator. This is a software model, not a
 * transistor-level electrical simulation or a cycle-perfect pin model.
 */
(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const hex = (value, width = 1) => (value >>> 0).toString(16).toUpperCase().padStart(width, '0');
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const EXAMPLES = {
    add: `; Add two 4-bit values. Result: R9:R8\n; Change the starting R0/R1 values in the CPU panel.\n        LD  R0\n        ADD R1\n        XCH R8\n        TCC\n        XCH R9\nDONE:   JUN DONE`,
    count: `; Count R0 down from 5 to zero.\n        LDM 5\n        XCH R0\nLOOP:   LD  R0\n        DAC\n        XCH R0\n        LD  R0\n        JCN AN, LOOP\nDONE:   JUN DONE`,
    mul: `; Multiply R0 by R1 using repeated addition.\n; R8 = low nibble, R9 = high nibble.\n        LDM 0\n        XCH R8\n        LDM 0\n        XCH R9\n        LD  R1\n        XCH R10\n        LD  R10\n        JCN AZ, DONE\nLOOP:   LD  R8\n        ADD R0\n        XCH R8\n        TCC\n        ADD R9\n        XCH R9\n        LD  R10\n        DAC\n        XCH R10\n        LD  R10\n        JCN AN, LOOP\nDONE:   JUN DONE`,
    div: `; Integer division: quotient R8, remainder R9.\n; Repeatedly subtract R1 from R9.\n        LDM 0\n        XCH R8\n        LD  R0\n        XCH R9\n        LD  R1\n        JCN AZ, ERR\nLOOP:   LD  R9\n        CLC\n        SUB R1\n        JCN C0, DONE\n        XCH R9\n        INC R8\n        JUN LOOP\nERR:    LDM 1\n        XCH R10\nDONE:   JUN DONE`
     ,ram: `; Select virtual bank 5, write nibble A, then read it back.\n        LDM 5\n        DCL\n        FIM P0, $00\n        SRC P0\n        LDM $A\n        WRM\n        LDM 0\n        RDM\nDONE:   JUN DONE`
  };
  const CALC_PROGRAMS = {
    add: `; 4-bit addition. R8 = low nibble, R9 = carry.\n        LD  R0\n        ADD R1\n        XCH R8\n        TCC\n        XCH R9\nDONE:   JUN DONE`,
    subtract: `; Signed single-digit subtraction.\n; R8 = magnitude, R9 = sign (1 means negative).\n        LD  R0\n        CLC\n        SUB R1\n        XCH R8\n        JCN C1, POS\n        LD  R8\n        CMA\n        IAC\n        XCH R8\n        LDM 1\n        XCH R9\n        JUN DONE\nPOS:    LDM 0\n        XCH R9\nDONE:   JUN DONE`,
    multiply: `; Multiply by repeated addition.\n; R8:R9 = 8-bit result, R10 = loop counter.\n        LDM 0\n        XCH R8\n        LDM 0\n        XCH R9\n        LD  R1\n        XCH R10\n        LD  R10\n        JCN AZ, DONE\nLOOP:   LD  R8\n        ADD R0\n        XCH R8\n        TCC\n        ADD R9\n        XCH R9\n        LD  R10\n        DAC\n        XCH R10\n        LD  R10\n        JCN AN, LOOP\nDONE:   JUN DONE`,
    divide: `; Integer divide by repeated subtraction.\n; R8 = quotient, R9 = remainder.\n        LDM 0\n        XCH R8\n        LD  R0\n        XCH R9\n        LD  R1\n        JCN AZ, ERR\nLOOP:   LD  R9\n        CLC\n        SUB R1\n        JCN C0, DONE\n        XCH R9\n        INC R8\n        JUN LOOP\nERR:    LDM 1\n        XCH R10\nDONE:   JUN DONE`
  };

  const CONDITION_BITS = { TZ: 1, C1: 2, AZ: 4, TN: 8, C0: 10, AN: 12 };
  const FIXED_OPS = {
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

  const DESCRIPTION = {
    NOP: 'No operation. The CPU advances to the next instruction.',
    JCN: 'Test the selected condition flags and branch within the current 256-byte program page.',
    FIM: 'Fetch an immediate 8-bit value from the next ROM byte into a register pair.',
    SRC: 'Send an index-register pair to the external RAM / ROM command-address interface.',
    FIN: 'Fetch an 8-bit value indirectly from the current ROM page using R0:R1.',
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
    DAC: 'Decrement the accumulator.', TCS: 'Transfer carry to the decimal subtract constant (9 or 10), then clear carry.',
    STC: 'Set the carry flag.', DAA: 'Decimal-adjust the accumulator by adding six when required.',
    KBP: 'Convert a one-hot keyboard nibble to its key number.', DCL: 'Select one of eight command-line banks using the low three accumulator bits.'
  };

  function parseNumber(token) {
    const value = String(token ?? '').trim();
    if (!value) throw new Error('Expected a numeric value.');
    if (/^\$[0-9a-f]+$/i.test(value)) return parseInt(value.slice(1), 16);
    if (/^0x[0-9a-f]+$/i.test(value)) return parseInt(value.slice(2), 16);
    if (/^0b[01]+$/i.test(value)) return parseInt(value.slice(2), 2);
    if (/^[0-9a-f]+h$/i.test(value)) return parseInt(value.slice(0, -1), 16);
    if (/^\d+$/.test(value)) return parseInt(value, 10);
    throw new Error(`Cannot read number “${value}”. Use decimal, $hex or 0xhex.`);
  }

  function splitOperands(text) {
    return text.trim() ? text.split(',').map((part) => part.trim()).filter(Boolean) : [];
  }

  function parseRegister(token) {
    const match = /^R(\d{1,2})$/i.exec(token.trim());
    if (!match) throw new Error(`Expected register R0–R15, got “${token}”.`);
    const value = Number(match[1]);
    if (value < 0 || value > 15) throw new Error(`Register R${value} is outside R0–R15.`);
    return value;
  }

  function parsePair(token) {
    const match = /^P([0-7])$/i.exec(token.trim());
    if (!match) throw new Error(`Expected register pair P0–P7, got “${token}”.`);
    return Number(match[1]);
  }

  function parseCondition(token) {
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

  function assemble(source) {
    const errors = [];
    const parsed = [];
    const symbols = Object.create(null);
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
    const records = [];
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
        records.push({ ...line, bytes });
      } catch (error) {
        errors.push(`Line ${line.lineNo}: ${error.message}`);
      }
    }
    return { ok: errors.length === 0, errors, image, records, symbols, used: occupied.size, origin: records.length ? Math.min(...records.map((record) => record.address)) : 0 };
  }

  function instructionSize(mnemonic) {
    if (['JCN', 'FIM', 'JUN', 'JMS', 'ISZ'].includes(mnemonic)) return 2;
    if (mnemonic in FIXED_OPS) return 1;
    if (['SRC', 'FIN', 'JIN'].includes(mnemonic)) return 1;
    if (['INC', 'ADD', 'SUB', 'LD', 'XCH', 'BBL', 'LDM'].includes(mnemonic)) return 1;
    throw new Error(`Unknown instruction or directive “${mnemonic}”.`);
  }

  function resolveTarget(token, symbols) {
    const name = token.toUpperCase();
    if (Object.prototype.hasOwnProperty.call(symbols, name)) return symbols[name];
    return parseNumber(token);
  }

  function requireArgs(mnemonic, args, count) {
    if (args.length !== count) throw new Error(`${mnemonic} expects ${count} operand${count === 1 ? '' : 's'}.`);
  }

  function encodeInstruction(mnemonic, args, address, symbols) {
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

  class I4004 {
    constructor() {
      this.program = new Uint8Array(4096);
      this.loaded = new Set();
      this.ram = Array.from({ length: 8 }, () => Array.from({ length: 4 }, () => new Uint8Array(16)));
      this.status = Array.from({ length: 8 }, () => Array.from({ length: 4 }, () => new Uint8Array(4)));
      this.ramPorts = new Uint8Array(8);
      this.romInputs = new Uint8Array(8);
      this.romOutputs = new Uint8Array(8);
      this.reset(false);
    }

    loadProgram(assembled) {
      this.program.fill(0);
      this.loaded = new Set();
      for (const record of assembled.records) {
        record.bytes.forEach((byte, index) => {
          const address = record.address + index;
          this.program[address] = byte;
          this.loaded.add(address);
        });
      }
      this.reset(false);
    }

    reset(clearRam = false) {
      this.regs = new Uint8Array(16);
      this.acc = 0;
      this.carry = 0;
      this.test = 0;
      this.pc = 0;
      this.stack = [];
      this.cmdLine = 0;
      this.cmdAddress = 0;
      this.instructionCount = 0;
      this.totalClockTicks = 0;
      this.lastInstruction = null;
      this.lastUnits = [];
      this.lastChangedReg = -1;
      this.lastBus = [];
      this.lastCycleCount = 0;
      this.ramOutputHistory = [];
      if (clearRam) {
        this.ram.forEach((bank) => bank.forEach((register) => register.fill(0)));
        this.status.forEach((bank) => bank.forEach((register) => register.fill(0)));
        this.ramPorts.fill(0); this.romOutputs.fill(0);
      }
    }

    readByte() {
      const value = this.program[this.pc & 0xFFF];
      this.pc = (this.pc + 1) & 0xFFF;
      return value;
    }

    pairValue(pair) { return ((this.regs[pair * 2] & 15) << 4) | (this.regs[pair * 2 + 1] & 15); }
    setPair(pair, value) { this.regs[pair * 2] = (value >> 4) & 15; this.regs[pair * 2 + 1] = value & 15; this.lastChangedReg = pair * 2 + 1; }
    ramLocation() { return { bank: this.cmdLine & 7, register: (this.cmdAddress >> 4) & 3, character: this.cmdAddress & 15 }; }
    currentRam() { const loc = this.ramLocation(); return this.ram[loc.bank][loc.register][loc.character] & 15; }
    setRam(value) { const loc = this.ramLocation(); this.ram[loc.bank][loc.register][loc.character] = value & 15; }
    snapshot() {
      return {
        regs: Array.from(this.regs), acc: this.acc, carry: this.carry, test: this.test, pc: this.pc,
        stack: [...this.stack], cmdLine: this.cmdLine, cmdAddress: this.cmdAddress,
        instructionCount: this.instructionCount, totalClockTicks: this.totalClockTicks,
        ram: this.ram.map((bank) => bank.map((reg) => Array.from(reg))),
        status: this.status.map((bank) => bank.map((reg) => Array.from(reg))),
        ramPorts: Array.from(this.ramPorts), romOutputs: Array.from(this.romOutputs),
        lastInstruction: this.lastInstruction, lastUnits: [...this.lastUnits], lastChangedReg: this.lastChangedReg,
        lastBus: [...this.lastBus], lastCycleCount: this.lastCycleCount
      };
    }
    restore(state) {
      this.regs.set(state.regs); this.acc = state.acc; this.carry = state.carry; this.test = state.test; this.pc = state.pc;
      this.stack = [...state.stack]; this.cmdLine = state.cmdLine; this.cmdAddress = state.cmdAddress;
      this.instructionCount = state.instructionCount; this.totalClockTicks = state.totalClockTicks;
      state.ram.forEach((bank, b) => bank.forEach((reg, r) => this.ram[b][r].set(reg)));
      state.status.forEach((bank, b) => bank.forEach((reg, r) => this.status[b][r].set(reg)));
      this.ramPorts.set(state.ramPorts); this.romOutputs.set(state.romOutputs);
      this.lastInstruction = state.lastInstruction; this.lastUnits = [...state.lastUnits]; this.lastChangedReg = state.lastChangedReg;
      this.lastBus = [...state.lastBus]; this.lastCycleCount = state.lastCycleCount;
    }

    conditionTrue(mask) {
      // JCN uses bits 0–2 to select TEST, carry or accumulator-zero;
      // bit 3 complements the selected condition (TZ/TN, C1/C0, AZ/AN).
      const selected = mask & 0x7;
      const condition = Boolean(((selected & 0x1) && this.test === 0) || ((selected & 0x2) && this.carry === 1) || ((selected & 0x4) && this.acc === 0));
      return (mask & 0x8) ? !condition : condition;
    }

    buildBus(address, opcode, operand, cycles, mnemonic) {
      const makeCycle = (wordAddress, byte, label) => {
        const value = byte & 255;
        return [
          { name: 'A1', value: hex((wordAddress >> 8) & 15), detail: `Address high nibble ${hex((wordAddress >> 8) & 15)} on D0–D3` },
          { name: 'A2', value: hex((wordAddress >> 4) & 15), detail: `Address middle nibble ${hex((wordAddress >> 4) & 15)} on D0–D3` },
          { name: 'A3', value: hex(wordAddress & 15), detail: `Address low nibble ${hex(wordAddress & 15)} on D0–D3` },
          { name: 'M1', value: hex(value >> 4), detail: `${label} high nibble / OPR ${hex(value >> 4)}` },
          { name: 'M2', value: hex(value & 15), detail: `${label} low nibble / OPA ${hex(value & 15)}` },
          { name: 'X1', value: '·', detail: `${mnemonic}: operation decode and control setup` },
          { name: 'X2', value: '·', detail: `${mnemonic}: datapath / bus operation` },
          { name: 'X3', value: '·', detail: `${mnemonic}: write-back and cycle complete` }
        ];
      };
      const bus = makeCycle(address, opcode, 'Opcode');
      if (cycles === 2) bus.push(...makeCycle((address + 1) & 0xFFF, operand, 'Second word'));
      return bus;
    }

    step() {
      const address = this.pc;
      const opcode = this.readByte();
      const high = opcode >> 4;
      let operand = null;
      let mnemonic = '???';
      let description = 'Undefined or unimplemented opcode.';
      let cycles = 1;
      let units = ['pc', 'rom', 'decode'];
      let detail = '';
      this.lastChangedReg = -1;

      const readSecond = () => { cycles = 2; operand = this.readByte(); return operand; };
      const setAcc = (value) => { this.acc = value & 15; units.push('acc'); };
      const writeReg = (index, value) => { this.regs[index] = value & 15; this.lastChangedReg = index; units.push('regs'); };
      const popStack = () => this.stack.length ? this.stack.pop() : 0;

      if (high === 0) {
        if (opcode === 0) { mnemonic = 'NOP'; description = DESCRIPTION.NOP; }
        else { mnemonic = 'RES'; description = 'Reserved opcode in the 0000 family.'; detail = `reserved opcode $${hex(opcode, 2)}`; }
      } else if (high === 1) {
        mnemonic = 'JCN'; description = DESCRIPTION.JCN; const targetByte = readSecond();
        const mask = opcode & 15; const take = this.conditionTrue(mask);
        if (take) this.pc = (this.pc & 0xF00) | targetByte;
        detail = `condition mask $${hex(mask)} ${take ? 'TRUE' : 'FALSE'}${take ? ` → PC $${hex(this.pc, 3)}` : ''}`;
        units.push('pc');
      } else if (high === 2) {
        const pair = (opcode >> 1) & 7;
        if ((opcode & 1) === 0) {
          mnemonic = 'FIM'; description = DESCRIPTION.FIM; const immediate = readSecond();
          this.setPair(pair, immediate); units.push('regs'); detail = `P${pair} ← $${hex(immediate, 2)}`;
        } else {
          mnemonic = 'SRC'; description = DESCRIPTION.SRC;
          this.cmdAddress = this.pairValue(pair); units.push('bus'); detail = `command address ← P${pair} = $${hex(this.cmdAddress, 2)}`;
        }
      } else if (high === 3) {
        const pair = (opcode >> 1) & 7;
        if ((opcode & 1) === 0) {
          mnemonic = 'FIN'; description = DESCRIPTION.FIN;
          const indirect = ((this.pc & 0xF00) | this.pairValue(0)) & 0xFFF;
          this.setPair(pair, this.program[indirect]); units.push('rom', 'regs'); detail = `ROM[$${hex(indirect, 3)}] → P${pair}`;
        } else {
          mnemonic = 'JIN'; description = DESCRIPTION.JIN;
          const destination = (this.pc & 0xF00) | this.pairValue(pair);
          this.pc = destination; units.push('pc'); detail = `PC low byte ← P${pair} ($${hex(destination, 3)})`;
        }
      } else if (high === 4 || high === 5) {
        const target = ((opcode & 15) << 8) | readSecond();
        if (high === 4) { mnemonic = 'JUN'; description = DESCRIPTION.JUN; this.pc = target; detail = `PC ← $${hex(target, 3)}`; }
        else { mnemonic = 'JMS'; description = DESCRIPTION.JMS; if (this.stack.length === 3) this.stack.shift(); this.stack.push(this.pc); this.pc = target; detail = `push $${hex(this.stack[this.stack.length - 1], 3)}; PC ← $${hex(target, 3)}`; units.push('stack'); }
        units.push('pc');
      } else if (high === 6) {
        const r = opcode & 15; mnemonic = 'INC'; description = DESCRIPTION.INC; writeReg(r, this.regs[r] + 1); detail = `R${r} ← $${hex(this.regs[r])}`;
      } else if (high === 7) {
        const r = opcode & 15; const targetByte = readSecond(); mnemonic = 'ISZ'; description = DESCRIPTION.ISZ;
        writeReg(r, this.regs[r] + 1); const take = this.regs[r] !== 0;
        if (take) this.pc = (this.pc & 0xF00) | targetByte;
        detail = `R${r} ← $${hex(this.regs[r])}; ${take ? 'nonzero → branch' : 'zero → continue'}`; units.push('pc');
      } else if (high === 8) {
        const r = opcode & 15; mnemonic = 'ADD'; description = DESCRIPTION.ADD;
        const sum = this.acc + this.regs[r] + this.carry; this.carry = sum > 15 ? 1 : 0; setAcc(sum); units.push('alu'); detail = `ACC + R${r} + CY = $${hex(sum)} → ACC $${hex(this.acc)}, CY ${this.carry}`;
      } else if (high === 9) {
        const r = opcode & 15; mnemonic = 'SUB'; description = DESCRIPTION.SUB;
        const sum = this.acc + (15 - this.regs[r]) + (1 - this.carry); this.carry = sum > 15 ? 1 : 0; setAcc(sum); units.push('alu'); detail = `ACC − R${r} − borrow → ACC $${hex(this.acc)}, CY ${this.carry} (1 = no borrow)`;
      } else if (high === 10) {
        const r = opcode & 15; mnemonic = 'LD'; description = DESCRIPTION.LD; setAcc(this.regs[r]); detail = `ACC ← R${r} ($${hex(this.acc)})`;
      } else if (high === 11) {
        const r = opcode & 15; mnemonic = 'XCH'; description = DESCRIPTION.XCH; const old = this.acc; setAcc(this.regs[r]); writeReg(r, old); detail = `ACC ↔ R${r}; ACC $${hex(this.acc)}, R${r} $${hex(this.regs[r])}`;
      } else if (high === 12) {
        const value = opcode & 15; mnemonic = 'BBL'; description = DESCRIPTION.BBL; setAcc(value); this.pc = popStack(); detail = `ACC ← $${hex(value)}; return to PC $${hex(this.pc, 3)}`; units.push('stack', 'pc');
      } else if (high === 13) {
        const value = opcode & 15; mnemonic = 'LDM'; description = DESCRIPTION.LDM; setAcc(value); detail = `ACC ← $${hex(value)}`;
      } else if (high === 14) {
        const bank = this.cmdLine & 7; const register = (this.cmdAddress >> 4) & 3; const char = this.cmdAddress & 15;
        if (opcode === 0xE0) { mnemonic = 'WRM'; description = DESCRIPTION.WRM; this.setRam(this.acc); detail = `RAM[bank ${bank}, reg ${register}, char ${char}] ← $${hex(this.acc)}`; units.push('bus'); }
        else if (opcode === 0xE1) { mnemonic = 'WMP'; description = DESCRIPTION.WMP; this.ramPorts[bank] = this.acc; this.ramOutputHistory.push({ bank, value: this.acc }); detail = `4002 output port ${bank} ← $${hex(this.acc)}`; units.push('bus'); }
        else if (opcode === 0xE2) { mnemonic = 'WRR'; description = DESCRIPTION.WRR; this.romOutputs[bank] = this.acc; detail = `4001 output port ${bank} ← $${hex(this.acc)}`; units.push('bus'); }
        else if (opcode === 0xE3) { mnemonic = 'WPM'; description = DESCRIPTION.WPM; detail = `program-memory write request at command address $${hex(this.cmdAddress, 2)} (external 4008/4009 not connected)`; units.push('bus'); }
        else if (opcode >= 0xE4 && opcode <= 0xE7) { const statusIndex = opcode & 3; mnemonic = `WR${statusIndex}`; description = DESCRIPTION[`WR${statusIndex}`] || 'Write RAM status character.'; this.status[bank][register][statusIndex] = this.acc; detail = `status[${bank}][${register}][${statusIndex}] ← $${hex(this.acc)}`; units.push('bus'); }
        else if (opcode === 0xE8) { mnemonic = 'SBM'; description = DESCRIPTION.SBM; const value = this.currentRam(); const sum = this.acc + (15 - value) + (1 - this.carry); this.carry = sum > 15 ? 1 : 0; setAcc(sum); units.push('alu', 'bus'); detail = `ACC − RAM[$${hex(this.cmdAddress, 2)}] → $${hex(this.acc)}, CY ${this.carry}`; }
        else if (opcode === 0xE9) { mnemonic = 'RDM'; description = DESCRIPTION.RDM; setAcc(this.currentRam()); units.push('bus'); detail = `ACC ← RAM[$${hex(this.cmdAddress, 2)}] = $${hex(this.acc)}`; }
        else if (opcode === 0xEA) { mnemonic = 'RDR'; description = DESCRIPTION.RDR; setAcc(this.romInputs[bank]); units.push('bus'); detail = `ACC ← 4001 input port ${bank} = $${hex(this.acc)}`; }
        else if (opcode === 0xEB) { mnemonic = 'ADM'; description = DESCRIPTION.ADM; const value = this.currentRam(); const sum = this.acc + value + this.carry; this.carry = sum > 15 ? 1 : 0; setAcc(sum); units.push('alu', 'bus'); detail = `ACC + RAM[$${hex(this.cmdAddress, 2)}] → $${hex(this.acc)}, CY ${this.carry}`; }
        else if (opcode >= 0xEC && opcode <= 0xEF) { const statusIndex = opcode & 3; mnemonic = `RD${statusIndex}`; description = `Read RAM status character ${statusIndex} into the accumulator.`; setAcc(this.status[bank][register][statusIndex]); units.push('bus'); detail = `ACC ← status[${bank}][${register}][${statusIndex}] = $${hex(this.acc)}`; }
      } else if (high === 15) {
        const value = opcode & 15;
        switch (opcode) {
          case 0xF0: mnemonic = 'CLB'; description = DESCRIPTION.CLB; setAcc(0); this.carry = 0; detail = 'ACC ← 0; CY ← 0'; units.push('alu'); break;
          case 0xF1: mnemonic = 'CLC'; description = DESCRIPTION.CLC; this.carry = 0; detail = 'CY ← 0'; units.push('alu'); break;
          case 0xF2: { mnemonic = 'IAC'; description = DESCRIPTION.IAC; const sum = this.acc + 1; this.carry = sum > 15 ? 1 : 0; setAcc(sum); detail = `ACC + 1 → $${hex(this.acc)}, CY ${this.carry}`; units.push('alu'); break; }
          case 0xF3: mnemonic = 'CMC'; description = DESCRIPTION.CMC; this.carry ^= 1; detail = `CY ← ${this.carry}`; units.push('alu'); break;
          case 0xF4: mnemonic = 'CMA'; description = DESCRIPTION.CMA; setAcc(this.acc ^ 15); detail = `ACC ← NOT ACC = $${hex(this.acc)}`; units.push('alu'); break;
          case 0xF5: { mnemonic = 'RAL'; description = DESCRIPTION.RAL; const oldCarry = this.carry; this.carry = (this.acc >> 3) & 1; setAcc(((this.acc << 1) & 15) | oldCarry); detail = `rotate left → ACC $${hex(this.acc)}, CY ${this.carry}`; units.push('alu'); break; }
          case 0xF6: { mnemonic = 'RAR'; description = DESCRIPTION.RAR; const oldCarry = this.carry; this.carry = this.acc & 1; setAcc((this.acc >> 1) | (oldCarry << 3)); detail = `rotate right → ACC $${hex(this.acc)}, CY ${this.carry}`; units.push('alu'); break; }
          case 0xF7: mnemonic = 'TCC'; description = DESCRIPTION.TCC; setAcc(this.carry); this.carry = 0; detail = `ACC ← carry ($${hex(this.acc)}); CY ← 0`; units.push('alu'); break;
          case 0xF8: { mnemonic = 'DAC'; description = DESCRIPTION.DAC; const old = this.acc; setAcc(old - 1); this.carry = old === 0 ? 1 : 0; detail = `ACC ← $${hex(this.acc)}${old === 0 ? ' (borrow)' : ''}`; units.push('alu'); break; }
          case 0xF9: mnemonic = 'TCS'; description = DESCRIPTION.TCS; setAcc(9 + this.carry); this.carry = 0; detail = `ACC ← ${this.acc}; CY ← 0`; units.push('alu'); break;
          case 0xFA: mnemonic = 'STC'; description = DESCRIPTION.STC; this.carry = 1; detail = 'CY ← 1'; units.push('alu'); break;
          case 0xFB: { mnemonic = 'DAA'; description = DESCRIPTION.DAA; if (this.acc > 9 || this.carry) { const sum = this.acc + 6; this.carry = sum > 15 ? 1 : 0; setAcc(sum); detail = `decimal adjust → ACC $${hex(this.acc)}, CY ${this.carry}`; } else detail = 'no decimal correction required'; units.push('alu'); break; }
          case 0xFC: { mnemonic = 'KBP'; description = DESCRIPTION.KBP; const map = { 0: 0, 1: 1, 2: 2, 4: 3, 8: 4 }; setAcc(Object.prototype.hasOwnProperty.call(map, this.acc) ? map[this.acc] : 15); detail = `keyboard nibble → $${hex(this.acc)}`; units.push('alu'); break; }
          case 0xFD: mnemonic = 'DCL'; description = DESCRIPTION.DCL; this.cmdLine = this.acc & 7; detail = `command line bank ← ${this.cmdLine}`; units.push('bus'); break;
          default: mnemonic = 'RES'; description = 'Reserved opcode.'; detail = `reserved operation $${hex(value)}`;
        }
      }

      this.instructionCount += 1;
      this.lastCycleCount = cycles;
      this.totalClockTicks += cycles * 8;
      this.lastUnits = [...new Set(units)];
      const bytes = operand === null ? [opcode] : [opcode, operand];
      this.lastBus = this.buildBus(address, opcode, operand, cycles, mnemonic);
      this.lastInstruction = {
        address, opcode, operand, bytes, mnemonic, description, detail,
        nextPC: this.pc, cycles, instructionCount: this.instructionCount,
        acc: this.acc, carry: this.carry, test: this.test, reg: this.lastChangedReg
      };
      return this.lastInstruction;
    }
  }

  // UI navigation
  function showTab(name) {
    $$('.tab').forEach((tab) => tab.classList.toggle('active', tab.dataset.tab === name));
    $$('.tab-panel').forEach((panel) => panel.classList.toggle('active', panel.id === `${name}Panel`));
    if (name === 'hardware') drawDie();
  }
  $$('.tab').forEach((tab) => tab.addEventListener('click', () => showTab(tab.dataset.tab)));
  $$('[data-tab-target]').forEach((button) => button.addEventListener('click', () => showTab(button.dataset.tabTarget)));
  $$('[data-load-example]').forEach((button) => button.addEventListener('click', () => { loadStudioExample(button.dataset.loadExample); showTab('studio'); }));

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
    $('#phaseDetail').textContent = bus.length ? bus.slice(0, 8).map((slot) => `${slot.name}:${slot.value}`).join('  ·  ') + (bus.length > 8 ? '  /  second word → 8 more phases' : '') : 'Address → memory → execute';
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
    $('#calcRegisterGrid').innerHTML = Array.from(calcCpu.regs).map((value, index) => `<div class="reg-cell ${calcCpu.lastChangedReg === index ? 'changed' : ''}"><small>R${index}</small><b>${hex(value)}</b></div>`).join('');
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
})();
