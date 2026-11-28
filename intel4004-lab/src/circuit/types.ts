/** Circuit editor domain types shared by editor, solver and file formats. */
export type ComponentType = 'pmos' | 'nmos' | 'vcc' | 'gnd' | 'input' | 'output' | 'pullup' | 'pulldown';
export type SignalValue = 0 | 1 | 'X' | 'Z';

export interface Point { x: number; y: number }

export interface CircuitComponent {
  id: string;
  type: ComponentType;
  x: number;
  y: number;
  name: string;
  inputValue: 0 | 1;
  rotation: number;
  group?: string | null;
}

export interface CircuitWire { id: string; a: Point; b: Point }

export interface ReferenceLayerData {
  dataUrl: string;
  x: number;
  y: number;
  scale: number;
  opacity: number;
  visible: boolean;
}

export interface CircuitProject {
  format: 'ctt-browser-project';
  version: number;
  components: CircuitComponent[];
  wires: CircuitWire[];
  layer: ReferenceLayerData | null;
}

export interface CircuitTerminal extends Point {
  id: string;
  pin: string;
}

export interface ReferenceLayer extends ReferenceLayerData {
  image: HTMLImageElement;
}

export interface NetConflict {
  root: string;
  labels: string[];
}

export interface CircuitAnalysis {
  active: Set<string>;
  nodeStates: Map<string, SignalValue>;
  outputs: Array<{ component: CircuitComponent; value: SignalValue }>;
  conflicts: NetConflict[];
  uf: { find(key: string): string; union(a: string, b: string): void; p: Map<string, string> };
}

export interface TracerState {
  components: CircuitComponent[];
  wires: CircuitWire[];
  selected: string | null;
  selectedWire: string | null;
  selectedIds: string[];
  layer: ReferenceLayer | null;
  tool: string;
  placeType: ComponentType | null;
  pendingWire: (Point & { previewX: number; previewY: number }) | null;
  simulation: boolean;
  camera: { x: number; y: number; zoom: number };
  spaceDown: boolean;
  panning: any;
  drag: any;
  undo: string[];
  redo: string[];
  lastAnalysis: CircuitAnalysis | null;
  truthRows: any[];
  nextId: number;
}
