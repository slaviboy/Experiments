# Intel 4004 / MCS-4 Learning Manual

**Intel 4004 Lab · TypeScript Edition 3.2.0**

This manual is a practical guide to understanding the Intel 4004, writing its assembly language, assembling source into ROM bytes, executing those bytes in the lab emulator, and building a small calculator from 4-bit operations. It also explains how the TypeScript project itself is structured.

The historical descriptions below are based primarily on Intel's September 1974 MCS-4 Users Manual (Rev. 5), the Intel MCS-4 Assembly Language Programming Manual, and the 4004.com MCS-4/Busicom research pages. The 4004.com manual pages are machine-read transcriptions and warn that they are incomplete and not fully proofread; use the scans where a diagram or table is missing.

## 1. The processor's job

A stored program is a sequence of bytes in program ROM. The 4004 repeatedly:

1. Uses the 12-bit program counter (PC) to select the next ROM address.
2. Fetches the instruction byte. The byte arrives on the four-bit data bus in two nibbles.
3. Decodes the upper nibble (OPR) and lower nibble (OPA).
4. Performs the transfer, arithmetic, memory access, or control-flow operation requested by that bit pattern.
5. Updates PC, registers, accumulator and carry/link state, then continues.

The mnemonic `ADD R3` is a programmer's readable spelling. The silicon does not receive the letters A-D-D. It receives the binary byte `1000 0011` (`$83`) and its fixed decoder activates the corresponding internal control signals.

## 2. The CPU's internal organization

The 4004 is a four-bit processor with a four-line internal data bus. Its main blocks are:

- **Address register and incrementer:** four 12-bit words. One is the PC; the remaining three hold return addresses for subroutine nesting. An address incrementer advances the program location.
- **Index register array:** 64 bits arranged as sixteen 4-bit index registers, R0–R15. They can also be accessed as eight adjacent register pairs, P0–P7.
- **4-bit adder:** a ripple-carry arithmetic unit connected to the accumulator and carry/link flip-flop.
- **Accumulator and shifter:** ACC is the main arithmetic working register. RAL and RAR rotate ACC through CY.
- **Instruction register:** 8 bits split into 4-bit OPR and 4-bit OPA fields.
- **Instruction decoder and timing control:** fixed logic recognizes instruction patterns and gates control actions with the instruction-cycle timing phases.
- **Condition logic:** supports JCN from TEST, CY and ACC-zero signals; ISZ branches using the selected register's zero result.
- **Command control:** holds the 3-bit RAM command-line selection set by DCL.
- **Special conversion logic:** supports DAA decimal adjustment and KBP one-hot keyboard conversion.

The address register is not a modern wide address bus. The address is sent over the four-line data bus as three 4-bit slices. Likewise, an 8-bit instruction byte is delivered as two 4-bit memory nibbles.

### Programmer-visible state

| Name | Width | Meaning |
|---|---:|---|
| PC | 12 bits | Next byte address in the 4 KB address space. |
| Return stack | 3 × 12 bits | Three nested saved return addresses in addition to the active PC. |
| ACC | 4 bits | Accumulator, values 0–15. |
| CY | 1 bit | Carry/link state. Its interpretation depends on the instruction. |
| R0–R15 | 16 × 4 bits | Index, temporary, counter and pointer nibbles. |
| P0–P7 | 8 × 8 bits | Aliases for adjacent pairs: P0=R0:R1, P1=R2:R3, … P7=R14:R15. Even register is the high nibble. |
| TEST | 1 input | External input sampled by JCN condition logic. |
| CM-RAM | 3 bits | Command-line/bank group selection set by DCL. |

The physical chip also contains internal buffers, refresh/address circuitry, timing and synchronization logic. Those are part of the processor implementation even though assembly programmers do not manipulate them directly.

## 3. Instruction bytes, formats and timing

A one-byte instruction is 8 bits:

```text
  OPR       OPA
  4 bits    4 bits
+--------+--------+
|  opcode|modifier|
+--------+--------+
```

For example, `LDM 5` is `1101 0101` = `$D5`. The high nibble selects the LDM family; the low nibble is the literal value 5.

