# 4004 Microprocessor Lab

A self-contained browser-based learning environment for the Intel 4004 / MCS-4.

## Run it

Open `index.html` in a modern browser. No build process or backend is required. The page loads its own JavaScript and CSS from this folder. Internet access is not required for the emulator itself; the display font falls back to system fonts when offline.

## What is included

- **Learn:** architectural overview, instruction cycle, assembly workflow and instruction quick reference.
- **Emulator studio:** two-pass assembler, 4 KB ROM, instruction execution, CPU registers, PC, carry, 3-level stack, RAM/port instruction model, program-memory view, execution trace, step-back, external TEST-pin toggle, and RAM-bank viewer.
- **Calculator:** four assembly programs for addition, subtraction, repeated-add multiplication and repeated-subtract integer division. Inputs are single decimal digits (0–9); results are computed by the emulated CPU.
- **Silicon & hardware:** 16-pin package pinout, PMOS switch teaching model, 4004 datapath summary and a 2,300-marker transistor-count visualization.
- **Circuit tracer:** a CTT-inspired MOS circuit editor with PMOS/NMOS, VCC/GND, pull-up/pull-down, input/output components, terminal-to-terminal wire tracing, camera zoom/pan, drag/move/rotate/delete, shift-multiselect and logical groups, image reference layers with opacity, switch-level simulation, live output states, MOS conduction analysis, truth-table generation, project JSON import/export and Verilog netlist export. Included editable CMOS inverter and 2-input NAND examples.

## Important accuracy notes

This is an **instruction-level educational emulator**, not a validated transistor-level simulation, physical-layout reconstruction, or cycle-perfect pin simulator. It models the 4004's major programmer-visible state and a broad portion of the instruction repertoire. Timing is displayed using the historical 8- or 16-clock instruction-cycle model and a nominal 740 kHz clock.

The die panel draws 2,300 symbolic markers to represent the published transistor count. Their positions and IDs do not correspond to individual transistor coordinates, electrical nets, or a recovered die layout. The chip uses P-channel MOS transistors; it has no mechanical relays.

The 4002 RAM addressing / command interface in this lab is a simplified teaching model. Some peripheral behavior (including externally attached 4008/4009 program-memory hardware and full ROM/RAM chip-selection timing) is not reproduced electrically. See the Intel manual and the verified schematics for the complete hardware details.

The Circuit Tracer is an original browser implementation inspired by the documented workflow and feature set of the [Chip Tracing Tool (CTT)](https://ic.onidev.fr/en/pipe/ctt.html) and its [2023 usage guide](https://ic.onidev.fr/re/chip_tracing_tool.html). It is not the original CTT software, does not share its code, and is not affiliated with its author. This browser edition implements flat switch-level MOS simulation; logical groups are organizational labels, wire intersections do not auto-join unless represented by a shared endpoint, and image references are single raster layers (not tiled DZI). It does not provide Lua scripting, analog SPICE, physical device models, cycle delays, or the original program's full hierarchical/command-line feature set.

## Historical source material

The emulator was informed by the material linked on [4004.com/downloads](https://www.4004.com/downloads/), particularly:

- [Annotated Busicom 141-PF calculator assembly](https://www.4004.com/2009/Busicom-141PF-Calculator_asm_rel-1-0-1.txt)
- [Intel MCS-4 Users Manual (1974), web transcription](https://4004.com/mcs4-manual/)
- [Verified redrawn Intel 4004 schematics](https://www.4004.com/assets/redrawn-4004-schematics-2006-11-12.pdf)
- [Intel historical overview of the 4004](https://timeline.intel.com/1971/the-first-programmable-microprocessor%3A-the-4004)

The historical annotated Busicom source has its own attribution, non-commercial and share-alike notice. This project does not copy that program; its calculator routines are new teaching examples.

## Files

- `index.html` — page structure and tutorial content
- `styles.css` — responsive dark lab interface
- `app.js` — assembler, processor model and interactive UI
- `ctt.js` — circuit editor, switch-level MOS solver and exporters
- `ctt.css` — circuit editor styles

## Circuit tracer quick start

1. Open the **Circuit tracer** tab. The CMOS inverter example is loaded at startup.
2. In the **Input controls** panel, toggle `A` between 0 and 1. Observe `Y` and the highlighted PMOS/NMOS conduction paths.
3. Press **TRUTH TABLE** to enumerate every input combination (up to five input pins).
4. Choose **2-input NAND** in the example selector and press **LOAD** to inspect a two-transistor pull-down path and parallel PMOS pull-up network.
5. Choose a component from the left palette, then click the canvas to place it. Select **WIRE** and click two terminals (or a terminal and an existing wire endpoint) to connect them. Press **S** to return to selection mode and **W** to enter wire mode.
6. Drag components to move them; attached wire endpoints follow. Shift-click to multi-select and use **GROUP SELECTED** to add a visual/logical group label. **R** rotates the selected transistor or pin. Space + drag pans; the wheel zooms.
7. Load a reference die/layout image with **LOAD DIE / LAYOUT IMAGE**. The image is embedded in exported project JSON. Use opacity and visibility controls to trace over it.
8. Use **EXPORT PROJECT JSON** / **IMPORT JSON** to save and reload projects. **EXPORT VERILOG** generates a Verilog netlist using MOS switch primitives.

The starter truth tables were checked against the expected inverter and 2-input NAND logic. The switch-level solver treats PMOS as conducting when its gate is LOW and NMOS as conducting when its gate is HIGH. A wired source/drain path conducts bidirectionally while its transistor is on. Conflicting strong drivers are reported as `X`; undriven nets are `Z`.
