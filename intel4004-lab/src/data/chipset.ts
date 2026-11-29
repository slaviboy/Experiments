/** Primary-source metadata and bundled vector schematics for the Intel MCS-4 family. */
export type Mcs4ChipId = '4001' | '4002' | '4003' | '4004';

export interface Mcs4ChipReference {
  id: Mcs4ChipId;
  name: string;
  shortName: string;
  role: string;
  capacity: string;
  /** Published source GIF URL retained for provenance and comparison. */
  schematicImage: string;
  /** Bundled, source-derived SVG file shipped with this project. */
  schematicSvg: string;
  /** Intrinsic pixel dimensions of the analyzer BMP used to create the SVG. */
  svgWidth: number;
  svgHeight: number;
  /** Number of editable SVG geometry objects reported for the delivered file. */
  svgObjects: number;
  sourcePage: string;
  manualPage: string;
  provenance: string;
  accuracyNote: string;
  facts: readonly string[];
}

const RESEARCH_ROOT = 'https://www.4004.com/research/mcs4/';
const MANUAL_ROOT = 'https://4004.com/mcs4-manual/';

export const MCS4_CHIPS: readonly Mcs4ChipReference[] = [
  {
    id: '4001',
    name: 'Intel 4001 ROM',
    shortName: '4001 · ROM',
    role: 'Mask-programmable program/data ROM with a four-bit I/O port.',
    capacity: '256 × 8-bit words · 2,048 ROM bits · 4-bit I/O',
    schematicImage: 'https://www.4004.com/2009/i4001-schematic.gif',
    schematicSvg: './schematics/vector/intel-4001-schematic.svg',
    svgWidth: 2864,
    svgHeight: 1360,
    svgObjects: 43516,
    sourcePage: RESEARCH_ROOT,
    manualPage: `${MANUAL_ROOT}4001-rom/`,
    provenance: 'This bundled SVG was produced from the supplied 1-bit MCS-4 analyzer BMP schematic. It retains the source pixel geometry as editable SVG line and rectangle primitives.',
    accuracyNote: 'The 4001 schematic is a reconstructed engineering reference traced from chip photomicrographs. The delivered SVG is a source-pixel-faithful vectorization of that published analyzer bitmap; it is not an original Intel CAD file or a semantic electrical netlist.',
    facts: [
      'Stores 256 words of 8 bits (2,048 bits total).',
      'Includes four I/O pins and associated input/output control logic.',
      'The ROM program is fixed by a customer-specific metal mask option.',
      'Chip-select and I/O pin options are set by metal-mask choices.'
    ]
  },
  {
    id: '4002',
    name: 'Intel 4002 RAM',
    shortName: '4002 · RAM',
    role: 'Dynamic RAM and four-line peripheral output interface.',
    capacity: '320 data bits · 4 registers × 20 nibbles · 4 output lines',
    schematicImage: 'https://www.4004.com/2009/i4002-schematic.gif',
    schematicSvg: './schematics/vector/intel-4002-schematic.svg',
    svgWidth: 3250,
    svgHeight: 2760,
    svgObjects: 28968,
    sourcePage: RESEARCH_ROOT,
    manualPage: `${MANUAL_ROOT}4002-ram/`,
    provenance: 'This bundled SVG was produced from the supplied 1-bit MCS-4 analyzer BMP schematic, reconstructed from 4002 mask proofs. It retains the source pixel geometry as editable SVG line and rectangle primitives.',
    accuracyNote: 'The published drawing is the research project’s reconstructed 4002 schematic based on mask proofs, not a newly discovered original Intel CAD source. Pixel geometry is preserved from the supplied analyzer BMP; component identities and electrical connectivity are not semantically inferred by this SVG.',
    facts: [
      '320 bits are arranged as four registers of twenty 4-bit characters.',
      'Each register contains 16 main-memory characters and four status characters.',
      'The chip provides four output lines with associated output-control logic.',
      'The RAM array is dynamic and uses an internal refresh counter.'
    ]
  },
  {
    id: '4003',
    name: 'Intel 4003 Shift Register',
    shortName: '4003 · I/O',
    role: 'Ten-bit serial-in, parallel-out, serial-out I/O expander.',
    capacity: '10-bit static shift register · 10 parallel outputs · serial cascade',
    schematicImage: 'https://www.4004.com/2009/i4003-schematic.gif',
    schematicSvg: './schematics/vector/intel-4003-schematic.svg',
    svgWidth: 1064,
    svgHeight: 740,
    svgObjects: 3771,
    sourcePage: RESEARCH_ROOT,
    manualPage: `${MANUAL_ROOT}4003-shift-register/`,
    provenance: 'This bundled SVG was produced from the supplied 1-bit MCS-4 analyzer BMP schematic, itself generated from 4003 mask artwork received by the research project. The source pixel geometry is retained as editable SVG primitives.',
    accuracyNote: 'This is a vectorization of the research project’s reconstructed schematic derived from 4003 mask artwork. Its geometric objects preserve bitmap pixels, but they are not a verified transistor-level netlist or native Intel CAD symbols.',
    facts: [
      'Ten data bits are shifted serially using the CP input.',
      'Ten parallel outputs are enabled when E is LOW; when disabled they are at VGG.',
      'Serial output is independent of the parallel-output enable.',
      'The static, single-phase shift register can be cascaded in multiples of ten bits.'
    ]
  },
  {
    id: '4004',
    name: 'Intel 4004 CPU',
    shortName: '4004 · CPU',
    role: 'Four-bit central processor with instruction control, arithmetic and address sequencing.',
    capacity: '4-bit datapath · 12-bit program counter · 16 × 4-bit index registers',
    schematicImage: 'https://www.4004.com/2009/i4004-schematic.gif',
    schematicSvg: './schematics/vector/intel-4004-schematic.svg',
    svgWidth: 3250,
    svgHeight: 4020,
    svgObjects: 39452,
    sourcePage: RESEARCH_ROOT,
    manualPage: `${MANUAL_ROOT}4004-cpu/`,
    provenance: 'This bundled SVG was produced from the supplied 1-bit MCS-4 analyzer BMP schematic. The source drawing is a research-project redraw checked against earlier mask artwork.',
    accuracyNote: 'The source documents a revision mismatch and bootstrap-load abstraction. Its comparison lists 1,807 layout transistors versus 1,741 schematic transistors, 66 layout capacitors not drawn as separate schematic components, 427 resistors and eight ESD structures. The logic was reported equivalent apart from bootstrap-load representation. The bundled SVG preserves the analyzer bitmap geometry; it does not assert a transistor-by-transistor CAD extraction.',
    facts: [
      'Four 12-bit address registers: one program counter and a three-level return stack.',
      'Sixteen 4-bit index registers (64 bits total), usable as eight register pairs.',
      'A 4-bit ripple-carry adder, accumulator and carry flip-flop form the arithmetic path.',
      'Instruction register is eight bits, split into OPR and OPA nibbles.',
      'The original MCS-4 uses negative logic conventions: logic 1 is the low/negative voltage level.'
    ]
  }
] as const;

export const MCS4_RESEARCH_URL = RESEARCH_ROOT;
export const MCS4_4004_MASK_ARTWORK_URL = 'https://4004.com/4004-50th-1st-cut-svg.html';
export const MCS4_LICENSE_URL = 'https://creativecommons.org/licenses/by-nc-sa/3.0/';