A two-byte instruction places more address or data in the following byte. Examples include `FIM`, `JCN`, `JUN`, `JMS` and `ISZ`. One-byte instructions normally take one 8-clock instruction cycle; two-byte instructions take two cycles (16 clock periods). `FIN` is one opcode byte but uses an additional memory cycle to fetch table data indirectly.

The lab displays a simplified bus trace with these phases:

| Phase | Teaching description |
|---|---|
| A1 | Address bits 11–8 |
| A2 | Address bits 7–4 |
| A3 | Address bits 3–0 |
| M1 | Instruction byte high nibble / OPR |
| M2 | Instruction byte low nibble / OPA |
| X1 | Decode and control setup |
| X2 | Datapath or bus operation |
| X3 | Write-back / completion |

This is a readable instruction-cycle explanation, not an analog timing simulator. The actual MCS-4 system also uses clock and SYNC timing signals, bus drivers with floating states, and device-specific bus activity.

## 4. All 46 defined instructions

The live Manual tab contains a searchable browser for every entry below. Selecting one shows its operation, flag effects, notes, encoding and a Studio example. The generated reference table below is built from the same TypeScript metadata used by that browser.

| Mnemonic | Encoding / format | Bytes | Clocks | Operation | ACC / CY / other effects |
|---|---|---:|---:|---|---|
| `NOP` ($00) | `0000 0000` | 1 | 8 | No programmer-visible register or memory value changes. The processor completes the instruction and continues at the next program address. | ACC and CY unchanged. |
| `JCN` ($10–$1F family) | `0001 CCCC / AAAAAAAA` | 2 | 16 | The low three condition bits select TEST=0, CY=1 and ACC=0. Bit 3 inverts the combined selected condition. If true, the target low byte is loaded into PC; the current page supplies the upper four address bits. | Reads TEST, CY and ACC; does not alter them. |
| `FIM` ($20,$22,…,$2E) | `0010 PPP0 / DDDDDDDD` | 2 | 16 | The second ROM byte is split across the pair: the even register receives the high nibble and the following odd register receives the low nibble. P0 is R0:R1, P1 is R2:R3, … P7 is R14:R15. | ACC and CY unchanged. |
| `SRC` ($21,$23,…,$2F) | `0010 PPP1` | 1 | 8 | The pair contents are sent over the multiplexed bus to select the relevant ROM port or RAM chip/register/character. Subsequent I/O/RAM instructions act on the most recently selected target. | ACC and CY unchanged. |
| `FIN` ($30,$32,…,$3E) | `0011 PPP0` | 1 | 16 | The address is formed from the current page and the 8-bit content of P0. The ROM byte at that address is loaded into the selected pair. The instruction itself occupies one byte but requires two memory cycles. | P0 is preserved unless P0 is the destination pair. ACC and CY unchanged. |
| `JIN` ($31,$33,…,$3F) | `0011 PPP1` | 1 | 8 | The current page is retained and the pair value replaces PC bits 7–0. Execution continues from that address. | Index registers, ACC and CY unchanged. |
| `JUN` ($4H,$LL) | `0100 AAAA / AAAAAAAA` | 2 | 16 | The upper address nibble is carried in the first word's OPA field; the second word contains the low eight address bits. PC is replaced by the assembled address. | ACC and CY unchanged. |
| `JMS` ($5H,$LL) | `0101 AAAA / AAAAAAAA` | 2 | 16 | The address of the instruction following the two-byte JMS is pushed onto the three-level return stack, then PC is loaded with the 12-bit target. | ACC and CY unchanged. |
| `INC` ($6R) | `0110 RRRR` | 1 | 8 | R is increased by one modulo 16; F wraps to 0. | ACC and CY unchanged. |
| `ISZ` ($7R,$AA) | `0111 RRRR / AAAAAAAA` | 2 | 16 | R is incremented modulo 16. If the result is nonzero, branch to the supplied low-byte address on the current page. If it wraps to zero, continue with the instruction after ISZ. | ACC and CY unchanged. |
| `ADD` ($8R) | `1000 RRRR` | 1 | 8 | ACC ← ACC + R + CY. The low four result bits remain in ACC. | CY becomes 1 if the sum exceeds 15; otherwise 0. CY is also the carry-in for the next ADD. |
| `SUB` ($9R) | `1001 RRRR` | 1 | 8 | The hardware uses complement addition. An incoming CY=1 requests a borrow-in from the previous digit; CY=0 means no borrow-in. After the operation, CY=1 means no borrow-out and CY=0 means borrow-out. | Input CY=1 means borrow-in; input CY=0 means no borrow-in. Output CY=1 means no borrow-out; output CY=0 means borrow-out. Use CLC before an independent subtraction. For multi-nibble subtraction, CMC complements the no-borrow output into the next digit's borrow-in convention. |
| `LD` ($AR) | `1010 RRRR` | 1 | 8 | ACC ← R. The source register is not changed. | CY unchanged. |
| `XCH` ($BR) | `1011 RRRR` | 1 | 8 | ACC receives the old register value; the register receives the old ACC value. A handy way to move a nibble between ACC and the register bank. | CY unchanged. |
| `BBL` ($C0–$CF) | `1100 DDDD` | 1 | 8 | Pop the return stack into PC and load DDDD into ACC. This is the normal return instruction after JMS. | CY unchanged. |
| `LDM` ($D0–$DF) | `1101 DDDD` | 1 | 8 | ACC ← DDDD. This loads the literal value in the instruction; it does not read a register. | CY unchanged. |
| `WRM` ($E0) | `1110 0000` | 1 | 8 | The selected RAM character receives the low four bits of ACC. | ACC and CY unchanged. |
| `WMP` ($E1) | `1110 0001` | 1 | 8 | The selected 4002 port latches the ACC nibble and presents its bits on the output pins. | ACC and CY unchanged. |
| `WRR` ($E2) | `1110 0010` | 1 | 8 | The selected 4001 output-port bits are updated. Pins configured as inputs are not driven as outputs. | ACC and CY unchanged. |
| `WPM` ($E3) | `1110 0011` | 1 | 8 | Issues the write-to-program-memory operation to the selected program-memory interface. | ACC and CY unchanged. |
| `WR0` ($E4) | `1110 0100` | 1 | 8 | Stores the low nibble of ACC in status slot 0. | ACC and CY unchanged. |
| `WR1` ($E5) | `1110 0101` | 1 | 8 | Stores the low nibble of ACC in status slot 1. | ACC and CY unchanged. |
| `WR2` ($E6) | `1110 0110` | 1 | 8 | Stores the low nibble of ACC in status slot 2. | ACC and CY unchanged. |
| `WR3` ($E7) | `1110 0111` | 1 | 8 | Stores the low nibble of ACC in status slot 3. | ACC and CY unchanged. |
| `SBM` ($E8) | `1110 1000` | 1 | 8 | Uses the selected RAM nibble as the subtrahend; RAM is not modified. | Output CY=1 means no borrow-out; CY=0 means borrow-out. Input CY=1 means borrow-in; CY=0 means no borrow-in. |
| `RDM` ($E9) | `1110 1001` | 1 | 8 | ACC ← selected RAM nibble. The stored RAM character is unchanged. | CY unchanged. |
| `RDR` ($EA) | `1110 1010` | 1 | 8 | ACC receives the logic levels present on the selected 4001 I/O input lines. | CY unchanged. |
| `ADM` ($EB) | `1110 1011` | 1 | 8 | ACC ← ACC + selected RAM nibble + CY. RAM is not modified. | CY=1 on carry out; otherwise 0. |
| `RD0` ($EC) | `1110 1100` | 1 | 8 | ACC ← status slot 0. | CY unchanged. |
| `RD1` ($ED) | `1110 1101` | 1 | 8 | ACC ← status slot 1. | CY unchanged. |
| `RD2` ($EE) | `1110 1110` | 1 | 8 | ACC ← status slot 2. | CY unchanged. |
| `RD3` ($EF) | `1110 1111` | 1 | 8 | ACC ← status slot 3. | CY unchanged. |
| `CLB` ($F0) | `1111 0000` | 1 | 8 | ACC ← 0 and CY ← 0. | Clears ACC and CY. |
| `CLC` ($F1) | `1111 0001` | 1 | 8 | CY ← 0. ACC is not changed. | Clears CY only. |
| `IAC` ($F2) | `1111 0010` | 1 | 8 | ACC ← ACC + 1 modulo 16. | CY=1 on overflow from F to 0; otherwise 0. |
| `CMC` ($F3) | `1111 0011` | 1 | 8 | CY ← NOT CY. | Toggles CY. |
| `CMA` ($F4) | `1111 0100` | 1 | 8 | ACC ← ACC XOR $F (one’s complement within a nibble). | CY unchanged. |
| `RAL` ($F5) | `1111 0101` | 1 | 8 | Old ACC bit 3 moves to CY; old CY enters ACC bit 0; the other bits shift left. | CY becomes old ACC bit 3. |
| `RAR` ($F6) | `1111 0110` | 1 | 8 | Old ACC bit 0 moves to CY; old CY enters ACC bit 3; the other bits shift right. | CY becomes old ACC bit 0. |
| `TCC` ($F7) | `1111 0111` | 1 | 8 | ACC ← old CY; CY ← 0. | Clears CY after copying it. |
| `DAC` ($F8) | `1111 1000` | 1 | 8 | ACC ← ACC − 1 modulo 16. | CY=1 if no borrow; CY=0 if ACC was zero and wrapped to F. |
| `TCS` ($F9) | `1111 1001` | 1 | 8 | ACC ← 9 when CY=0, or ACC ← 10 when CY=1; then CY ← 0. | Clears CY. |
| `STC` ($FA) | `1111 1010` | 1 | 8 | CY ← 1. | Sets CY only. |
| `DAA` ($FB) | `1111 1011` | 1 | 8 | If ACC is greater than 9 or CY is set, add six ($6) to ACC. This corrects a 4-bit binary subtotal into one decimal digit. | Set CY if the correction addition overflows; otherwise preserve the prior CY as described by Intel’s manual. |
| `KBP` ($FC) | `1111 1100` | 1 | 8 | 0→0, 1→1, 2→2, 4→3, 8→4. If more than one input bit is set, ACC becomes F as an error code. | CY unchanged. |
| `DCL` ($FD) | `1111 1101` | 1 | 8 | The low three bits of ACC are latched into the CPU command control register and select one CM-RAM line. The selection remains until changed. | ACC and CY unchanged. |

