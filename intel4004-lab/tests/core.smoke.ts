import { assemble } from '../src/core/assembler.ts';
import { I4004 } from '../src/core/processor.ts';
import { CALC_PROGRAMS, EXAMPLES } from '../src/data/examples.ts';
import { INSTRUCTION_REFERENCE } from '../src/data/instruction-reference.ts';
import { MCS4_CHIPS } from '../src/data/chipset.ts';
import { Busicom141PF, busicomDrumSectorForCharacter, busicomRoundingSwitchCode } from '../src/core/busicom.ts';
import { BUSICOM_KEYS, BUSICOM_PRINTER_DRUM, BUSICOM_PRINTER_TIMING, BUSICOM_PRINTER_CHARACTER_MATRIX, BUSICOM_PRINTER_HAMMER_BITS, BUSICOM_SQRT2_PRINTER_SEQUENCE, BUSICOM_ROM_MAP, BUSICOM_STATE_CODES, BUSICOM_MULTIPLY_TRACE } from '../src/data/busicom.ts';
import { analyseMosNetwork } from '../src/circuit/solver.ts';
import type { CircuitComponent, CircuitWire, Point } from '../src/circuit/types.ts';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`Smoke test failed: ${message}`);
}

function runCalculator(source: string, left: number, right: number, maxSteps = 600): I4004 {
  const result = assemble(source);
  assert(result.ok, `calculator source assembles: ${result.errors.join('; ')}`);
  const cpu = new I4004();
  cpu.loadProgram(result);
  cpu.regs[0] = left;
  cpu.regs[1] = right;
  for (let i = 0; i < maxSteps; i += 1) cpu.step();
  return cpu;
}

function point(component: CircuitComponent, pin: string): Point {
  const offsets: Record<string, Point> = {
    G: { x: -38, y: 0 }, S: { x: 0, y: -36 }, D: { x: 0, y: 36 },
  };
  let offset = offsets[pin];
  if (pin === 'P') {
    if (component.type === 'vcc' || component.type === 'pullup') offset = { x: 0, y: 26 };
    else if (component.type === 'gnd' || component.type === 'pulldown') offset = { x: 0, y: -26 };
    else if (component.type === 'input') offset = { x: 34, y: 0 };
    else if (component.type === 'output') offset = { x: -34, y: 0 };
  }
  const safeOffset = offset ?? { x: 0, y: 0 };
  return { x: component.x + safeOffset.x, y: component.y + safeOffset.y };
}

function wire(id: string, a: Point, b: Point): CircuitWire { return { id, a, b }; }

function testInverter(inputValue: 0 | 1): 0 | 1 | 'X' | 'Z' {
  const components: CircuitComponent[] = [
    { id: 'v', type: 'vcc', x: 600, y: 150, name: 'VDD', inputValue: 0, rotation: 0 },
    { id: 'p', type: 'pmos', x: 600, y: 270, name: 'MP1', inputValue: 0, rotation: 0 },
    { id: 'n', type: 'nmos', x: 600, y: 455, name: 'MN1', inputValue: 0, rotation: 0 },
    { id: 'g', type: 'gnd', x: 600, y: 590, name: 'VSS', inputValue: 0, rotation: 0 },
    { id: 'i', type: 'input', x: 250, y: 365, name: 'A', inputValue, rotation: 0 },
    { id: 'o', type: 'output', x: 900, y: 365, name: 'Y', inputValue: 0, rotation: 0 },
  ];
  const byId = Object.fromEntries(components.map((c) => [c.id, c]));
  const at = (id: string, pin: string): Point => point(byId[id], pin);
  const jointGate = { x: 420, y: 365 };
  const jointOutput = { x: 740, y: 365 };
  const wires = [
    wire('w1', at('v', 'P'), at('p', 'S')),
    wire('w2', at('p', 'D'), jointOutput),
    wire('w3', at('n', 'S'), jointOutput),
    wire('w4', jointOutput, at('o', 'P')),
    wire('w5', at('n', 'D'), at('g', 'P')),
    wire('w6', at('i', 'P'), jointGate),
    wire('w7', jointGate, at('p', 'G')),
    wire('w8', jointGate, at('n', 'G')),
  ];
  const result = analyseMosNetwork(components, wires, (component, pin) => point(component, pin));
  return result.outputs[0].value;
}


