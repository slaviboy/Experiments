# Intel 4004 Lab — TypeScript Edition 3.2

A modular browser-based learning and experimentation environment for the Intel MCS-4 family. This project includes an Intel 4004 instruction-level emulator and assembler, a 4004 assembly calculator, a source-calibrated Busicom 141-PF teaching model, an MCS-4 research reference, a MOS switch-level circuit editor, and all four MCS-4 schematic SVGs as local assets.

**The four schematics are already included. There is no SVG generator, downloader, analyzer archive extraction, or first-run vectorization step.** The app runs from the bundled SVG files and does not need an internet connection to show them.

## Requirements

- Node.js 22.12 or newer
- npm 10 or newer

Node.js 26 is also supported. On Windows PowerShell, use `npm.cmd` to avoid the PowerShell execution-policy restriction on `npm.ps1`.

## Run locally

Extract the ZIP, open PowerShell in the extracted `intel4004-lab` directory, then run:

```powershell
npm.cmd install
npm.cmd run dev
```

Open the local address printed by Vite (normally `http://127.0.0.1:5173`). The project uses Vite modules; opening `index.html` directly with `file://` is not the supported workflow.

On macOS, Linux, or Command Prompt:

```bash
npm install
npm run dev
```

## Typecheck, tests and production build

```bash
npm run typecheck
npm test
npm run check
npm run build
npm run preview
```

`npm run build` creates the static production app in `dist/`. `base: './'` is configured so it can be hosted below a path prefix. There is no backend or runtime service.

## Bundled MCS-4 schematics

The project includes these four local SVG assets:

| Device | Local SVG | Source dimensions | Editable geometry objects |
|---|---|---:|---:|
| Intel 4001 ROM | `public/schematics/vector/intel-4001-schematic.svg` | 2864 × 1360 | 43,516 |
| Intel 4002 RAM | `public/schematics/vector/intel-4002-schematic.svg` | 3250 × 2760 | 28,968 |
| Intel 4003 I/O expander | `public/schematics/vector/intel-4003-schematic.svg` | 1064 × 740 | 3,771 |
| Intel 4004 CPU | `public/schematics/vector/intel-4004-schematic.svg` | 3250 × 4020 | 39,452 |

The SVGs use native vector geometry—line and rectangle primitives representing the source bitmap's pixel grid. They contain no embedded BMP or GIF. They can be opened and edited in Inkscape, Illustrator, or another SVG editor. The viewer supports selecting a chip, downloading its SVG, fit-to-window, native 1:1 view, zoom, pointer-centered Ctrl/⌘+wheel zoom, drag-to-pan, double-click zoom, fullscreen, and keyboard shortcuts (`+`, `-`, `0`, `1`, `F`).

**Accuracy boundary:** these are source-pixel-faithful geometric vectorizations of the four supplied 1-bit MCS-4 analyzer BMP schematics. The original bitmaps were represented by editable line/rectangle objects and the rendered results were compared with their source masks. This preserves the scanned drawing's geometry. It does not automatically identify every rectangle as a transistor, every line as an electrical net, or every marker as a junction. These are not native Intel CAD documents, a verified electrical netlist, or a transistor-by-transistor semantic CAD reconstruction.

The published research page and historical source scans remain linked in the app for provenance. The original external references are not required at runtime. See [`docs-schematic-sources.md`](./docs-schematic-sources.md) for source, attribution, and accuracy notes.

## Project structure

```text
intel4004-lab/
├── index.html
├── styles.css
├── ctt.css
├── vite.config.ts
├── tsconfig.json
├── package.json
├── public/
│   └── schematics/
│       └── vector/
│           ├── intel-4001-schematic.svg
│           ├── intel-4002-schematic.svg
│           ├── intel-4003-schematic.svg
│           └── intel-4004-schematic.svg
├── src/
│   ├── main.ts
│   ├── core/
│   │   ├── assembler.ts
│   │   ├── processor.ts
│   │   ├── types.ts
│   │   └── utils.ts
│   ├── data/
│   │   ├── examples.ts
│   │   ├── chipset.ts
│   │   └── busicom.ts
│   ├── ui/
│   │   ├── app.ts
│   │   ├── schematics.ts
│   │   └── busicom.ts
│   └── circuit/
│       ├── tracer.ts
│       ├── solver.ts
│       └── types.ts
├── docs-busicom-reference.md
├── docs-schematic-sources.md
├── tests/
│   └── core.smoke.ts
└── scripts/
    └── test-runner.ts
```

There are deliberately no scripts for downloading or regenerating the schematics. The SVG assets in `public/schematics/vector/` are the ones the application uses.

## Included functionality

