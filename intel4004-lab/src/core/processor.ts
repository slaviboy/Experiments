import { DESCRIPTION } from './assembler.ts';
import { hex } from './utils.ts';
import type { AssemblyResult, BusPhase, CpuInstruction, CpuSnapshot } from './types.ts';

/**
 * Instruction-level Intel 4004 model. This models architectural state and
 * visible bus phases; it is not an electrical or transistor-level simulator.
 */
export class I4004 {
  program: Uint8Array;
  loaded: Set<number>;
  ram: Uint8Array[][];
  status: Uint8Array[][];
  ramPorts: Uint8Array;
  romInputs: Uint8Array;
  romOutputs: Uint8Array;
  regs: Uint8Array;
  acc: number;
  carry: number;
  test: number;
  pc: number;
  stack: number[];
  cmdLine: number;
  cmdAddress: number;
  instructionCount: number;
  totalClockTicks: number;
  lastInstruction: CpuInstruction | null;
  lastUnits: string[];
  lastChangedReg: number;
  lastBus: BusPhase[];
  lastCycleCount: number;
  ramOutputHistory: Array<{ bank: number; value: number }>;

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

  loadProgram(assembled: AssemblyResult): void {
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

  reset(clearRam = false): void {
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
  snapshot(): CpuSnapshot {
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
  restore(state: CpuSnapshot): void {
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

  buildBus(address, opcode, operand, cycles, mnemonic, extraCycle: { address: number; value: number; label: string } | null = null) {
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
    if (cycles === 2) {
      if (operand !== null) bus.push(...makeCycle((address + 1) & 0xFFF, operand, 'Second instruction word'));
      else if (extraCycle) bus.push(...makeCycle(extraCycle.address, extraCycle.value, extraCycle.label));
      else bus.push(...makeCycle((address + 1) & 0xFFF, 0, 'Additional memory cycle'));
    }
    return bus;
  }

  step(): CpuInstruction {
    const address = this.pc;
    const opcode = this.readByte();
    const high = opcode >> 4;
    let operand = null;
    let mnemonic = '???';
    let description = 'Undefined or unimplemented opcode.';
    let cycles = 1;
    let units = ['pc', 'rom', 'decode'];
    let detail = '';
    let extraCycle: { address: number; value: number; label: string } | null = null;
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
        const tableByte = this.program[indirect];
        this.setPair(pair, tableByte);
        cycles = 2;
        extraCycle = { address: indirect, value: tableByte, label: 'FIN indirect table-data fetch' };
        units.push('rom', 'regs'); detail = `ROM[$${hex(indirect, 3)}] → P${pair}; one-byte FIN uses a second memory cycle`;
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
        case 0xF8: { mnemonic = 'DAC'; description = DESCRIPTION.DAC; const old = this.acc; setAcc(old - 1); this.carry = old === 0 ? 0 : 1; detail = `ACC ← $${hex(this.acc)}; CY ← ${this.carry} (${old === 0 ? 'borrow' : 'no borrow'})`; units.push('alu'); break; }
        case 0xF9: mnemonic = 'TCS'; description = DESCRIPTION.TCS; setAcc(9 + this.carry); this.carry = 0; detail = `ACC ← ${this.acc}; CY ← 0`; units.push('alu'); break;
        case 0xFA: mnemonic = 'STC'; description = DESCRIPTION.STC; this.carry = 1; detail = 'CY ← 1'; units.push('alu'); break;
        case 0xFB: { mnemonic = 'DAA'; description = DESCRIPTION.DAA; if (this.acc > 9 || this.carry) { const oldCarry = this.carry; const sum = this.acc + 6; if (sum > 15) this.carry = 1; else this.carry = oldCarry; setAcc(sum); detail = `decimal adjust → ACC $${hex(this.acc)}, CY ${this.carry}`; } else detail = 'no decimal correction required'; units.push('alu'); break; }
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
    this.lastBus = this.buildBus(address, opcode, operand, cycles, mnemonic, extraCycle);
    this.lastInstruction = {
      address, opcode, operand, bytes, mnemonic, description, detail,
      nextPC: this.pc, cycles, instructionCount: this.instructionCount,
      acc: this.acc, carry: this.carry, test: this.test, reg: this.lastChangedReg
    };
    return this.lastInstruction;
  }
}