function testNand(aValue: 0 | 1, bValue: 0 | 1): 0 | 1 | 'X' | 'Z' {
  const components: CircuitComponent[] = [
    { id: 'v', type: 'vcc', x: 535, y: 105, name: 'VDD', inputValue: 0, rotation: 0 },
    { id: 'g', type: 'gnd', x: 535, y: 675, name: 'VSS', inputValue: 0, rotation: 0 },
    { id: 'pa', type: 'pmos', x: 420, y: 220, name: 'MP_A', inputValue: 0, rotation: 0 },
    { id: 'pb', type: 'pmos', x: 650, y: 220, name: 'MP_B', inputValue: 0, rotation: 0 },
    { id: 'na', type: 'nmos', x: 535, y: 420, name: 'MN_A', inputValue: 0, rotation: 0 },
    { id: 'nb', type: 'nmos', x: 535, y: 555, name: 'MN_B', inputValue: 0, rotation: 0 },
    { id: 'ia', type: 'input', x: 160, y: 290, name: 'A', inputValue: aValue, rotation: 0 },
    { id: 'ib', type: 'input', x: 160, y: 470, name: 'B', inputValue: bValue, rotation: 0 },
    { id: 'o', type: 'output', x: 900, y: 330, name: 'Y', inputValue: 0, rotation: 0 },
  ];
  const byId = Object.fromEntries(components.map((c) => [c.id, c]));
  const at = (id: string, pin: string): Point => point(byId[id], pin);
  const vRail = { x: 535, y: 150 };
  const outNode = { x: 760, y: 330 };
  const mid = { x: 535, y: 490 };
  const aNode = { x: 300, y: 330 };
  const bNode = { x: 330, y: 470 };
  const wires = [
    wire('w1', at('v', 'P'), vRail), wire('w2', vRail, at('pa', 'S')), wire('w3', vRail, at('pb', 'S')),
    wire('w4', at('pa', 'D'), outNode), wire('w5', at('pb', 'D'), outNode),
    wire('w6', outNode, at('na', 'S')), wire('w7', outNode, at('o', 'P')),
    wire('w8', at('na', 'D'), mid), wire('w9', mid, at('nb', 'S')), wire('w10', at('nb', 'D'), at('g', 'P')),
    wire('w11', at('ia', 'P'), aNode), wire('w12', aNode, at('pa', 'G')), wire('w13', aNode, at('na', 'G')),
    wire('w14', at('ib', 'P'), bNode), wire('w15', bNode, at('pb', 'G')), wire('w16', bNode, at('nb', 'G')),
  ];
  const result = analyseMosNetwork(components, wires, (component, pin) => point(component, pin));
  return result.outputs[0].value;
}

