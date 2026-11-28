# Intel 4004 Lab — TypeScript Edition

A modular, browser-based learning environment for the Intel 4004 / MCS-4. This edition keeps the existing tutorial, emulator studio, calculator, hardware explorer and CTT-inspired MOS circuit tracer, while moving the application into a TypeScript source tree with typed processor, assembler, circuit and project models.

## Requirements

- Node.js **22.12 or newer** (recommended; compatible with the selected Vite 8 toolchain)
- npm 10 or newer

Toolchain versions are pinned in `package.json` (Vite 8.4.0 and TypeScript 7.0.2) for reproducible installs.

## Run locally

```bash
npm install
npm run dev
```

Open the local address printed by Vite (normally `http://127.0.0.1:5173`). The app is now a module-based project, so opening `index.html` directly with `file://` is no longer the supported development workflow.

## Typecheck, test and build

```bash
npm run typecheck   # TypeScript diagnostics, no output
npm test            # CPU, assembler and MOS logic smoke tests
npm run build       # typecheck + optimized production build
npm run preview     # serve the production dist/ build locally
```

The production site is written to `dist/` and can be deployed as a static website. `base: './'` is configured so the build can be hosted below a path prefix. No backend or runtime service is required.

## Project architecture

```text
intel4004-lab/
├── index.html                 # page shell and tutorial content
├── styles.css                 # main responsive visual system
├── ctt.css                    # circuit tracer presentation
├── vite.config.ts             # Vite build / relative deployment paths
├── tsconfig.json              # TypeScript compiler configuration
├── package.json               # scripts and pinned toolchain
├── src/
│   ├── main.ts                # application bootstrap
│   ├── core/
│   │   ├── assembler.ts       # two-pass assembler and opcode metadata
│   │   ├── processor.ts       # Intel 4004 instruction-level CPU model
│   │   ├── types.ts           # assembly, CPU snapshot and trace contracts
│   │   └── utils.ts           # shared numeric helpers
│   ├── data/
│   │   └── examples.ts        # tutorial, studio and calculator programs
│   ├── ui/
│   │   └── app.ts             # learning, studio, calculator and hardware UI
│   └── circuit/
│       ├── tracer.ts          # canvas editor, controls, history and exports
│       ├── solver.ts          # standalone MOS switch-level network solver
│       └── types.ts           # components, wires, projects and signal states
├── tests/
│   └── core.smoke.ts          # arithmetic, assembler and logic checks
└── scripts/
    └── test-runner.ts         # Node TypeScript smoke-test entry point
```

### Extension points

- Add or change teaching programs in `src/data/examples.ts`.
- Add CPU instruction encoders in `src/core/assembler.ts` and execution behaviour in `src/core/processor.ts`.
- Use the shared `AssemblyResult`, `CpuInstruction` and `CpuSnapshot` contracts when extending UI or debugging views.
- Extend MOS switch-network logic in `src/circuit/solver.ts`; the solver is independent of canvas rendering.
- Extend circuit persistence and editing features in `src/circuit/tracer.ts`, using the shared types in `src/circuit/types.ts`.

## Included functionality

- **Learn:** processor architecture, MCS-4 chip family, 4-bit datapath, instruction timing, assembler flow and instruction reference.
- **Emulator studio:** 4 KB program ROM, assembler, CPU state, 16 index registers, accumulator, carry, TEST input, 3-level stack, simplified 4002 RAM / port model, instruction trace, clock phases, stepping, run, reset and RAM viewer.
- **Calculator:** addition, signed single-digit subtraction, repeated-add multiplication and repeated-subtract integer division. Input digits are 0–9; the result is produced by the emulated 4004 instruction stream.
- **Silicon & hardware:** 16-pin package, PMOS teaching switch, datapath overview and 2,300 symbolic transistor-count markers.
- **Circuit tracer:** PMOS/NMOS, VCC/GND, pull-up/pull-down, input/output, wiring, zoom/pan, move/rotate/delete, multi-select, grouping, reference image layer, undo/redo, live signal display, switch-level simulation, truth tables, JSON project import/export and Verilog export. Editable inverter and 2-input NAND examples are included.

## Accuracy and scope

The 4004 is a silicon-gate, P-channel MOS integrated circuit with approximately 2,300 transistors—not a relay-based machine. The die view uses 2,300 symbolic markers to communicate the published transistor count; marker positions and IDs are not transistor coordinates or a recovered electrical netlist.

The CPU is an **instruction-level educational emulator**, not an analog or transistor-level reconstruction and not a complete cycle-accurate pin simulator. It models major programmer-visible CPU state and the supported instruction repertoire, with the historical 8- or 16-clock instruction timing display. The 4002 RAM and peripheral command interface is a simplified teaching model; external 4008/4009 program-memory hardware and full chip-selection timing are not electrically reproduced.

The Circuit Tracer is an original browser implementation inspired by the workflow and feature set of the [Chip Tracing Tool](https://ic.onidev.fr/en/pipe/ctt.html). It is not the original CTT code and is not affiliated with its author. Its MOS engine is switch-level only: PMOS conducts for a LOW gate, NMOS for a HIGH gate, contention is shown as `X`, and undriven nets as `Z`. It does not provide analog SPICE, physical transistor models, Lua scripting, tiled microscope-image pyramids or full hierarchical simulation.

## Historical source material

The emulator and tutorial were informed by the material at [4004.com/downloads](https://www.4004.com/downloads/), especially:

- [Annotated Busicom 141-PF calculator assembly](https://www.4004.com/2009/Busicom-141PF-Calculator_asm_rel-1-0-1.txt)
- [Intel MCS-4 Users Manual (1974)](https://4004.com/mcs4-manual/)
- [Redrawn Intel 4004 schematics](https://www.4004.com/assets/redrawn-4004-schematics-2006-11-12.pdf)
- [Intel's 4004 historical overview](https://timeline.intel.com/1971/the-first-programmable-microprocessor%3A-the-4004)

The historical annotated Busicom listing has its own attribution and licensing notice. The calculator routines included here are original teaching examples, not a copy of that program.

## Test coverage

The TypeScript smoke suite verifies the calculator programs through the emulated CPU (`4 + 3`, `3 − 8`, `9 × 9`, `9 ÷ 2`, divide-by-zero), assembler byte encoding, CMOS inverter behaviour and the 2-input NAND truth table.
