import type {
  CircuitAnalysis,
  CircuitComponent,
  CircuitWire,
  NetConflict,
  Point,
  SignalValue,
} from './types.ts';

/** Disjoint-set structure for electrically connected circuit nodes. */
export class UnionFind {
  readonly p = new Map<string, string>();

  find(key: string): string {
    if (!this.p.has(key)) this.p.set(key, key);
    const parent = this.p.get(key)!;
    if (parent !== key) this.p.set(key, this.find(parent));
    return this.p.get(key)!;
  }

  union(a: string, b: string): void {
    const rootA = this.find(a);
    const rootB = this.find(b);
    if (rootA !== rootB) this.p.set(rootB, rootA);
  }
}

export type TerminalResolver = (component: CircuitComponent, pin: string) => Point;

/**
 * Resolve a MOS network at switch level. PMOS conducts for a LOW gate and
 * NMOS conducts for a HIGH gate. Strong-driver conflicts resolve to X and
 * undriven nets resolve to Z. This is not an analog/SPICE model.
 */
export function analyseMosNetwork(
  components: CircuitComponent[],
  wires: CircuitWire[],
  terminal: TerminalResolver,
): CircuitAnalysis {
  let active = new Set<string>();
  let finalUF = new UnionFind();
  let finalValues = new Map<string, SignalValue>();
  let conflicts: NetConflict[] = [];

  const transistors = components.filter((component) =>
    component.type === 'pmos' || component.type === 'nmos',
  );
  const allNodes: Array<{ key: string }> = [];

  for (const component of components) {
    for (const pin of Object.keys(terminalPins(component))) {
      allNodes.push({ key: nodeKey(terminal(component, pin)) });
    }
  }
  for (const wire of wires) {
    allNodes.push({ key: nodeKey(wire.a) }, { key: nodeKey(wire.b) });
  }

  for (let pass = 0; pass < 14; pass += 1) {
    const uf = new UnionFind();
    allNodes.forEach(({ key }) => uf.find(key));
    for (const wire of wires) uf.union(nodeKey(wire.a), nodeKey(wire.b));
    for (const transistor of transistors) {
      if (active.has(transistor.id)) {
        uf.union(nodeKey(terminal(transistor, 'S')), nodeKey(terminal(transistor, 'D')));
      }
    }

    const drivers = new Map<string, { strong: number[]; weak: number[]; labels: string[] }>();
    const drive = (point: Point, value: 0 | 1, kind: 'strong' | 'weak', label: string): void => {
      const root = uf.find(nodeKey(point));
      if (!drivers.has(root)) drivers.set(root, { strong: [], weak: [], labels: [] });
      const bucket = drivers.get(root)!;
      (kind === 'strong' ? bucket.strong : bucket.weak).push(value);
      bucket.labels.push(label);
    };

    for (const component of components) {
      const pin = terminal(component, 'P');
      if (component.type === 'vcc') drive(pin, 1, 'strong', component.name);
      else if (component.type === 'gnd') drive(pin, 0, 'strong', component.name);
      else if (component.type === 'input') drive(pin, component.inputValue ? 1 : 0, 'strong', component.name);
      else if (component.type === 'pullup') drive(pin, 1, 'weak', component.name);
      else if (component.type === 'pulldown') drive(pin, 0, 'weak', component.name);
    }

    const values = new Map<string, SignalValue>();
    conflicts = [];
    for (const [root, driver] of drivers) {
      const hasStrongHigh = driver.strong.includes(1);
      const hasStrongLow = driver.strong.includes(0);
      if (hasStrongHigh && hasStrongLow) {
        values.set(root, 'X');
        conflicts.push({ root, labels: driver.labels });
      } else if (hasStrongHigh) values.set(root, 1);
      else if (hasStrongLow) values.set(root, 0);
      else {
        const hasWeakHigh = driver.weak.includes(1);
        const hasWeakLow = driver.weak.includes(0);
        values.set(root, hasWeakHigh && hasWeakLow ? 'X' : hasWeakHigh ? 1 : hasWeakLow ? 0 : 'Z');
        if (hasWeakHigh && hasWeakLow) conflicts.push({ root, labels: driver.labels });
      }
    }

    const nextActive = new Set<string>();
    for (const transistor of transistors) {
      const gate = values.get(uf.find(nodeKey(terminal(transistor, 'G'))));
      if ((transistor.type === 'pmos' && gate === 0) || (transistor.type === 'nmos' && gate === 1)) {
        nextActive.add(transistor.id);
      }
    }

    finalUF = uf;
    finalValues = values;
    const stable = nextActive.size === active.size && [...nextActive].every((id) => active.has(id));
    if (stable) break;
    active = nextActive;
  }

  const nodeStates = new Map<string, SignalValue>();
  for (const { key } of allNodes) {
    const root = finalUF.find(key);
    nodeStates.set(key, finalValues.get(root) ?? 'Z');
  }
  const outputs = components
    .filter((component) => component.type === 'output')
    .map((component) => ({
      component,
      value: nodeStates.get(nodeKey(terminal(component, 'P'))) ?? 'Z',
    }));

  return { active, nodeStates, outputs, conflicts, uf: finalUF };
}

function nodeKey(point: Point): string {
  return `${Math.round(point.x)},${Math.round(point.y)}`;
}

function terminalPins(component: CircuitComponent): Record<string, true> {
  switch (component.type) {
    case 'pmos':
    case 'nmos': return { G: true, S: true, D: true };
    case 'vcc':
    case 'pullup':
    case 'gnd':
    case 'pulldown':
    case 'input':
    case 'output': return { P: true };
  }
}