### Instruction families at a glance

| Encoding family | Mnemonics | Operand meaning |
|---|---|---|
| `$00` | NOP | No operation. |
| `$10–$1F` | JCN | Condition mask in OPA and low target byte in following byte. |
| `$20,$22,…,$2E` | FIM | Pair selector plus following 8-bit immediate. |
| `$21,$23,…,$2F` | SRC | Pair selector, one byte. |
| `$30,$32,…,$3E` | FIN | Destination pair selector; address comes from P0. |
| `$31,$33,…,$3F` | JIN | Pair selector supplies the low PC byte. |
| `$4H LL` | JUN | Full 12-bit absolute jump target. |
| `$5H LL` | JMS | Full 12-bit subroutine target and saved return address. |
| `$6R` | INC | Register selector R0–R15. |
| `$7R AA` | ISZ | Register selector and page-local branch target. |
| `$8R` / `$9R` / `$AR` / `$BR` | ADD / SUB / LD / XCH | Register selector. |
| `$CR` / `$DR` | BBL / LDM | Immediate nibble. |
| `$E0–$EF` | WRM…RD3 | Exact byte chooses RAM/ROM data, status or port transfer. |
| `$F0–$FD` | CLB…DCL | Exact byte chooses accumulator, carry, rotate, BCD, keyboard or command action. |

