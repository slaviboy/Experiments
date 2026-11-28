/** Typed contracts shared by the assembler, processor and UI. */
export interface ParsedAssemblyLine {
  lineNo: number;
  raw: string;
  label?: string | null;
  empty?: boolean;
  error?: boolean;
  mnemonic?: string;
  args?: string[];
  address?: number;
  size?: number;
  text?: string;
}

export interface AssemblyRecord {
  lineNo: number;
  raw: string;
  label?: string | null;
  mnemonic: string;
  args: string[];
  address: number;
  size: number;
  text: string;
  bytes: number[];
}

export interface AssemblyResult {
  ok: boolean;
  errors: string[];
  image: Uint8Array;
  records: AssemblyRecord[];
  symbols: Record<string, number>;
  used: number;
  origin: number;
}

export interface BusPhase {
  name: string;
  value: string;
  detail: string;
}

export interface CpuInstruction {
  address: number;
  opcode: number;
  operand: number | null;
  bytes: number[];
  mnemonic: string;
  description: string;
  detail: string;
  nextPC: number;
  cycles: number;
  instructionCount: number;
  acc: number;
  carry: number;
  test: number;
  reg: number;
}

export interface CpuSnapshot {
  regs: number[];
  acc: number;
  carry: number;
  test: number;
  pc: number;
  stack: number[];
  cmdLine: number;
  cmdAddress: number;
  instructionCount: number;
  totalClockTicks: number;
  ram: number[][][];
  status: number[][][];
  ramPorts: number[];
  romOutputs: number[];
  lastInstruction: CpuInstruction | null;
  lastUnits: string[];
  lastChangedReg: number;
  lastBus: BusPhase[];
  lastCycleCount: number;
}