- **Learn:** processor architecture, MCS-4 chip family, 4-bit datapath, instruction timing, assembler flow, and instruction reference.
- **Emulator Studio:** 4 KB program ROM, assembler, CPU state, 16 index registers, accumulator, carry, TEST input, three-level stack, simplified 4002 RAM/port model, instruction trace, clock phases, stepping, run, reset, and RAM viewer.
- **Calculator:** addition, signed single-digit subtraction, repeated-add multiplication, and repeated-subtract integer division. Input digits are 0–9; the result is produced by the emulated 4004 instruction stream.
- **Silicon & hardware:** 16-pin package, PMOS teaching switch, datapath overview, and 2,300 symbolic transistor-count markers.
- **MCS-4 schematics:** all four bundled SVGs, source information, native-dimension view, deep zoom, pan, fullscreen, and individual SVG download. Includes research notes on mask-versus-schematic component counts, revision differences, and analyzer cross-highlighting.
- **Busicom 141-PF lab:** a historically grounded adding-machine model with a 10-column × 4-row keyboard scan view, 4001 ROM input/output ports, eight 4002 logical number/state registers, the annotated ROM address map and pseudo-instruction dispatch, status-character codes, chained arithmetic behavior, memory controls, optional square-root mode, paper output, and a step-through 13-sector drum printer.
- **Printer signal lab:** 28 ms sector stepping, 364 ms revolution, CPU TEST and ROM2 index state, RAM0 hammer/ribbon/paper controls, 20-bit MSB-first 4003 hammer words, 18-column drum map, and the source listing's exact 13-sector √2 print sequence.
- **Circuit tracer:** PMOS/NMOS, VCC/GND, pull-up/pull-down, input/output pins, wiring, zoom/pan, move/rotate/delete, multi-select, grouping, reference image layer, undo/redo, live signal display, switch-level simulation, truth tables, JSON project import/export, and Verilog export. Editable inverter and 2-input NAND examples are included.

## Accuracy and scope

The 4004 is a silicon-gate, P-channel MOS integrated circuit with approximately 2,300 transistors—not a relay-based machine. The die view uses 2,300 symbolic markers to communicate the published transistor count; marker positions and IDs are not transistor coordinates or a recovered electrical netlist.

The CPU is an **instruction-level educational emulator**, not an analog or transistor-level reconstruction and not a complete cycle-accurate pin simulator. It models major programmer-visible CPU state and the supported instruction repertoire, with the historical 8- or 16-clock instruction timing display. The 4002 RAM and peripheral command interface is a simplified teaching model; external 4008/4009 program-memory hardware and full chip-selection timing are not electrically reproduced.

The Circuit Tracer is an original browser implementation inspired by the workflow and feature set of the [Chip Tracing Tool](https://ic.onidev.fr/en/pipe/ctt.html). It is not the original CTT code and is not affiliated with its author. Its MOS engine is switch-level only: PMOS conducts for a LOW gate, NMOS for a HIGH gate, contention is shown as `X`, and undriven nets as `Z`. It does not provide analog SPICE, physical transistor models, Lua scripting, tiled microscope-image pyramids, or full hierarchical simulation.

## Busicom 141-PF reference and accuracy

The Busicom 141-PF was a printing adding machine, not a calculator with an electronic numeric display. The five 4001 ROM pages include an optional square-root page; two 4002s provide eight 20-character logical registers; three 4003s are used for keyboard scanning and printer hammers. The source-derived keyboard, I/O, ROM, RAM, status and printer maps are documented in the Busicom view.

The Busicom implementation is a **source-calibrated TypeScript teaching model**, not an execution of the original ROM binary or pseudo-instruction bytecode. Its sector stepping models the documented 28 ms timing, 13-sector / 364 ms drum cycle and the 20-bit hammer words, but it does not simulate each serial clock edge or run a cycle-accurate board-level CPU/peripheral trace. The square-root example uses the documented digit-pair algorithm; it does not execute the optional fifth 4001 ROM. The exact scope and source attributions are in [`docs-busicom-reference.md`](./docs-busicom-reference.md).

## Historical source material

The emulator and tutorial were informed by:

- [4004.com downloads archive](https://www.4004.com/downloads/)
- [MCS-4 research project](https://www.4004.com/research/mcs4/)
- [Busicom 141-PF project](https://www.4004.com/busicom/)
- [Annotated Busicom 141-PF calculator assembly](https://www.4004.com/2009/Busicom-141PF-Calculator_asm_rel-1-0-1.txt)
- [Intel MCS-4 Users Manual (1974)](https://4004.com/mcs4-manual/)
- [Redrawn Intel 4004 schematics](https://www.4004.com/assets/redrawn-4004-schematics-2006-11-12.pdf)
- [Intel's 4004 historical overview](https://timeline.intel.com/1971/the-first-programmable-microprocessor%3A-the-4004)

The MCS-4 research project states that its works are generally licensed CC BY-NC-SA 3.0 unless otherwise noted; Intel manual scans are separately marked as Intel-copyrighted. Review the upstream notices and provide attribution before redistributing modified research artwork. The historical annotated Busicom listing has its own attribution and licensing notice. The Busicom view transcribes and paraphrases source tables for educational reference; the interactive calculator behavior is a separate TypeScript model, not a copy or execution of that program.


## Complete programming course

The in-app **Manual** tab is a 22-chapter programmer course covering the 4004 datapath, all 46 instructions, opcode formats, assembly syntax, assembler passes, debugger workflow, arithmetic/BCD, branches and TEST input, subroutines, ROM/RAM/I/O, Busicom system behavior, and nine guided labs. The detailed standalone reference is `docs/MCS4-LEARNING-MANUAL.md`.

Useful entry points in the Manual tab:
- Search the 46-instruction reference and load an instruction example into Studio.
- Decode an arbitrary opcode byte into OPR/OPA fields.
- Load runnable examples for JCN, TEST, ISZ, FIN, BCD, subroutines and RAM.
- Follow the arithmetic chapter to build a four-function calculator from 4-bit routines.

The 4004 instruction decoder is fixed hardware. `src/data/instruction-reference.ts` is documentation/UI metadata; `src/core/assembler.ts` encodes assembly text; `src/core/processor.ts` executes fetched bytes. Adding a row to the reference metadata alone does not implement a new instruction.