### JCN condition masks

The low three condition-select bits combine the selected tests with OR. Bit 3 inverts the combined result.

| Name | Mask | Meaning |
|---|---:|---|
| TZ | `$1` | TEST pin is low (logic 0). |
| TN | `$9` | TEST pin is high (logic 1); inverted TEST-low condition. |
| C1 | `$2` | CY is 1. |
| C0 | `$A` | CY is 0; inverted CY=1 condition. |
| AZ | `$4` | ACC is zero. |
| AN | `$C` | ACC is nonzero; inverted ACC-zero condition. |

For a compound mask, selected conditions are ORed first, then inverted if bit 3 is one. JCN and ISZ carry only an 8-bit target. They are page-local, with the documented address transition exception when the instruction is at the end of a 256-byte page. JUN and JMS carry all 12 address bits.

## 5. Assembly language in this project

An assembly file is a text representation of program ROM bytes. A typical line contains an optional label, a mnemonic, operands and an optional comment.

```asm
        ORG $000          ; start address
START:  LDM 5             ; literal 5 -> ACC
        XCH R0            ; swap ACC and R0
LOOP:   INC R0            ; R0 = R0 + 1 modulo 16
        LD R0             ; ACC = R0
        JCN AN, LOOP      ; repeat while ACC is not zero
DONE:   JUN DONE          ; stable stop loop for the Studio
        END
```

