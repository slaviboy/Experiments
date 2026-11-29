import { assemble } from '../src/core/assembler.ts';
import { I4004 } from '../src/core/processor.ts';
import { CALC_PROGRAMS } from '../src/data/examples.ts';
import { MCS4_CHIPS } from '../src/data/chipset.ts';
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

  return results;
}