export function runCoreSmokeTests(): string[] {
  const results: string[] = [];
  const add = runCalculator(CALC_PROGRAMS.add, 4, 3);
  assert(add.regs[8] === 7 && add.regs[9] === 0, '4 + 3 = 7');
  results.push('4004 calculator addition: 4 + 3 = 7');

  const subtract = runCalculator(CALC_PROGRAMS.subtract, 3, 8);
  assert(subtract.regs[8] === 5 && subtract.regs[9] === 1, '3 - 8 = -5 (magnitude 5, negative flag 1)');
  results.push('4004 calculator subtraction: 3 - 8 = -5');

  const multiply = runCalculator(CALC_PROGRAMS.multiply, 9, 9);
  assert(multiply.regs[8] + 16 * multiply.regs[9] === 81, '9 × 9 = 81');
  results.push('4004 calculator multiplication: 9 × 9 = 81');

  const divide = runCalculator(CALC_PROGRAMS.divide, 9, 2);
  assert(divide.regs[8] === 4 && divide.regs[9] === 1, '9 ÷ 2 = 4 remainder 1');
  results.push('4004 calculator division: 9 ÷ 2 = 4 remainder 1');

  const divideByZero = runCalculator(CALC_PROGRAMS.divide, 9, 0);
  assert(divideByZero.regs[10] === 1, 'division by zero flag');
  results.push('4004 calculator division by zero: detected');

  assert(testInverter(0) === 1, 'PMOS inverter with A=0 should produce Y=1');
  assert(testInverter(1) === 0, 'PMOS inverter with A=1 should produce Y=0');
  assert(testNand(0, 0) === 1 && testNand(0, 1) === 1 && testNand(1, 0) === 1 && testNand(1, 1) === 0, '2-input NAND truth table');
  results.push('MOS switch-level solver: CMOS inverter and 2-input NAND truth tables pass');

  const smallProgram = assemble('LDM 5\nXCH R0\nJUN $002');
  assert(smallProgram.ok && smallProgram.records[0].bytes[0] === 0xD5, 'assembler encodes LDM 5 as D5');
  results.push('4004 assembler: machine-code encoding passes');

  const chipIds = MCS4_CHIPS.map((chip) => chip.id).join(',');
  assert(chipIds === '4001,4002,4003,4004', 'all four MCS-4 chip references are present in order');
  assert(MCS4_CHIPS.every((chip) => chip.schematicImage.startsWith('https://www.4004.com/2009/i400')), 'each chip has a primary-source schematic image URL');
  assert(MCS4_CHIPS.every((chip) => chip.schematicSvg.startsWith('./schematics/vector/intel-') && chip.schematicSvg.endsWith('.svg')), 'each chip has one bundled local SVG path');
  assert(MCS4_CHIPS.every((chip) => chip.svgWidth > 0 && chip.svgHeight > 0 && chip.svgObjects > 0), 'each bundled SVG has positive dimensions and object count metadata');
  assert(MCS4_CHIPS.map((chip) => chip.id).join(',') === '4001,4002,4003,4004', 'the four bundled SVG references are in MCS-4 order');
  results.push('MCS-4 source library: all four chips have one bundled SVG, native dimensions and source reference URLs');

  const busicomAdd = new Busicom141PF();
  ['digit-1', 'digit-8', 'add', 'digit-4', 'digit-2', 'add', 'equals'].forEach((key) => busicomAdd.press(key));
  assert(busicomAdd.snapshot().entry === '60', 'Busicom 18 + 42 + = yields 60');
  assert(busicomAdd.snapshot().paperLines.length === 3, 'Busicom adds print both entries and the equals total');
  results.push('Busicom 141-PF adding-machine sequence: 18 + 42 + = prints 60');

  const busicomSub = new Busicom141PF();
  ['digit-2', 'digit-0', 'digit-0', 'digit-7', 'add', 'digit-1', 'digit-9', 'digit-7', 'digit-1', 'subtract', 'equals'].forEach((key) => busicomSub.press(key));
  assert(busicomSub.snapshot().entry === '36', 'Busicom 2007 + 1971 − = yields 36');
  const busicomMul = new Busicom141PF();
  ['digit-1', 'digit-2', 'digit-5', 'multiply', 'digit-5', 'equals'].forEach((key) => busicomMul.press(key));
  assert(busicomMul.snapshot().entry === '625', 'Busicom 125 × 5 = yields 625');
  const busicomDiv = new Busicom141PF();
  ['digit-6', 'digit-2', 'digit-5', 'divide', 'digit-5', 'equals'].forEach((key) => busicomDiv.press(key));
  assert(busicomDiv.snapshot().entry === '125', 'Busicom 625 ÷ 5 = yields 125');
  const chainMultiply = new Busicom141PF();
  ['digit-2', 'digit-4', 'multiply', 'digit-3', 'equals'].forEach((key) => chainMultiply.press(key));
  assert(chainMultiply.snapshot().entry === '72' && chainMultiply.snapshot().constant === '24', 'multiply saves the original factor in CR');
  assert(chainMultiply.snapshot().firmwareState.rrS2 === 0 && chainMultiply.snapshot().firmwareState.drS2 === 0xb && chainMultiply.snapshot().firmwareState.wrS2 === 0 && chainMultiply.snapshot().firmwareState.wrS3 === 8, 'firmware state enters constant-multiply mode and exposes switch status after equals');
  ['digit-2', 'equals'].forEach((key) => chainMultiply.press(key));
  assert(chainMultiply.snapshot().entry === '48', 'a new number followed by equals reuses the constant multiplier in CR');
  const chainDivide = new Busicom141PF();
  ['digit-2', 'digit-4', 'divide', 'digit-3', 'equals'].forEach((key) => chainDivide.press(key));
  assert(chainDivide.snapshot().entry === '8' && chainDivide.snapshot().constant === '3', 'divide saves the divisor in CR');
  ['digit-6', 'equals'].forEach((key) => chainDivide.press(key));
  assert(chainDivide.snapshot().entry === '2', 'a new number followed by equals reuses the constant divisor in CR');
  results.push('Busicom 141-PF four-function and chained multiply/divide sequences');

  const memory = new Busicom141PF();
  ['digit-1', 'digit-0', 'memory-plus', 'clear-entry', 'rm'].forEach((key) => memory.press(key));
  assert(memory.snapshot().memory === '10' && memory.snapshot().entry === '10', 'Busicom M+ and RM store and recall memory');
  memory.press('clear');
  assert(memory.snapshot().memory === '10', 'Busicom C preserves MR; CM is a separate memory clear');
  memory.press('cm');
  assert(memory.snapshot().memory === '0', 'Busicom CM clears MR');
  const resetSequence = new Busicom141PF();
  ['digit-2', 'digit-4', 'multiply', 'digit-3', 'equals', 'cm', 'clear', 'exchange'].forEach((key) => resetSequence.press(key));
  assert(resetSequence.snapshot().memory === '0' && resetSequence.snapshot().constant === '0' && resetSequence.snapshot().entry === '0', 'documented CM → C → EX sequence clears MR and the retained RR/CR values');
  results.push('Busicom memory behavior: M+, RM, C preserve, CM clears; CM → C → EX reset sequence');

  const matrix = new Busicom141PF();
  matrix.press('digit-1');
  const digit1Scan = matrix.snapshot().scanEvents[0];
  assert(digit1Scan.scanCode === 0x9b && digit1Scan.column === 6 && digit1Scan.row === 2 && digit1Scan.rom1Input === 4, 'Busicom digit 1 matrix location and scan code');
  matrix.setDecimalPlaces(6);
  const dpScan = matrix.snapshot().scanEvents[0];
  assert(dpScan.source === 'decimal-switch' && dpScan.column === 8 && dpScan.rom1Input === 6, 'decimal switch is scanned on matrix bit 8');
  matrix.setRounding('round');
  const roundingScan = matrix.snapshot().scanEvents[0];
  assert(roundingScan.source === 'rounding-switch' && roundingScan.column === 9 && roundingScan.rom1Input === 1, 'rounding switch is scanned on matrix bit 9');
  matrix.setRounding('floating');
  assert(matrix.snapshot().scanEvents[0].rom1Input === 0 && busicomRoundingSwitchCode('floating') === 0, 'WR.S2=0 is floating mode');
  matrix.setRounding('truncate');
  assert(matrix.snapshot().scanEvents[0].rom1Input === 8 && busicomRoundingSwitchCode('truncate') === 8, 'WR.S2=8 is truncating mode');
  results.push('Busicom keyboard matrix: 8 key columns plus diode-coded D.P. and rounding switch columns');

  const rounding = new Busicom141PF();
  rounding.setDecimalPlaces(2);
  rounding.setRounding('round');
  ['digit-1', 'divide', 'digit-8', 'equals'].forEach((key) => rounding.press(key));
  assert(rounding.snapshot().entry === '0.13', 'WR.S2=1 rounds 1 ÷ 8 to 0.13 at two decimal places');
  const truncation = new Busicom141PF();
  truncation.setDecimalPlaces(2);
  truncation.setRounding('truncate');
  ['digit-1', 'divide', 'digit-8', 'equals'].forEach((key) => truncation.press(key));
  assert(truncation.snapshot().entry === '0.12', 'WR.S2=8 truncates 1 ÷ 8 to 0.12 at two decimal places');
  const floating = new Busicom141PF();
  floating.setDecimalPlaces(8);
  floating.setRounding('floating');
  ['digit-1', 'divide', 'digit-8', 'equals'].forEach((key) => floating.press(key));
  assert(floating.snapshot().entry === '0.125', 'WR.S2=0 floating mode keeps 1 ÷ 8 as 0.125');
  results.push('Busicom decimal / rounding switch codes: 0=floating, 1=rounding, 8=truncating');

  const printer = new Busicom141PF();
  ['digit-1', 'digit-8', 'add'].forEach((key) => printer.press(key));
  const beforeDrum = printer.snapshot();
  assert(beforeDrum.printerSectors.length === 13 && beforeDrum.printerSectors.every((sector) => sector.testPin === 1), 'Busicom printer prepares thirteen sector pulses');
  const sectorZero = printer.stepPrinterSector();
  assert(sectorZero.hardware.activeDrumSector === 0 && sectorZero.hardware.testPin === 1 && (sectorZero.hardware.rom2Input & 1) === 1, 'printer sector zero presents TEST and ROM2 index');
  assert(sectorZero.hardware.printerSerialClockCount === 20 && sectorZero.hardware.printerSerialBits === '00000000000000000000' && (sectorZero.hardware.rom0Output & 4) === 0, 'each sector loads twenty MSB-first 4003 bits, then leaves ROM0 clock idle');
  for (let i = 1; i < 13; i += 1) printer.stepPrinterSector();
  const completedPrint = printer.snapshot();
  assert(completedPrint.hardware.printerCycleComplete && completedPrint.hardware.printerCycleElapsedMs === 364 && (completedPrint.hardware.ram0Output & 8) !== 0, '13 sectors take 364ms and assert paper advance');
  assert(completedPrint.printerSectors[1].hammerMask !== 0n, 'digit 1 energizes the correct number-column hammer at sector 1');
  const subtractPrinter = new Busicom141PF();
  ['digit-2', 'subtract'].forEach((key) => subtractPrinter.press(key));
  assert(subtractPrinter.snapshot().printerSectors[2].hammerMask !== 0n, 'minus operator uses sector 2');
  assert(BUSICOM_PRINTER_TIMING.sectorMs === 28 && BUSICOM_PRINTER_DRUM.length === 13, 'source printer timing and drum map');
  assert(BUSICOM_PRINTER_CHARACTER_MATRIX.length === 13 && BUSICOM_PRINTER_CHARACTER_MATRIX.every((row) => row.length === 18 && row[15] === ''), 'printer character matrix has 13 rows × 18 columns with column 16 blank');
  assert(BUSICOM_PRINTER_HAMMER_BITS.length === 20 && BUSICOM_PRINTER_HAMMER_BITS[0].column === 17 && BUSICOM_PRINTER_HAMMER_BITS[1].column === 18 && BUSICOM_PRINTER_HAMMER_BITS[2].column === null && BUSICOM_PRINTER_HAMMER_BITS[17].column === 15 && BUSICOM_PRINTER_HAMMER_BITS[18].column === null, '20-bit 4003 hammer map preserves special, numeric and unused positions');
  assert(BUSICOM_SQRT2_PRINTER_SEQUENCE.length === 13 && BUSICOM_SQRT2_PRINTER_SEQUENCE.every((row) => row.binaryMsbFirst.length === 20 && BigInt(`0b${row.binaryMsbFirst}`) === BigInt(`0x${row.hex}`)), 'source SQRT(2) print schedule contains all 13 exact 20-bit words');
  assert(busicomDrumSectorForCharacter('−') === 12, 'negative sign uses sector 12 in the number columns');
  printer.setPaperAdvanceButton(true);
  assert((printer.snapshot().hardware.rom2Input & 8) !== 0, 'paper advance button maps to ROM2 input bit 3');
  printer.setPaperAdvanceButton(false);
  assert((printer.snapshot().hardware.rom2Input & 8) === 0, 'paper advance button releases ROM2 input bit 3');
  results.push('Busicom printer: 13-sector drum, 28ms timing, 20-bit hammer mapping, TEST/ROM2/RAM0 signals');

  assert(BUSICOM_ROM_MAP.find((region) => region.start === 0x06a)?.end === 0x076, 'ROM map has exact printer drum synchronization range');
  assert(BUSICOM_ROM_MAP.find((region) => region.start === 0x419)?.end === 0x427 && BUSICOM_ROM_MAP.find((region) => region.start === 0x4ab)?.end === 0x4ff, 'optional fifth ROM retains documented unused NOP ranges');
  assert(BUSICOM_STATE_CODES.some((entry) => entry.register === 'DR.S2' && entry.code === 0xb) && BUSICOM_STATE_CODES.some((entry) => entry.register === 'RR.S2' && entry.code === 8), 'Busicom firmware state-code reference includes constant multiply and add/sub states');
  assert(BUSICOM_MULTIPLY_TRACE.length === 5 && BUSICOM_MULTIPLY_TRACE.at(-1)?.registerEffect.includes('72'), 'documented source listing trace 24 × 3 = 72 is present');
  results.push('Busicom firmware reference: exact ROM ranges, state codes, RAM status roles and worked pseudo-code trace');

  const sqrt = new Busicom141PF();
  sqrt.setSqrtRomInstalled(true);
  ['digit-8', 'digit-1', 'sqrt'].forEach((key) => sqrt.press(key));
  assert(sqrt.snapshot().entry === '9' && sqrt.snapshot().sqrtRomInstalled, 'optional ROM page enables the 81 square-root sequence');
  const sqrtTwo = new Busicom141PF();
  sqrtTwo.setSqrtRomInstalled(true);
  ['digit-2', 'sqrt'].forEach((key) => sqrtTwo.press(key));
  assert(sqrtTwo.snapshot().entry === '1.414213562373', 'optional square-root model reproduces the 13-place source example for √2');
  assert(sqrtTwo.snapshot().paperLines[0]?.text === '1.4142135623730' && sqrtTwo.snapshot().printerSectors.map((row) => row.hammerMask.toString(16).toUpperCase().padStart(5, '0')).join(',') === BUSICOM_SQRT2_PRINTER_SEQUENCE.map((row) => row.hex).join(','), '√2 paper output and all 13 generated printer masks match the source listing exactly');
  results.push('Busicom optional fifth 4001 ROM: optional SQRT plus 13-place √2 example');

  const freshEquals = new Busicom141PF();
  freshEquals.press('equals');
  assert(freshEquals.snapshot().overflow, 'Busicom documented fresh-equals divide-by-zero quirk enters overflow');
  freshEquals.press('clear');
  assert(!freshEquals.snapshot().overflow, 'Busicom C clears overflow');
  results.push('Busicom firmware edge case: fresh equals overflow and C recovery');

  const referenceNames = new Set(INSTRUCTION_REFERENCE.map((entry) => entry.mnemonic));
  assert(INSTRUCTION_REFERENCE.length === 46 && referenceNames.size === 46, 'manual reference covers all 46 unique defined mnemonics');
  results.push('Instruction reference: all 46 unique MCS-4 mnemonics are documented');

  const encoded = assemble('LDM $A\nADD R3\nFIM P2, $A7\nJUN $123\nJCN TN, TARGET\nTARGET: NOP');
  assert(encoded.ok, `instruction encodings assemble: ${encoded.errors.join('; ')}`);
  const encodedBytes = encoded.records.flatMap((record) => record.bytes);
  assert(encodedBytes.slice(0, 6).join(',') === [0xDA, 0x83, 0x24, 0xA7, 0x41, 0x23].join(','), 'LDM, ADD, FIM and JUN encode to their documented byte patterns');
  assert(encodedBytes[6] === 0x19, 'JCN TN uses mask $9 and encodes first byte $19');
  results.push('Assembler encoding: nibble, register, pair, address and conditional-branch formats');

  const branchSource = '        JCN COND, TAKEN\n        LDM 1\n        JUN DONE\nTAKEN:  LDM 2\nDONE:   JUN DONE';
  const conditionCases: Array<{ name: string; test: number; carry: number; acc: number; taken: boolean }> = [
    { name: 'TZ', test: 0, carry: 0, acc: 1, taken: true },
    { name: 'TZ high', test: 1, carry: 0, acc: 1, taken: false },
    { name: 'TN', test: 1, carry: 0, acc: 1, taken: true },
    { name: 'TN low', test: 0, carry: 0, acc: 1, taken: false },
    { name: 'C1', test: 1, carry: 1, acc: 1, taken: true },
    { name: 'C0', test: 1, carry: 0, acc: 1, taken: true },
    { name: 'AZ', test: 1, carry: 0, acc: 0, taken: true },
    { name: 'AN', test: 1, carry: 0, acc: 1, taken: true },
  ];
  for (const testCase of conditionCases) {
    const source = branchSource.replace('COND', testCase.name.split(' ')[0]);
    const branch = assemble(source);
    assert(branch.ok, `JCN ${testCase.name} assembles: ${branch.errors.join('; ')}`);
    const cpu = new I4004(); cpu.loadProgram(branch);
    cpu.test = testCase.test; cpu.carry = testCase.carry; cpu.acc = testCase.acc;
    cpu.step();
    assert(cpu.pc === (testCase.taken ? 5 : 2), `JCN ${testCase.name} branch decision matches selected condition`);
  }
  results.push('JCN condition logic: TZ, TN, C1, C0, AZ and AN execution paths');

  const subCpu = new I4004();
  const subBytes = assemble('SUB R1\nDONE: JUN DONE');
  assert(subBytes.ok, 'SUB test program assembles');
  subCpu.loadProgram(subBytes); subCpu.regs[1] = 2; subCpu.acc = 6; subCpu.carry = 0; subCpu.step();
  assert(subCpu.acc === 4 && subCpu.carry === 1, '6 − 2 with CY=0 gives 4 and no-borrow output CY=1');
  subCpu.pc = 0; subCpu.acc = 3; subCpu.carry = 0; subCpu.regs[1] = 8; subCpu.step();
  assert(subCpu.acc === 11 && subCpu.carry === 0, '3 − 8 yields nibble B and borrow output CY=0');
  subCpu.pc = 0; subCpu.acc = 6; subCpu.carry = 1; subCpu.regs[1] = 2; subCpu.step();
  assert(subCpu.acc === 3 && subCpu.carry === 1, 'incoming borrow CY=1 makes 6 − 2 − 1 = 3');
  const multiSub = assemble(`LDM 2\nXCH R0\nLDM 3\nXCH R1\nLDM 0\nXCH R2\nLDM 8\nXCH R3\nLDM 3\nCLC\nSUB R3\nXCH R8\nCMC\nLD R0\nSUB R2\nXCH R9\nDONE: JUN DONE`);
  assert(multiSub.ok, 'multi-nibble subtraction example assembles');
  const multiSubCpu = new I4004(); multiSubCpu.loadProgram(multiSub);
  for (let i = 0; i < 60; i += 1) multiSubCpu.step();
  assert(multiSubCpu.regs[9] === 1 && multiSubCpu.regs[8] === 11, 'two-nibble $23 − $08 = $1B using CMC between digit stages');
  results.push('SUB borrow convention: independent, borrowed and two-nibble chained subtraction');

  const branchCpu = runCalculator(EXAMPLES.branch, 0, 0, 20);
  assert(branchCpu.acc === 2, 'AZ branch example reaches TAKEN path');
  const testLow = runCalculator(EXAMPLES.test, 0, 0, 20);
  assert(testLow.acc === 2, 'TEST low with TZ takes the branch');
  const testHigh = new I4004();
  const testHighProgram = assemble(EXAMPLES.test); assert(testHighProgram.ok, 'TEST example assembles');
  testHigh.loadProgram(testHighProgram); testHigh.test = 1;
  for (let i = 0; i < 20; i += 1) testHigh.step();
  assert(testHigh.acc === 1, 'TEST high with TZ falls through');
  const iszCpu = runCalculator(EXAMPLES.isz, 0, 0, 20);
  assert(iszCpu.regs[14] === 0, 'ISZ example wraps R14 to zero and exits loop');
  const finCpu = runCalculator(EXAMPLES.fin, 0, 0, 10);
  assert(finCpu.regs[2] === 0xA && finCpu.regs[3] === 0xB, 'FIN example fetches ROM byte $AB into P1');
  const bcdCpu = runCalculator(EXAMPLES.bcd, 0, 0, 20);
  assert(bcdCpu.regs[9] === 1 && bcdCpu.regs[8] === 5, 'BCD 8 + 7 corrects to high 1, low 5');
  const subroutineCpu = runCalculator(EXAMPLES.subroutine, 15, 1, 20);
  assert(subroutineCpu.regs[8] === 0 && subroutineCpu.regs[9] === 1 && subroutineCpu.pc === 2, 'JMS calls addition routine, BBL returns, and result is $10');
  const moveCpu = runCalculator(EXAMPLES.move, 0, 0, 10);
  assert(moveCpu.regs[4] === 0xA && moveCpu.acc === 0xA, 'move example demonstrates XCH and LD semantics');
  results.push('Tutorial programs: branch, TEST pin, ISZ, FIN, BCD, subroutine and register transfer');

  const sourceCollections = [
    ...Object.entries(EXAMPLES).map(([name, source]) => [`tutorial:${name}`, source] as const),
    ...Object.entries(CALC_PROGRAMS).map(([name, source]) => [`calculator:${name}`, source] as const),
  ];
  for (const [name, source] of sourceCollections) {
    const assembled = assemble(source);
    assert(assembled.ok, `${name} source assembles: ${assembled.errors.join('; ')}`);
  }
  results.push(`All ${sourceCollections.length} built-in tutorial and calculator programs assemble`);

  return results;
}