### Syntax supported by this lab

- **Labels:** `NAME:`. Labels use a letter/underscore first and are case-insensitive. A label points to the current ROM address.
- **Comments:** everything after `;` on a line is ignored.
- **ORG address:** set the assembly location counter to a 12-bit address `$000–$FFF`.
- **DB byte,…:** emit one or more literal data bytes into ROM. This is useful for FIN table data.
- **END:** end marker in source; it is an assembler directive, not a CPU instruction.
- **Registers:** R0–R15, each one nibble.
- **Pairs:** P0–P7, each two adjacent index registers.
- **Numbers:** decimal (`15`), hexadecimal (`$0F`, `0x0F`, `0FH`) or binary (`0b1111`).

The lab assembler does not implement every directive from historical Intel assembler environments. In particular, it is not a drop-in replacement for the original Intel assembler and does not provide macros, an EQU symbol directive, relocatable object modules or a linker. Use the documented syntax above.

### How assembly becomes bytes

1. **First pass:** remove comments, parse labels and mnemonics, calculate each instruction's size, and assign addresses. ORG changes the location counter. DB reserves the requested number of bytes.
2. **Second pass:** resolve labels and encode each instruction. The assembler validates operand count and range, register/pair syntax, branch page and ROM address limits.
3. **ROM image:** emitted bytes are placed in a 4096-byte (4 KB) image. A separate set records which addresses have been filled by source lines.
4. **Listing:** the Studio presents each source line, address, byte(s), mnemonic and operands so you can compare source with machine code.

Examples of encoding:

| Source | Bytes | Why |
|---|---|---|
| `LDM $A` | `DA` | D selects LDM, A is the immediate nibble. |
| `ADD R3` | `83` | 8 selects ADD, 3 selects R3. |
| `FIM P2, $A7` | `24 A7` | 2 selects FIM/P2 and the next byte holds A7. |
| `JUN $123` | `41 23` | The first byte carries 4 and address high nibble 1; second byte is 23. |
| `JCN TN, $005` | `19 05` | 1 is JCN, 9 is inverted TEST-low mask; second byte is 05. |

## 6. Testing in Emulator Studio

1. Select an example from the dropdown or paste assembly into the editor.
2. Set initial R0 and R1 values when the program expects inputs there. Values are four-bit nibbles, 0–15.
3. Press **Assemble**. Fix every diagnostic before execution.
4. Read the ROM listing. Check the address and byte count for each source line.
5. Press **Step**. One instruction executes. Watch PC, ACC, CY, R0–R15, stack, RAM and the last-instruction trace.
6. Press **Back** to restore the previous CPU snapshot. Back is a debugger feature, not a 4004 opcode.
7. Press **Run** to execute continuously until stopped or the Studio's DONE loop is reached.
8. Toggle the TEST input and step over a JCN TZ/TN to see the branch decision change.
9. Reset/reassemble to restart from the initial state.

The Studio includes runnable examples for addition, counting, multiplication, division, RAM write/read, JCN, TEST pin, ISZ, FIN, BCD adjustment, register movement and JMS/BBL subroutines.

## 7. Worked programming examples

### A. Copy and exchange

```asm
        LDM $A
        XCH R4       ; ACC <-> R4, so R4 now holds A
        LDM 0
        LD R4        ; ACC reads A back without changing R4
DONE:   JUN DONE
```

