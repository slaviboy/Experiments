# Busicom 141-PF source reference and model scope

This document records the source-derived facts represented by the Busicom 141-PF area of the Intel 4004 Lab. It distinguishes details transcribed from the historical listing from behavior implemented as an educational browser model.

## Primary sources

- [Busicom 141-PF project](https://www.4004.com/busicom/) — machine overview, historical context, replica and simulator links.
- [MCS-4 reverse-engineering research](https://www.4004.com/research/mcs4/) — chip schematics, masks, interactive layout/schematic analyzer and documented reconstruction limitations.
- [Annotated Busicom 141-PF firmware listing](https://www.4004.com/2009/Busicom-141PF-Calculator_asm_rel-1-0-1.txt) — the source for ROM regions, I/O port roles, keyboard scanning, register/status use, drum timing and printer hammer patterns.
- [Original Busicom wiring reference](https://www.4004.com/busicom/wiring/) — keyboard connector wiring table.

The annotated listing credits the binary recovery to Tim McNerney and Fred Huettig with the Computer History Museum, and the original disassembly/reverse engineering to Barry Silverman, Brian Silverman and Tim McNerney, with later analysis and annotations by Lajos Kintli. The listing includes its own attribution and non-commercial/share-alike notice; consult the original notice before reusing its annotated content.

## The 141-PF was a printing adding machine

The 141-PF did not have an electronic numeric display. Entered values were printed to paper when a function key initiated the print cycle. The Busicom project describes normal operation with a sequence such as `1 8 + 4 2 + =`.

The annotated firmware describes a system containing:

| Chip | Quantity | Role in the documented system |
|---|---:|---|
| Intel 4004 | 1 | CPU |
| Intel 4001 | 5 | ROM pages; the fifth page is optional and contains square-root support |
| Intel 4002 | 2 | RAM and status characters |
| Intel 4003 | 3 | One keyboard scanner and two cascaded printer shift registers |

The browser paper display and live calculator registers are explanatory additions for usability; they are not a recreation of an electronic display fitted to the original machine.

## Keyboard and switch scanning

The logical keyboard matrix is described as ten scan columns by four row inputs. The first eight columns encode the 32 keys. Column 8 reads the decimal-point selector and column 9 reads the rounding selector. The physical keyboard drawing and logical matrix are mirrored relative to one another.

The keyboard 4003 is a 10-bit shift register. The 4001 ROM1 input port returns the four row bits. The firmware decodes the scan result into a key scan code, then translates it into a function code and parameter/entry point for the interpreted calculator program.

The decimal-point selector values are `0, 1, 2, 3, 4, 5, 6, 8`. The rounding selector values are `0, 1, 8`, corresponding to floating, rounding and truncating modes in the annotated listing.

## Printer drum, timing and serial data

The printer drawing describes a continuously rotating drum with 13 character sectors and 18 print columns. Column 16 is blank; columns 1–15 are numeric positions; columns 17 and 18 are special-character positions. The firmware waits for each sector using the CPU TEST input.

- One sector interval: 28 ms.
- One 13-sector revolution: 364 ms.
- The two printer 4003 devices are cascaded to form a 20-bit hammer-select chain.
- The 20-bit word is loaded serially, most-significant bit first.
- The documented hammer-bit assignment has separate positions for columns 17 and 18, an unused bit, fifteen numeric-column positions, and two further unused positions.
- ROM2 bit 0 is the drum index input; ROM2 bit 3 is the paper-advance button input.
- RAM0 bit 0 selects ribbon color, bit 1 controls the print-hammer output, and bit 3 requests paper advance.

The app's drum control advances the visual model in 28 ms sector steps and displays the corresponding 20-bit word and I/O state. It does not simulate every 4004 instruction or each individual ROM0 data/clock edge at microsecond resolution. The serial-bit strip represents the word loaded into the cascaded 4003 chain, not a cycle-accurate pin trace.

The app includes the exact 13 hammer words annotated for printing the square-root example `1.4142135623730 SQ`, to allow comparison with the firmware listing.

## ROM map and pseudo-instruction architecture

The Busicom firmware uses native 4004 assembly for device drivers and support routines, but much of the calculator application is represented as a compact pseudo-instruction stream interpreted by firmware. The annotated listing includes dispatch tables, pseudo-instruction implementations, a printer pseudo-instruction area and optional square-root code in the fifth ROM page.

The ROM map in the app follows the regions and addresses in that listing. It is a documentation view of the annotated ROM organization; the Busicom mode does **not** fetch and execute the original 4001 ROM image or the historical pseudo-instruction bytecode. The calculator behavior is implemented as a source-calibrated TypeScript model.

## RAM and status characters

Each 4002 provides four 20-character registers. Each register contains sixteen 4-bit main-memory characters and four 4-bit status characters. The application maps the logical register roles as:

| Register | Alias | Source-described role |
|---:|---|---|
| 0 | KR | Keyboard buffer and key-press state |
| 1 | WR | Working/input register |
| 2 | DR | Dividend or multiplicand |
| 3 | RR | Temporary arithmetic result |
| 4 | CR | Retained constant for chained multiply/divide |
| 5 | SR | Subtotal accumulator |
| 6 | TR | Main total accumulator |
| 7 | MR | Calculator memory |

Important status-character uses include sign in `S0`, decimal-point position in `S1`, rounding mode in `WR.S2`, decimal-point selector in `WR.S3`, keyboard pointer/state in `KR`, and arithmetic state codes in the `S2` characters of other registers. `WR.S2` is encoded as 0 = floating, 1 = rounding, and 8 = truncating. `WR.S3` uses the selector values above.

## Firmware behavior represented in the lessons

- Following multiplication, `CR` retains the original multiplicand; following division, `CR` retains the divisor. A subsequent newly entered value followed by `=` can reuse the constant.
- The annotated listing describes `CM → C → EX` as a reset sequence when clearing the memory and internal retained state.
- The listing warns that changing the decimal-point switch during an addition/subtraction chain can cause number alignment problems because the stored values are not normalized.
- A fresh `=` can reach the firmware's divide-by-zero/overflow path; the app has a regression test for this documented edge behavior.
- The source includes a worked `24 × 3 = 72` trace, reproduced in the app's pseudo-instruction reference.
- The optional square-root firmware uses a decimal digit-pair, trial-subtraction algorithm. The app models this algorithm and reproduces the documented square-root-of-two printer example. It does not execute the optional fifth 4001 ROM image.

## Model limits

The app is intended to teach the documented system organization and make its observable behavior explorable. It is not a ROM-accurate Busicom binary emulator, a cycle-exact CPU/peripheral co-simulation, or an electrical reconstruction of the original board. The live keyboard, register, paper, and printer controls are explanatory models tied to the annotated firmware's source tables and signal descriptions.

The four MCS-4 SVG assets in `public/schematics/vector/` are source-pixel-faithful vectorizations of the four analyzer BMP schematics supplied for this project. They preserve scanned geometry but do not semantically classify each transistor or resolve an electrical netlist. The MCS-4 research page documents known mask/schematic revision and extraction differences; see [`docs-schematic-sources.md`](./docs-schematic-sources.md).