This is a good first step-through exercise because it distinguishes a literal load (`LDM`), exchange (`XCH`) and register load (`LD`).

### B. Add two nibbles and preserve carry

The inputs are R0 and R1. The result is two nibbles, R9:R8 (R9 high, R8 low).

```asm
        LD R0
        ADD R1
        XCH R8       ; save low result
        TCC          ; ACC = carry, CY = 0
        XCH R9       ; save high result
DONE:   JUN DONE
```

For 9 + 9, the binary sum is 18 decimal (`$12`): R8 becomes `$2`, R9 becomes `$1`.

Expected trace when R0=9 and R1=9:

| Step | ACC after | CY after | Effect |
|---|---:|---:|---|
| `LD R0` | 9 | 0 | ACC copies R0. |
| `ADD R1` | 2 | 1 | Decimal 18 is `$12`; low nibble 2 and carry 1. |
| `XCH R8` | old R8 | 1 | R8 receives 2. |
| `TCC` | 1 | 0 | The carry is moved into ACC and CY is cleared. |
| `XCH R9` | old R9 | 0 | R9 receives 1. |

### C. Subtract with borrow

SUB is performed by ones-complement addition. This implementation follows the manual's behavior: input CY=1 means borrow-in, input CY=0 means no borrow-in; output CY=1 means no borrow-out, CY=0 means borrow-out. Its arithmetic relation is `ACC + (~R) + (1 − CY)`.

- For an independent subtraction, start with `CLC`.
- For multi-nibble subtraction, complement CY between digit operations (`CMC`) to convert the previous result's no-borrow output into the next stage's borrow-in input.

Worked two-nibble subtraction: `$23 - $08 = $1B`.

```asm
; Load A=$23 into R0:R1 and B=$08 into R2:R3.
        LDM 2
        XCH R0
        LDM 3
        XCH R1
        LDM 0
        XCH R2
        LDM 8
        XCH R3
        LDM 3
        CLC
        SUB R3       ; low digit: 3 - 8 = B, borrow-out (CY=0)
        XCH R8
        CMC          ; CY=1 now encodes borrow-in to high digit
        LD R0
        SUB R2       ; 2 - 0 - 1 = 1
        XCH R9
DONE:   JUN DONE
```

### D. BCD addition with DAA

Packed BCD stores one decimal digit in each nibble. Binary 8+7 yields `$F`, outside the valid BCD digit range. DAA adds six when ACC is greater than nine or CY is set. `TCC` then transfers the decimal carry to the next nibble.

```asm
        LDM 8
        XCH R0
        LDM 7
        CLC
        ADD R0       ; raw subtotal F
        DAA          ; corrected BCD digit 5, carry 1
        XCH R8       ; low digit 5
        TCC          ; ACC becomes 1
        XCH R9       ; high digit 1
DONE:   JUN DONE
```

Result in R9:R8 is `$15`, representing decimal 15 in packed BCD.

### E. Multiply by repeated addition

The 4004 has no single multiply opcode. One simple algorithm adds the multiplicand repeatedly, using a register as a loop counter. The lab's calculator routine stores the 8-bit result in R9:R8 and uses R10 as the multiplier countdown.

```asm
        LDM 0
        XCH R8
        LDM 0
        XCH R9
        LD R1
        XCH R10      ; counter = multiplier
        LD R10
        JCN AZ, DONE ; zero multiplier -> finish
LOOP:   CLC
        LD R8
        ADD R0       ; low nibble + multiplicand
        XCH R8
        TCC          ; get carry into ACC, clear CY
        ADD R9       ; increment high nibble by carry
        XCH R9
        LD R10
        DAC
        XCH R10
        LD R10
        JCN AN, LOOP
DONE:   JUN DONE
```

The low nibble must start each independent addition with CY cleared. `TCC` captures that addition's carry and clears CY before the high-nibble update. The loop counter terminates when it wraps to zero. For 9 × 9, R9:R8 is `$51` (decimal 81).

### F. Divide by repeated subtraction

The routine repeatedly subtracts the divisor from the remainder. When the subtraction borrows, the previous remainder was too small, so the quotient is complete. Division by zero is checked before entering the loop.

```asm
        LDM 0
        XCH R8       ; quotient = 0
        LD R0
        XCH R9       ; remainder = dividend
        LD R1
        JCN AZ, ERR  ; divisor zero
LOOP:   LD R9
        CLC
        SUB R1
        JCN C0, DONE ; borrow-out: remainder < divisor
        XCH R9       ; keep new remainder
        INC R8       ; quotient++
        JUN LOOP
ERR:    LDM 1
        XCH R10      ; error flag
DONE:   JUN DONE
```

For 9 ÷ 2, R8=4 and R9=1. This is integer division; the remainder is reported separately.

### G. Subroutines

```asm
        JMS ADD_NIBBLES
DONE:   JUN DONE
ADD_NIBBLES:
        CLC
        LD R0
        ADD R1
        XCH R8
        TCC
        XCH R9
        BBL 0
```

JMS saves the address after the two-byte call and enters the routine. BBL restores that address and also loads the immediate nibble into ACC. The processor has three return levels; deeper nesting than three calls loses the oldest return address.

### H. ROM table lookup with FIN

```asm
        FIM P0, $10  ; pointer in R0:R1
        FIN P1       ; reads ROM[$010] into R2:R3
DONE:   JUN DONE
        ORG $010
        DB $AB,$CD
```

After FIN, P1 contains `$AB`, so R2=`$A` and R3=`$B`. FIN uses P0 as the address source even when another pair is the destination. The instruction byte itself is one byte; the indirect memory read consumes an additional cycle.

## 8. How memory and I/O instructions work

The last `SRC` selection determines which external ROM/RAM target the subsequent I/O instruction uses. A typical RAM sequence is:

```asm
        LDM 0
        DCL          ; command line / RAM bank group 0
        FIM P0, $00  ; register and character address selection
        SRC P0       ; send address to external chips
        LDM $A
        WRM          ; write selected 4002 main-memory nibble
        LDM 0
        RDM          ; read it back into ACC
DONE:   JUN DONE
```

| Chip | Role |
|---|---|
| 4001 | 256 × 8 mask ROM plus four I/O lines. Program bytes and constant tables live in ROM; RDR/WRR access selected port lines. |
| 4002 | 320-bit RAM: four registers × twenty 4-bit characters (sixteen main characters plus four status characters per register), plus a four-bit output port. |
| 4003 | Ten-bit serial-in shift register with parallel outputs and serial cascade output; useful for expanding control lines. |
| 4004 | CPU, ALU, registers, program counter, decoder, timing and command/address control. |

This project exposes a virtualized RAM model for learning. It does not electrically emulate every external chip-select driver, bus contention condition or 4008/4009 programming circuit.

## 9. How the TypeScript codebase works

There are three distinct things that can look like an “instruction registry”:

1. **The real silicon decoder:** transistor logic fixed into the 4004. It recognizes real binary patterns and cannot be edited in software.
2. **The assembler encoder:** TypeScript in `src/core/assembler.ts`. It parses text mnemonics and emits the real opcode bytes.
3. **The reference catalogue:** `src/data/instruction-reference.ts`. It powers the user-facing searchable table and explanations; it does not implement CPU execution.

Execution takes place in `src/core/processor.ts`. Its `step()` method reads the byte at PC, increments the address, decodes the opcode family, reads an extra byte for two-byte instructions, performs the state transition and records a trace. The high nibble selects broad groups; exact `$E0–$EF` and `$F0–$FD` values select individual operations.

### Add or modify an instruction implementation

For an actual 4004 instruction whose behavior is missing or being refined:

1. Add/update the opcode format and operand validation in `assembler.ts`.
2. Add/update the instruction's state transition in `processor.ts`.
3. Update its user-facing description, flags, cycles and examples in `instruction-reference.ts`.
4. Add an executable regression test in `tests/core.smoke.ts`.
5. Add or update a program in `src/data/examples.ts` and a related lesson in `src/ui/manual.ts`.
6. Run `npm run check` and `npm run build`.

Do not add a new invented binary encoding and call it a real 4004 opcode. The physical instruction set is fixed. A macro, pseudo-op or teaching-only extension must be explicitly labeled as an assembler/emulator extension.

### Project file map

| File | Responsibility |
|---|---|
| `src/core/assembler.ts` | Source parsing, labels, directives, symbol resolution, operand validation and byte emission. |
| `src/core/processor.ts` | CPU state, instruction decode/execute, ALU, PC/stack, memory/port model and trace. |
| `src/core/types.ts` | Typed assembler records, CPU snapshots, traces and program types. |
| `src/data/instruction-reference.ts` | The 46-instruction reference metadata used by the Manual. |
| `src/data/examples.ts` | Teaching assembly sources and calculator routines. |
| `src/ui/app.ts` | Emulator Studio, UI state, step/run/back, and calculator interactions. |
| `src/ui/manual.ts` | Interactive course, searchable opcode browser and byte decoder. |
| `src/core/busicom.ts` | Source-calibrated Busicom behavioral teaching model. |
| `src/circuit/` | CTT-inspired MOS circuit editor and switch-level solver. |
| `public/schematics/vector/` | Four bundled MCS-4 schematic SVG assets. |

`ORG`, `DB`, `END`, labels and comments are not processor opcodes. Step/Run/Back are UI controls. The calculator keypad chooses and runs assembly routines; it does not replace the CPU's ALU with JavaScript arithmetic.

## 10. Using the Busicom 141-PF section

The 141-PF was a printing adding machine. The historical 4004.com page explains that the typed numbers become visible on paper after an operator key is pressed; its example is `1 8 + 4 2 + =`. The application used the 4004 with MCS-4 ROM, RAM and I/O expansion to scan keys, maintain working values and control a mechanical drum printer.

The lab's Busicom panel is a source-calibrated behavioral teaching model: it exposes keyboard scan events, ROM/RAM signals, firmware states and printer sector behavior. It is not a boot of recovered original ROM bytes in a complete pin-level MCS-4 emulator. Keep that distinction clear when using it as a history lesson.

## 11. Build, test and run

Requires Node.js 22.12+ and npm 10+.

```powershell
npm.cmd install
npm.cmd run dev
```

In Windows PowerShell, `npm.cmd` avoids the PowerShell execution-policy restriction on `npm.ps1`. Open the local Vite URL printed by the command.

Run checks and make a production build:

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run check
npm.cmd run build
npm.cmd run preview
```

- `typecheck` runs TypeScript without emitting JavaScript.
- `test` runs the CPU/assembler/peripheral and schematic-asset checks.
- `check` runs typecheck and the tests.
- `build` creates the production app in `dist/`.
- `preview` serves the built app locally.

## 12. Important accuracy boundaries

- The CPU emulator models programmer-visible instruction behavior and selected internal state. It is instruction-level, not a transistor-accurate electrical simulation.
- Bus phases are educational records, not voltage-level waveforms.
- The assembler is a focused lab assembler, not the original Intel assembler or a linker.
- RAM and peripheral connections are virtualized for instruction learning.
- The Busicom mode is a source-calibrated behavioral model, not original ROM execution.
- The four schematics are vector geometry matching the supplied analyzer BMP images. Geometry alone does not prove electrical connectivity or identify every component semantically.

## Sources and further reading

- [Intel MCS-4 Users Manual — CPU architecture](https://www.4004.com/mcs4-manual/4004-cpu/)
- [Intel MCS-4 Users Manual — complete instruction repertoire](https://www.4004.com/mcs4-manual/instruction-repertoire/)
- [Intel MCS-4 Users Manual — programming examples](https://www.4004.com/mcs4-manual/programming/)
- [Intel MCS-4 Assembly Language Programming Manual (December 1973)](https://bitsavers.trailing-edge.com/components/intel/MCS4/MCS-4_Assembly_Language_Programming_Manual_Dec73.pdf)
- [4004.com MCS-4 research and schematics](https://www.4004.com/research/mcs4/)
- [4004.com Busicom 141-PF history and reconstructed firmware](https://www.4004.com/busicom/)
- [4004.com downloads, including the commented Busicom program and scanned Intel manual](https://www.4004.com/downloads/)

Intel manual text on the 4004 is historical primary source material; the online transcription may contain OCR omissions. Where an exact diagram or table matters, consult the scanned manual linked from the relevant 4004.com chapter.
