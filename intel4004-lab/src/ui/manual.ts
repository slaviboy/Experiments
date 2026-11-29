import { INSTRUCTION_CATEGORIES, INSTRUCTION_REFERENCE } from '../data/instruction-reference.ts';
import { CALC_PROGRAMS, EXAMPLES } from '../data/examples.ts';

const escapeHTML = (value: unknown): string => String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] as string);
const hex2 = (value: number): string => value.toString(16).toUpperCase().padStart(2, '0');
const bin8 = (value: number): string => value.toString(2).padStart(8, '0').replace(/(.{4})/, '$1 ');

function codeBlock(code: string): string {
  return `<pre class="manual-code"><code>${escapeHTML(code)}</code></pre>`;
}

function sendToStudio(source: string): void {
  document.dispatchEvent(new CustomEvent('lab:loadsource', { detail: { source } }));
}

function renderManual(): string {
  return `
    <div class="section-heading manual-heading">
      <div><div class="eyebrow">FIELD MANUAL / 08 · FROM SILICON TO SOFTWARE</div><h2>The complete 4004 programming guide.</h2></div>
      <p>A complete programmer course: understand the silicon datapath, learn all 46 instructions, write and assemble programs, debug execution, access memory, and build arithmetic from 4-bit operations.</p>
    </div>
    <div class="manual-intro-bar">
      <div><b>Start with Chapter 1</b><span>Follow the 22 chapters in order, work through the guided labs, or jump to the searchable 46-instruction reference.</span></div>
      <div class="manual-progress"><span>46</span><small>OPCODES · 22 CHAPTERS<br>IN THE COURSE</small></div>
    </div>
    <div class="manual-shell">
      <aside class="manual-toc">
        <div class="manual-toc-title">IN THIS MANUAL</div>
        <a href="#m-mental-model">01 · The mental model</a>
        <a href="#m-chips">02 · The four chips</a>
        <a href="#m-registers">03 · CPU registers</a>
        <a href="#m-instruction">04 · How instructions work</a>
        <a href="#m-opcodes">05 · All 46 instructions</a>
        <a href="#m-assembler">06 · Writing assembly</a>
        <a href="#m-studio">07 · Testing in the emulator</a>
        <a href="#m-calc">08 · Build a calculator</a>
        <a href="#m-io">09 · RAM, ROM and I/O</a>
        <a href="#m-debug">10 · Debugging and common mistakes</a>
        <a href="#m-emulator-model">11 · Model boundaries</a>
        <a href="#m-datapath">12 · Inside the datapath</a>
        <a href="#m-timing">13 · Timing and bus phases</a>
        <a href="#m-opcode-map">14 · Opcode map</a>
        <a href="#m-conditions">15 · Branches and TEST</a>
        <a href="#m-arithmetic">16 · Arithmetic and BCD</a>
        <a href="#m-subroutines">17 · Loops and subroutines</a>
        <a href="#m-memory-detail">18 · ROM, RAM and peripherals</a>
        <a href="#m-labs">19 · Guided programming labs</a>
        <a href="#m-codebase">20 · How the emulator is built</a>
        <a href="#m-busicom">21 · The Busicom system</a>
        <a href="#m-glossary">22 · Glossary and sources</a>
      </aside>
      <div class="manual-content">
        <section class="manual-chapter" id="m-mental-model">
          <div class="manual-kicker">CHAPTER 01</div><h3>First, understand what a processor does.</h3>
          <p>A processor does not understand words such as <code>ADD</code>, <code>JUN</code> or <code>FIM</code>. It receives binary instruction words from program memory. The instruction decoder recognizes the bit pattern and activates the control paths that move data, perform arithmetic, or change the program counter.</p>
          <div class="manual-idea-grid">
            <article><b>1. Fetch</b><span>The program counter selects an address in ROM. The ROM puts the stored instruction byte on the four-bit bus in two nibbles.</span></article>
            <article><b>2. Decode</b><span>The instruction register holds OPR and OPA. Fixed decoder logic interprets those bits and selects the operation.</span></article>
            <article><b>3. Execute</b><span>The datapath moves a nibble through the accumulator, index registers, ALU, or external command/data interface.</span></article>
            <article><b>4. Continue</b><span>The PC already points at the next byte, unless a jump, branch, call, or return changes it.</span></article>
          </div>
          <div class="manual-note"><b>Important:</b> an instruction is not a tiny program stored inside the CPU. The 4004 has a fixed instruction decoder made from silicon logic. The program bytes live in ROM. The decoder maps the bit patterns to control actions.</div>
        </section>

        <section class="manual-chapter" id="m-chips">
          <div class="manual-kicker">CHAPTER 02</div><h3>The MCS-4 is a family of chips.</h3>
          <p>The 4004 is the CPU, but a practical MCS-4 system also uses memory and I/O support chips. They share a time-multiplexed four-line data bus and synchronization/control signals.</p>
          <div class="manual-chip-grid">
            <article><div class="manual-chip-id">4004</div><b>CPU</b><p>4-bit ALU, accumulator and carry/link flag, 16 × 4-bit index registers, 12-bit program counter, three-level return stack, instruction register, decoder and control.</p></article>
            <article><div class="manual-chip-id">4001</div><b>ROM + I/O</b><p>256 × 8-bit mask-programmed ROM (2,048 bits) plus a 4-bit I/O port. Stores program instructions and lookup-table bytes.</p></article>
            <article><div class="manual-chip-id">4002</div><b>RAM + output</b><p>320 bits: four registers with twenty 4-bit characters each. Each register has sixteen main characters and four status characters. Also has a 4-bit output port.</p></article>
            <article><div class="manual-chip-id">4003</div><b>Shift-register I/O expander</b><p>10-bit serial-in / parallel-out / serial-out shift register. It helps turn a few CPU-controlled lines into many peripheral outputs.</p></article>
          </div>
          <p class="manual-smallprint">The exact Busicom 141-PF configuration shown elsewhere in this lab is a particular application, not a requirement for every MCS-4 design. A system designer chooses the number of ROM, RAM and shift-register devices needed.</p>
        </section>

        <section class="manual-chapter" id="m-registers">
          <div class="manual-kicker">CHAPTER 03</div><h3>Know the registers before writing code.</h3>
          <div class="manual-table-wrap"><table class="manual-table"><thead><tr><th>State</th><th>Size</th><th>Purpose</th><th>Programmer's use</th></tr></thead><tbody>
            <tr><td><code>PC</code></td><td>12 bits</td><td>Program counter / ROM byte address.</td><td>Normally advances as bytes are fetched; jumps and returns replace it.</td></tr>
            <tr><td><code>Stack</code></td><td>3 × 12 bits</td><td>Return-address stack behind the PC.</td><td><code>JMS</code> pushes; <code>BBL</code> returns. At most three nested calls.</td></tr>
            <tr><td><code>ACC</code></td><td>4 bits</td><td>Accumulator used by the ALU.</td><td>Source/destination of arithmetic, immediate loads and many I/O transfers.</td></tr>
            <tr><td><code>CY</code></td><td>1 bit</td><td>Carry/link flip-flop.</td><td>Carry for addition; no-borrow indication for subtraction; also used by rotates and conditions.</td></tr>
            <tr><td><code>R0–R15</code></td><td>16 × 4 bits</td><td>Index registers.</td><td>Temporary nibbles, counters, pointer halves, and data.</td></tr>
            <tr><td><code>P0–P7</code></td><td>8 × 8 bits</td><td>Pair aliases for index registers.</td><td>P0=R0:R1, P1=R2:R3, … P7=R14:R15. Even register is high nibble.</td></tr>
            <tr><td><code>TEST</code></td><td>1 input</td><td>External logic input at CPU pin 10.</td><td>Sampled by <code>JCN</code> (low/high selected by condition/inversion).</td></tr>
            <tr><td><code>CM-RAM</code></td><td>command lines</td><td>External RAM-bank selection.</td><td><code>DCL</code> latches the command-line code from ACC bits 2–0.</td></tr>
          </tbody></table></div>
          <div class="manual-example-row"><div><b>Nibble</b><span>One 4-bit value; hexadecimal 0–F.</span></div><div><b>Byte</b><span>Eight bits; two nibbles; 00–FF.</span></div><div><b>Address</b><span>Twelve bits; three nibbles; $000–$FFF.</span></div></div>
          <p><b>Example pair:</b> if <code>R4 = $A</code> and <code>R5 = $7</code>, then <code>P2 = $A7</code>. <code>FIM P2, $A7</code> loads those two registers, not a new separate pair register.</p>
        </section>

        <section class="manual-chapter" id="m-instruction">
          <div class="manual-kicker">CHAPTER 04</div><h3>How one instruction is stored and decoded.</h3>
          <p>A normal instruction word is 8 bits. It is divided into two 4-bit fields: <b>OPR</b> is the operation field (upper nibble) and <b>OPA</b> is the modifier field (lower nibble). Depending on the instruction family, OPA may mean a register number, pair number, immediate nibble, condition mask, or operation selector.</p>
          <div class="manual-bit-demo"><div class="manual-byte"><span>OPR</span><b>1101</b></div><div class="manual-byte-sep">+</div><div class="manual-byte"><span>OPA</span><b>0101</b></div><div class="manual-byte-result"><small>ONE BYTE</small><b>$D5</b><span> LDM 5</span></div></div>
          <p>In the real CPU, the address is placed on the four data lines as three successive nibbles (A1, A2, A3). The selected ROM returns the instruction as two nibbles (M1, M2). The execution phases (X1, X2, X3) perform the decoded operation and write back results. The instruction register has two 4-bit halves corresponding to OPR and OPA.</p>
          <div class="manual-flowline"><span>A1</span><i>→</i><span>A2</span><i>→</i><span>A3</span><i>→</i><span>M1 / OPR</span><i>→</i><span>M2 / OPA</span><i>→</i><span>X1–X3</span></div>
          <h4>One-word versus two-word instructions</h4>
          <ul class="manual-list"><li><b>One-word:</b> one 8-bit instruction occupies one ROM byte. Most take one 8-clock instruction cycle.</li><li><b>Two-word:</b> the first byte contains the operation and part of the operand; the next byte contains the rest of the address or 8-bit immediate. They take two 8-clock cycles (16 clocks).</li><li><b>FIN exception:</b> <code>FIN</code> is one byte, but it performs an indirect ROM data fetch and takes two memory cycles. This is why byte length and execution time are not always the same thing.</li></ul>
          <h4>The decoder is fixed hardware</h4>
          <p>On the real chip, transistor logic decodes OPR/OPA and timing signals into control signals. The 4004 does not have a software-editable instruction registry. In this TypeScript emulator the equivalent teaching model is split into <code>assembler.ts</code> (mnemonic → byte encoding) and <code>processor.ts</code> (byte pattern → state transition). The description table is for the user interface, not the silicon decoder.</p>
          <div class="manual-decoder panel-card">
            <div class="manual-decoder-head"><div><div class="eyebrow">TRY IT / LIVE OPCODE DECODER</div><h4>Decode any byte.</h4></div><label>BYTE (HEX)<input id="manualOpcodeInput" type="text" value="D5" maxlength="2" inputmode="text" aria-label="Opcode byte in hexadecimal"></label></div>
            <div id="manualOpcodeOutput" class="manual-decoder-output" aria-live="polite"></div>
          </div>
        </section>

        <section class="manual-chapter" id="m-opcodes">
          <div class="manual-kicker">CHAPTER 05</div><h3>Complete 4004 instruction reference.</h3>
          <p>The following list covers all 46 defined instruction mnemonics accepted by this lab's assembler/CPU implementation. Choose an instruction to see its effects, flag behavior, encoding and an example you can load into the Studio.</p>
          <div class="manual-instruction-tools"><input id="manualInstructionSearch" type="search" placeholder="Search mnemonic, action, register, flag…" aria-label="Search instructions"><select id="manualInstructionCategory" aria-label="Filter instruction group"><option value="all">All groups</option>${INSTRUCTION_CATEGORIES.map((category) => `<option value="${escapeHTML(category)}">${escapeHTML(category)}</option>`).join('')}</select><span id="manualInstructionCount">46 / 46</span></div>
          <div class="manual-instruction-browser"><div id="manualInstructionList" class="manual-instruction-list"></div><article id="manualInstructionDetail" class="manual-instruction-detail" aria-live="polite"></article></div>
          <div class="manual-warning"><b>Opcode space:</b> <code>$FE</code> and <code>$FF</code> are not defined instructions in this reference. Do not treat every possible byte value as a valid mnemonic.</div>
        </section>

        <section class="manual-chapter" id="m-assembler">
          <div class="manual-kicker">CHAPTER 06</div><h3>How to write assembly in this lab.</h3>
          <h4>Source-line structure</h4>
          <p>Write one mnemonic and its operands per line. A label gives an address a readable name. Put a semicolon before a comment. Mnemonics and register names are case-insensitive.</p>
          ${codeBlock(`        ORG $000        ; begin at ROM address zero\nSTART:  LDM 5           ; ACC ← literal 5\n        XCH R0          ; R0 ← 5, ACC ← old R0\nLOOP:   INC R0          ; increment R0\n        LD R0           ; copy R0 into ACC\n        JCN AN, LOOP    ; if ACC is nonzero, branch\nDONE:   JUN DONE        ; stable end loop\n        END`) }
          <div class="manual-table-wrap"><table class="manual-table"><thead><tr><th>Syntax</th><th>Meaning</th><th>Rules</th></tr></thead><tbody>
            <tr><td><code>ORG $100</code></td><td>Set the assembly address.</td><td>12-bit address, $000–$FFF.</td></tr>
            <tr><td><code>LABEL:</code></td><td>Name the current location.</td><td>Use letters/underscore first; unique names.</td></tr>
            <tr><td><code>; comment</code></td><td>Ignore text after semicolon.</td><td>Comments do not occupy ROM.</td></tr>
            <tr><td><code>DB $12, 34</code></td><td>Emit raw data bytes.</td><td>Each value must be $00–$FF.</td></tr>
            <tr><td><code>END</code></td><td>End the source description.</td><td>Assembler directive, not a CPU opcode.</td></tr>
            <tr><td><code>R0–R15</code></td><td>One 4-bit index register.</td><td>Immediate operations do not take a register operand.</td></tr>
            <tr><td><code>P0–P7</code></td><td>One even/odd register pair.</td><td>Used by FIM, SRC, FIN and JIN.</td></tr>
            <tr><td><code>$2A / 0x2A</code></td><td>Hexadecimal number.</td><td>Also accepts decimal, binary <code>0b1010</code>, and suffix <code>2AH</code>.</td></tr>
          </tbody></table></div>
          <h4>Operand patterns</h4>
          <div class="manual-pattern-grid"><div><b>Register</b><code>ADD R3</code><span>One nibble register operand.</span></div><div><b>Pair + byte</b><code>FIM P2, $A7</code><span>Pair selector and 8-bit immediate.</span></div><div><b>Immediate nibble</b><code>LDM $C</code><span>Literal constant 0–15.</span></div><div><b>Address</b><code>JUN $123</code><span>12-bit absolute jump address.</span></div><div><b>Condition + address</b><code>JCN AZ, ZERO</code><span>Condition code and page-local low-byte target.</span></div><div><b>Loop register + label</b><code>ISZ R14, LOOP</code><span>Increment R14; branch if nonzero.</span></div></div>
          <h4>Why labels and page boundaries matter</h4>
          <p><code>JUN</code> and <code>JMS</code> carry a full 12-bit address. <code>JCN</code> and <code>ISZ</code> carry only an 8-bit target; their destination is on the same 256-byte page, with a documented page-transition rule when the instruction sits at the end of a page. This assembler checks the target page and reports an error rather than silently creating a wrong branch.</p>
        </section>

        <section class="manual-chapter" id="m-studio">
          <div class="manual-kicker">CHAPTER 07</div><h3>Test a program in the emulator.</h3>
          <ol class="manual-steps"><li><b>Choose an example or write source.</b><span>In Emulator Studio, choose an example in the dropdown or type assembly into the source editor.</span></li><li><b>Set initial registers.</b><span>Use the R0 and R1 initial-value controls for examples that read those registers. Values are four-bit nibbles (0–15).</span></li><li><b>Assemble.</b><span>Press Assemble. The assembler checks syntax, resolves labels, assigns ROM addresses, and emits bytes. Fix every reported error before running.</span></li><li><b>Inspect the listing.</b><span>Each row shows source line, ROM address, emitted byte(s), mnemonic and operands. Compare the byte with the opcode reference.</span></li><li><b>Press Step.</b><span>One instruction executes. Watch PC, ACC, CY, R0–R15, the stack, command line, RAM and the trace detail.</span></li><li><b>Use Back.</b><span>Restore the previous saved CPU snapshot to inspect an earlier state. This is an emulator debugger convenience, not a 4004 instruction.</span></li><li><b>Press Run.</b><span>Execute successive instructions until the program's DONE/END self-loop is reached or you stop it.</span></li><li><b>Change TEST.</b><span>Toggle the external TEST input and step over a JCN that tests TZ/TN. This demonstrates a pin condition affecting program flow.</span></li></ol>
          <div class="manual-callout"><b>Best first experiment</b><p>Load “Nibble addition”, leave R0=4 and R1=3, Assemble, then press Step repeatedly. Watch ADD create ACC=7, XCH place the result into R8, TCC transfer CY into ACC, and XCH save the high nibble in R9.</p><button class="btn btn-primary" data-manual-example="add">Load the addition program in Studio ↗</button></div>
          <h4>Read the execution trace</h4>
          <ul class="manual-list"><li><b>PC:</b> address of the next byte to fetch. It can jump, return or advance by one/two bytes.</li><li><b>ACC:</b> working 4-bit arithmetic value; values are shown in hexadecimal.</li><li><b>CY:</b> carry/link. Its meaning depends on the operation: addition carry-out, subtraction no-borrow, or data moved by TCC/rotate.</li><li><b>Changed register:</b> highlights the last index register written by the instruction.</li><li><b>Bus phases:</b> shows the simplified address, memory and execution sequence. A second cycle may be an operand-byte fetch or FIN table-data read.</li><li><b>ROM grid:</b> inspect the exact bytes loaded at each address. <code>ORG</code> gaps remain blank/unoccupied.</li></ul>
        </section>

        <section class="manual-chapter" id="m-calc">
          <div class="manual-kicker">CHAPTER 08</div><h3>Build a calculator from 4-bit instructions.</h3>
          <p>The simplest calculator is a collection of algorithms that operate on nibbles. The CPU does not have a multiply or divide instruction. The programs below construct those operations from ADD, SUB, shifts, branches and registers.</p>
          <div class="manual-callout"><b>Start with the register plan</b><p>We use R0 and R1 for the input digits. R8 and R9 hold the result. Extra registers hold counters and flags. Two adjacent nibbles can represent an 8-bit value: <code>R9:R8</code> (R9 high, R8 low).</p></div>
          <h4>Step A — Addition</h4>
          <p>Read R0 into ACC, add R1 with carry, store the low nibble, move CY into ACC, then store the high nibble. This is a small two-nibble result.</p>
          ${codeBlock(CALC_PROGRAMS.add)}
          <button class="btn btn-outline" data-manual-example="add">Load addition routine ↗</button>
          <h5>Predict the exact state for R0=9 and R1=9</h5>
          <div class="manual-table-wrap"><table class="manual-table"><thead><tr><th>Instruction</th><th>ACC after</th><th>CY after</th><th>What changed</th></tr></thead><tbody>
            <tr><td><code>LD R0</code></td><td>9</td><td>0</td><td>ACC copies R0.</td></tr><tr><td><code>ADD R1</code></td><td>2</td><td>1</td><td>18 decimal = $12; low nibble 2, carry 1.</td></tr><tr><td><code>XCH R8</code></td><td>old R8</td><td>1</td><td>R8 receives low result 2.</td></tr><tr><td><code>TCC</code></td><td>1</td><td>0</td><td>Carry moves into ACC and is cleared.</td></tr><tr><td><code>XCH R9</code></td><td>old R9</td><td>0</td><td>R9 receives high result 1.</td></tr></tbody></table></div>
          <h4>Step B — Subtraction and sign</h4>
          <p>Clear CY to mean “no incoming borrow”, subtract R1 from R0, then test CY. After SUB, CY=1 means no borrow-out; CY=0 means a borrow-out. For the negative case, the teaching routine converts the 4-bit difference to its magnitude by complementing the nibble and incrementing it.</p>
          ${codeBlock(CALC_PROGRAMS.subtract)}
          <button class="btn btn-outline" data-manual-example="calc-subtract">Load subtraction routine ↗</button>
          <h4>Step C — Multiplication by repeated addition</h4>
          <p>Initialize an 8-bit result in R9:R8 to zero. Copy the multiplier into R10. Add the multiplicand R0 to the low nibble; transfer the carry into the high nibble with TCC/ADD; decrement the loop counter; repeat until it reaches zero.</p>
          ${codeBlock(CALC_PROGRAMS.multiply)}
          <button class="btn btn-outline" data-manual-example="calc-multiply">Load multiplication routine ↗</button>
          <h4>Step D — Integer division by repeated subtraction</h4>
          <p>Start the remainder in R9 with the dividend. Subtract the divisor R1. If the subtraction borrows (CY=0), the previous remainder was smaller than the divisor and the loop ends. Otherwise keep the new remainder, increment quotient R8, and continue.</p>
          ${codeBlock(CALC_PROGRAMS.divide)}
          <button class="btn btn-outline" data-manual-example="calc-divide">Load division routine ↗</button>
          <div class="manual-warning"><b>Scope of this calculator:</b> it accepts one decimal digit per operand (0–9). Multiplication uses two nibbles for an 8-bit result. Division is integer quotient plus remainder. It is a learning calculator, not the original Busicom firmware or a full multi-digit decimal calculator.</div>
          <h4>What the calculator UI actually does</h4>
          <p>The HTML keypad gathers the two digits and selected operation. The TypeScript UI chooses the corresponding assembly source, assembles it, loads the resulting bytes into the I4004 class, sets R0/R1, then steps the CPU until the DONE loop. The displayed answer is decoded from CPU registers R8/R9 (and R10 for the division error flag). The arithmetic routine itself is executed by the emulated CPU; the front end does not replace ADD/SUB/MUL/DIV with JavaScript arithmetic.</p>
        </section>

        <section class="manual-chapter" id="m-io">
          <div class="manual-kicker">CHAPTER 09</div><h3>Address external memory and I/O.</h3>
          <p>For RAM/ROM I/O, the CPU first sends a device/address selection using an index-register pair and <code>SRC</code>. Then an instruction such as <code>RDM</code>, <code>WRM</code>, <code>RDR</code>, <code>WRR</code> or <code>WMP</code> performs the transfer.</p>
          ${codeBlock(`; Teaching example: select the zero address, write A, read it back\n        FIM P0, $00   ; R0:R1 = address $00\n        SRC P0        ; send selection to external chips\n        LDM $A        ; prepare data nibble A\n        WRM           ; write selected 4002 RAM character\n        LDM 0\n        RDM           ; read selected character into ACC\nDONE:   JUN DONE`)}
          <button class="btn btn-outline" data-manual-example="ram">Load RAM read/write example ↗</button>
          <div class="manual-table-wrap"><table class="manual-table"><thead><tr><th>Instruction</th><th>Data direction</th><th>Purpose</th></tr></thead><tbody>
            <tr><td><code>RDM</code> / <code>ADM</code> / <code>SBM</code></td><td>4002 RAM → ACC / ALU</td><td>Read, add from, or subtract from the selected main character.</td></tr>
            <tr><td><code>WRM</code></td><td>ACC → 4002 RAM</td><td>Write the selected main character.</td></tr>
            <tr><td><code>RD0–RD3</code> / <code>WR0–WR3</code></td><td>4002 status ↔ ACC</td><td>Read or write one of four status nibbles in the selected register.</td></tr>
            <tr><td><code>WMP</code></td><td>ACC → 4002 port</td><td>Latch the nibble at the RAM chip's output port.</td></tr>
            <tr><td><code>RDR</code> / <code>WRR</code></td><td>4001 port ↔ ACC</td><td>Read input pins or drive output pins of the selected ROM chip.</td></tr>
            <tr><td><code>WPM</code></td><td>ACC/command → program memory interface</td><td>Used with external 4008/4009 support, not implemented electrically here.</td></tr>
            <tr><td><code>DCL</code></td><td>ACC → CM-RAM select</td><td>Latch the RAM command-line/bank selection.</td></tr>
          </tbody></table></div>
          <p><b>Selection model:</b> <code>FIM</code> loads the pair; <code>SRC</code> sends its content. <code>DCL</code> selects the command-line group. The MCS-4 system manual describes the first four address bits as selecting a chip/register field and the second four bits as selecting one of sixteen RAM characters. The in-app RAM is a teaching model with virtual command-line banks; it does not reproduce every external chip-select and bus timing detail.</p>
        </section>

        <section class="manual-chapter" id="m-debug">
          <div class="manual-kicker">CHAPTER 10</div><h3>Debugging: mistakes that catch everyone.</h3>
          <div class="manual-bug-list">
            <article><b>“ADD 5” adds five, right?</b><p>No. <code>ADD R5</code> adds the value stored in R5. To add literal five, load it into a register/ACC and arrange the operands, or use an appropriate register setup.</p></article>
            <article><b>My subtraction is off by one.</b><p>Remember the inverted convention: SUB input CY=1 means borrow-in; input CY=0 means no borrow-in. Its output CY=1 means no borrow-out. Use <code>CLC</code> before an independent subtraction.</p></article>
            <article><b>My branch doesn't assemble.</b><p><code>JCN</code> and <code>ISZ</code> use an 8-bit page-local target. Move the loop and target to the same 256-byte page or use a full <code>JUN</code>/<code>JMS</code> flow.</p></article>
            <article><b>My subroutine never returns correctly.</b><p>Call with <code>JMS</code> and return with <code>BBL d</code>. The hardware return stack is only three levels deep. A fourth nested call discards the oldest return address.</p></article>
            <article><b>My RAM instruction reads zero.</b><p>Confirm the command line and selected address pair. The I/O/RAM instruction acts on the most recent <code>SRC</code> selection. A <code>WRM</code> without the intended selection writes somewhere else.</p></article>
            <article><b>Why does FIN take longer than one byte?</b><p><code>FIN</code> is one byte but uses two memory cycles because it fetches a table byte indirectly from ROM.</p></article>
            <article><b>Why does BBL change ACC?</b><p><code>BBL d</code> is not a plain return: it restores the return PC and loads the immediate nibble <code>d</code> into ACC.</p></article>
          </div>
          <h4>Quick debugging checklist</h4>
          <ol class="manual-steps"><li>Check the first assembled byte against the binary pattern.</li><li>Check whether your instruction is one or two bytes.</li><li>Check where PC points after the fetch.</li><li>Check ACC, CY and the affected register after each Step.</li><li>For branches, check the condition and target page.</li><li>For external I/O, check DCL/SRC selection before the I/O opcode.</li></ol>
        </section>

        <section class="manual-chapter" id="m-emulator-model">
          <div class="manual-kicker">CHAPTER 11</div><h3>What is real, and what is simplified here?</h3>
          <div class="manual-table-wrap"><table class="manual-table"><thead><tr><th>Area</th><th>What this lab does</th><th>What it does not claim</th></tr></thead><tbody>
            <tr><td>CPU instructions</td><td>Emulates the supported 4004 programmer-visible instruction behavior, registers, PC, stack, RAM/port state and step trace.</td><td>It is not a transistor-level electrical simulation or a full clock-edge-accurate pin simulator.</td></tr>
            <tr><td>Timing</td><td>Shows 8-clock and 16-clock instruction/memory-cycle accounting and bus-phase teaching traces.</td><td>It does not model every voltage transition, non-overlap clock, analog delay or physical bus contention.</td></tr>
            <tr><td>Assembler</td><td>Supports labels, ORG, DB, END, the instruction mnemonics in this table, decimal/hex/binary numbers, and page checks.</td><td>It is not the original Intel assembler and has no macro system, relocatable object format or linker.</td></tr>
            <tr><td>RAM/peripherals</td><td>Provides a virtualized RAM/status/port interface to help experiment with SRC/DCL and data moves.</td><td>It does not fully emulate the physical chip select, serial bus timing or 4008/4009 circuit.</td></tr>
            <tr><td>Calculator</td><td>Runs newly authored 4004 assembly routines for single-digit arithmetic on the emulated CPU.</td><td>It does not boot the original Busicom ROM image; the Busicom view is a source-calibrated behavioral teaching model.</td></tr>
            <tr><td>Schematics</td><td>Contains source-pixel-faithful SVG geometry for the four supplied drawings.</td><td>Vector geometry is not automatically a verified transistor/netlist connectivity extraction.</td></tr>
            <tr><td>Hardware explorer</td><td>Shows architecture, pinout and a symbolic transistor-count visual.</td><td>2,300 markers are not physical transistor coordinates.</td></tr>
          </tbody></table></div>
          <h4>Where each part lives in the TypeScript source</h4>
          <div class="manual-files"><div><code>src/core/assembler.ts</code><span>Mnemonic parsing, labels, directives and byte encoding.</span></div><div><code>src/core/processor.ts</code><span>Opcode decoding, CPU state transitions, flags, stack, RAM and bus trace.</span></div><div><code>src/core/types.ts</code><span>Typed records for assembler output, CPU snapshots and trace entries.</span></div><div><code>src/data/instruction-reference.ts</code><span>Human-readable 46-opcode guide used by this Manual.</span></div><div><code>src/data/examples.ts</code><span>Assembly teaching programs and calculator routines.</span></div><div><code>src/ui/app.ts</code><span>Editor, assembler/run/step controls, trace and calculator UI.</span></div><div><code>src/ui/manual.ts</code><span>This course, instruction explorer and live byte decoder.</span></div><div><code>src/circuit/</code><span>Separate switch-level MOS circuit editor and solver.</span></div><div><code>src/core/busicom.ts</code><span>Source-calibrated Busicom behavioral teaching model.</span></div></div>
        </section>

        <section class="manual-chapter" id="m-datapath">
          <div class="manual-kicker">CHAPTER 12</div><h3>Inside the 4004: follow the data path.</h3>
          <p>The processor is a collection of small state-holding blocks connected by a four-line internal data bus. It does not move a whole 8-bit byte around internally in one transfer. The high and low nibbles are handled in separate time slots. This is why a four-bit CPU can fetch an eight-bit instruction and still need multiple bus phases.</p>
          <div class="manual-idea-grid">
            <article><b>Address register</b><span>Four 12-bit words: the active program counter plus three saved return addresses. An incrementer advances the address in four-bit slices.</span></article>
            <article><b>Index register array</b><span>64 bits arranged as sixteen 4-bit words. It can address one nibble at a time or eight even/odd pairs for 8-bit values and addresses.</span></article>
            <article><b>ALU and accumulator</b><span>A 4-bit ripple-carry adder works with ACC and the carry/link flip-flop. The accumulator shifter supports RAL and RAR.</span></article>
            <article><b>Instruction/control</b><span>An 8-bit instruction register is split into OPR and OPA. Decoder outputs are gated with timing phases to control the datapath.</span></article>
            <article><b>Condition logic</b><span>Forms the JCN decision from the TEST input, carry/link state and accumulator-zero signal. ISZ uses the register-zero result.</span></article>
            <article><b>Special functions</b><span>Internal conversion logic supports DAA decimal correction and KBP one-hot key conversion; command control holds the 3-bit DCL selection.</span></article>
          </div>
          <h4>Example: what happens during <code>ADD R3</code>?</h4>
          <ol class="manual-steps"><li><b>Fetch the byte.</b><span>The PC address is sent out in three 4-bit slices. ROM returns OPR=$8 and OPA=$3.</span></li><li><b>Select the register.</b><span>The decoder recognizes the ADD family and selects index register R3 as the second ALU input.</span></li><li><b>Add four bits.</b><span>The adder combines ACC + R3 + CY. The least-significant four result bits go back to ACC.</span></li><li><b>Save carry-out.</b><span>CY becomes 1 if the sum exceeded 15; otherwise it becomes 0. The source register remains unchanged.</span></li></ol>
          <div class="manual-note"><b>Think in transfers, not variables.</b> <code>LD R3</code> copies a register to ACC. <code>XCH R3</code> swaps ACC and R3. <code>ADD R3</code> sends ACC and R3 through the adder. These are three different hardware paths.</div>
        </section>

        <section class="manual-chapter" id="m-timing">
          <div class="manual-kicker">CHAPTER 13</div><h3>Timing: how the processor moves one instruction.</h3>
          <p>The 4004 system bus is time-multiplexed. The simplified instruction-cycle trace shows eight principal bus phases: three address slices, two instruction-data slices and three execution phases. The exact bus activity depends on the instruction and the chips connected to the bus.</p>
          <div class="manual-flowline"><span>A1</span><i>→</i><span>A2</span><i>→</i><span>A3</span><i>→</i><span>M1</span><i>→</i><span>M2</span><i>→</i><span>X1</span><i>→</i><span>X2</span><i>→</i><span>X3</span></div>
          <div class="manual-table-wrap"><table class="manual-table"><thead><tr><th>Phase</th><th>What it represents</th><th>Learning interpretation</th></tr></thead><tbody>
            <tr><td>A1</td><td>High address nibble</td><td>PC bits 11–8 are placed on the four-bit bus.</td></tr><tr><td>A2</td><td>Middle address nibble</td><td>PC bits 7–4 are placed on the bus.</td></tr><tr><td>A3</td><td>Low address nibble</td><td>PC bits 3–0 are placed on the bus.</td></tr><tr><td>M1</td><td>First memory nibble</td><td>ROM presents OPR, the upper half of the byte.</td></tr><tr><td>M2</td><td>Second memory nibble</td><td>ROM presents OPA, the lower half of the byte.</td></tr><tr><td>X1–X3</td><td>Execution and transfer windows</td><td>Decode, select sources, execute, and write results under timing control.</td></tr></tbody></table></div>
          <p>A normal one-word instruction takes one 8-clock instruction cycle. A two-word instruction such as <code>FIM</code>, <code>JUN</code>, <code>JMS</code>, <code>JCN</code> or <code>ISZ</code> consumes the second ROM byte and takes 16 clock periods. <code>FIN</code> is a special case: it is one instruction byte but performs a second memory cycle to fetch table data indirectly.</p>
          <div class="manual-warning"><b>Simulator distinction:</b> the Studio reports 8/16 clock accounting and displays symbolic A1/A2/A3/M1/M2/X1/X2/X3 phases. These are explanatory trace records, not analog waveforms or a transistor-level reconstruction of the φ1/φ2 and SYNC waveforms.</div>
        </section>

        <section class="manual-chapter" id="m-opcode-map">
          <div class="manual-kicker">CHAPTER 14</div><h3>How the 46 instruction encodings fit together.</h3>
          <p>The 4004 instruction set is compact because many instructions share an OPR family. The OPA nibble supplies a register number, pair number, immediate value or condition mask. The E family uses the complete byte to select a RAM/ROM transfer.</p>
          <div class="manual-table-wrap"><table class="manual-table"><thead><tr><th>Byte pattern</th><th>Instruction(s)</th><th>Meaning of OPA / following byte</th><th>Length</th></tr></thead><tbody>
            <tr><td><code>00</code></td><td>NOP</td><td>No operand.</td><td>1</td></tr>
            <tr><td><code>10–1F</code></td><td>JCN</td><td>Condition mask CCCC; next byte is low-page target.</td><td>2</td></tr>
            <tr><td><code>20,22,…,2E</code></td><td>FIM P0–P7</td><td>Even pair selector; next byte is immediate 8-bit value.</td><td>2</td></tr>
            <tr><td><code>21,23,…,2F</code></td><td>SRC P0–P7</td><td>Odd pair selector; sends pair to external address interface.</td><td>1</td></tr>
            <tr><td><code>30,32,…,3E</code></td><td>FIN P0–P7</td><td>Even pair selector; indirect ROM data is loaded into the pair.</td><td>1 / 2 cycles</td></tr>
            <tr><td><code>31,33,…,3F</code></td><td>JIN P0–P7</td><td>Odd pair selector; pair supplies low PC byte.</td><td>1</td></tr>
            <tr><td><code>4H LL</code></td><td>JUN</td><td>H gives address bits 11–8; LL gives bits 7–0.</td><td>2</td></tr>
            <tr><td><code>5H LL</code></td><td>JMS</td><td>Same 12-bit target format; saves return PC.</td><td>2</td></tr>
            <tr><td><code>6R</code></td><td>INC R</td><td>R is the 4-bit register selector.</td><td>1</td></tr>
            <tr><td><code>7R AA</code></td><td>ISZ</td><td>R selector; next byte is page-local target.</td><td>2</td></tr>
            <tr><td><code>8R / 9R / AR / BR</code></td><td>ADD / SUB / LD / XCH</td><td>R selects index register R0–R15.</td><td>1</td></tr>
            <tr><td><code>CR / DR</code></td><td>BBL / LDM</td><td>OPA is immediate nibble DDDD.</td><td>1</td></tr>
            <tr><td><code>E0–EF</code></td><td>WRM…RD3</td><td>Exact byte selects a RAM, port, status or ROM-I/O operation.</td><td>1</td></tr>
            <tr><td><code>F0–FD</code></td><td>CLB…DCL</td><td>Exact byte selects accumulator, carry, rotate, decimal, key or command action.</td><td>1</td></tr>
          </tbody></table></div>
          <p><b>About the asterisk:</b> the assembler accepts the named conditions <code>TZ</code>, <code>TN</code>, <code>C1</code>, <code>C0</code>, <code>AZ</code> and <code>AN</code>. Other combinations can be written as a numeric mask or OR-combined names. Not every possible byte is a separate instruction; reserved encodings remain reserved.</p>
          <p>Use the live byte decoder in Chapter 4 and the searchable 46-entry reference in Chapter 5 while reading this map. The instruction reference lists the exact format, byte count, clock count, action, flag effect and example for every implemented mnemonic.</p>
        </section>

        <section class="manual-chapter" id="m-conditions">
          <div class="manual-kicker">CHAPTER 15</div><h3>Branches: JCN, ISZ and the external TEST pin.</h3>
          <p><code>JCN</code> reads the condition inputs and either loads the target low byte into the PC or continues after its two-byte instruction. Condition selections are combined as a logical OR; the inversion bit then complements that combined result.</p>
          <div class="manual-table-wrap"><table class="manual-table"><thead><tr><th>Name</th><th>Mask</th><th>Branch when…</th></tr></thead><tbody>
            <tr><td><code>TZ</code></td><td><code>$1</code></td><td>TEST pin is logic 0 / low.</td></tr><tr><td><code>TN</code></td><td><code>$9</code></td><td>TEST pin is logic 1 / high (inverted TEST-low condition).</td></tr><tr><td><code>C1</code></td><td><code>$2</code></td><td>CY equals 1.</td></tr><tr><td><code>C0</code></td><td><code>$A</code></td><td>CY equals 0 (inverted CY=1 condition).</td></tr><tr><td><code>AZ</code></td><td><code>$4</code></td><td>ACC equals zero.</td></tr><tr><td><code>AN</code></td><td><code>$C</code></td><td>ACC is nonzero (inverted ACC-zero condition).</td></tr></tbody></table></div>
          <p>For example, <code>JCN AZ, ZERO</code> branches when ACC is zero. <code>JCN AN, LOOP</code> loops while ACC is nonzero. TEST is an external input pin, not a CPU register you load with <code>LDM</code>.</p>
          ${codeBlock(EXAMPLES.test)}
          <button class="btn btn-outline" data-manual-example="test">Load TEST-pin experiment ↗</button>
          <h4>JCN compared with ISZ</h4>
          <p><code>JCN</code> tests TEST/CY/ACC conditions. <code>ISZ Rn, LABEL</code> increments Rn modulo 16, then branches if the new register value is not zero. When it wraps from F to 0, it falls through. Neither instruction changes ACC or CY.</p>
          ${codeBlock(EXAMPLES.isz)}
          <button class="btn btn-outline" data-manual-example="isz">Load ISZ counter experiment ↗</button>
          <div class="manual-note"><b>Page-local targets:</b> JCN and ISZ carry only an 8-bit target. They operate within the current 256-byte ROM page, subject to the documented end-of-page transition exception. JUN and JMS carry a full 12-bit address.</div>
        </section>

        <section class="manual-chapter" id="m-arithmetic">
          <div class="manual-kicker">CHAPTER 16</div><h3>Arithmetic is 4-bit arithmetic plus CY.</h3>
          <h4>ADD: carry flows into the next digit</h4>
          <p>The CPU evaluates <code>ACC + R + CY</code>. ACC receives the low four bits; CY becomes the carry-out. For a 4-bit sum 9 + 9 = 18 decimal, ACC=$2 and CY=1. <code>TCC</code> transfers that carry into ACC and clears CY, so the two nibbles can be saved as an 8-bit result.</p>
          <h4>SUB: the input and output meanings are intentionally different</h4>
          <p>SUB uses ones-complement addition. This emulator implements the documented relation <code>ACC + (~R) + (1 − CY)</code> across a four-bit result. Before an independent subtraction, execute <code>CLC</code>: input CY=0 means no borrow-in. After SUB, output CY=1 means no borrow-out and CY=0 means a borrow-out. When chaining multiple nibbles, execute <code>CMC</code> between digit operations because the outgoing no-borrow indicator must be complemented into the next digit's borrow-in convention.</p>
          ${codeBlock(`; Compute $23 - $08 = $1B using two nibble subtractions.
; First load A high/low into R0:R1 and B high/low into R2:R3.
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
        SUB R3
        XCH R8          ; low result B
        CMC             ; complement no-borrow into next borrow-in
        LD R0
        SUB R2
        XCH R9          ; high result 1
DONE:   JUN DONE`)}
          <div class="manual-warning"><b>Common mistake:</b> don't interpret CY the same way on both sides of SUB. Input CY=1 requests a borrow-in. Output CY=1 reports no borrow-out. That inverse convention is why multi-nibble subtraction uses CMC between stages.</div>
          <h4>BCD: decimal digits in nibbles</h4>
          <p>Packed BCD stores one decimal digit (0–9) in each 4-bit nibble. Binary 8 + 7 produces hex F, which is not a valid single BCD digit. <code>DAA</code> adds six when ACC is above 9 or carry is set. For 8+7, the corrected low digit is 5 and CY carries 1 into the next decimal digit. <code>TCC</code> transfers that carry into ACC.</p>
          ${codeBlock(EXAMPLES.bcd)}
          <button class="btn btn-outline" data-manual-example="bcd">Load BCD / DAA example ↗</button>
          <h4>Other arithmetic/bit instructions</h4>
          <p><code>CLB</code> clears ACC and CY; <code>CLC</code>/<code>STC</code> clear/set CY; <code>CMC</code> flips CY; <code>IAC</code>/<code>DAC</code> increment/decrement ACC; <code>CMA</code> complements its four bits; <code>RAL</code>/<code>RAR</code> rotate the four ACC bits through CY. <code>KBP</code> converts one-hot key data to a binary code, and <code>TCS</code> prepares the decimal subtraction constant 9 or 10 from CY.</p>
        </section>

        <section class="manual-chapter" id="m-subroutines">
          <div class="manual-kicker">CHAPTER 17</div><h3>Build structure with loops, tables and subroutines.</h3>
          <h4>Subroutines: JMS and BBL</h4>
          <p><code>JMS LABEL</code> saves the address of the next instruction and jumps to LABEL. <code>BBL d</code> restores the saved address and loads immediate nibble d into ACC. The hardware provides three return-address levels. This is a tiny hardware stack, not a general-purpose memory stack.</p>
          ${codeBlock(EXAMPLES.subroutine)}
          <button class="btn btn-outline" data-manual-example="subroutine">Load JMS / BBL example ↗</button>
          <h4>Counter loop: INC versus ISZ</h4>
          <p><code>INC Rn</code> increments a register and continues. <code>ISZ Rn, LABEL</code> increments and conditionally branches, making it useful for short loops. To count a fixed number of times with ISZ, initialise the register to the two's-complement distance from zero: for three iterations, start at D, then ISZ produces E, F, 0; the third execution falls through.</p>
          <h4>ROM lookup: FIM, FIN and JIN</h4>
          <p><code>FIM P0, $10</code> places $10 in R0:R1. <code>FIN P1</code> uses P0 as an indirect address in the current 256-byte ROM page and loads that ROM byte into P1. It is one opcode byte but needs the second memory cycle for the lookup. <code>JIN P1</code> instead uses a pair as the low eight bits of the PC; it changes control flow rather than reading a table byte.</p>
          ${codeBlock(EXAMPLES.fin)}
          <button class="btn btn-outline" data-manual-example="fin">Load FIN lookup example ↗</button>
        </section>

        <section class="manual-chapter" id="m-memory-detail">
          <div class="manual-kicker">CHAPTER 18</div><h3>Understand program ROM, data RAM and I/O chips.</h3>
          <div class="manual-chip-grid">
            <article><div class="manual-chip-id">4001</div><b>Program ROM + port</b><p>One 256 × 8-bit mask-programmed ROM and four I/O lines. ROM selection is part of the address/control exchange; RDR/WRR access the selected chip's port.</p></article>
            <article><div class="manual-chip-id">4002</div><b>Data RAM + port</b><p>Each 4002 stores 320 bits as four registers × twenty 4-bit characters: sixteen main-memory nibbles and four status nibbles per register. It also has a four-bit output port.</p></article>
            <article><div class="manual-chip-id">4003</div><b>Serial I/O expander</b><p>A 10-bit serial-in shift register with parallel outputs and serial cascade output. Firmware can clock data through it to control more external lines.</p></article>
            <article><div class="manual-chip-id">4004</div><b>CPU</b><p>Issues the address/control protocol and executes the program. It is not a bus-master in the modern 8/16/32-bit parallel-bus sense: the four data lines are multiplexed across phases.</p></article>
          </div>
          <h4>How a RAM access is selected</h4>
          <ol class="manual-steps"><li><b>Choose the RAM command line.</b><span>Load a command code into ACC and execute DCL. In the base MCS-4 organization, CM-RAM selects the RAM chip/bank group.</span></li><li><b>Prepare the address pair.</b><span>FIM loads an 8-bit selection/address into an even/odd index-register pair.</span></li><li><b>Send the selection.</b><span>SRC transfers the pair to the external ROM/RAM address interface. This selection remains active until another SRC.</span></li><li><b>Perform the transfer.</b><span>RDM reads a main nibble; WRM writes one; RD0–RD3 and WR0–WR3 read/write status nibbles; ADM/SBM perform arithmetic with the selected RAM character.</span></li></ol>
          <p>The 4001's ROM stores instruction bytes and constant tables; the 4002 stores working data/status; the 4003 expands serial control into parallel peripheral lines. A design can contain multiple chips of a type, subject to the MCS-4 address/control scheme. See the bundled MCS-4 schematics for the actual published circuit drawings.</p>
        </section>

        <section class="manual-chapter" id="m-labs">
          <div class="manual-kicker">CHAPTER 19</div><h3>Guided labs: learn by changing one thing at a time.</h3>
          <p>Each lab can be loaded into Emulator Studio. Assemble first, then use Step and watch the state. Do not jump straight to Run until you can predict the next register change.</p>
          <div class="manual-lab-list">
            <article><b>Lab 1 — Move a nibble</b><p>Load <code>LDM $A</code>, <code>XCH R4</code>, <code>LD R4</code>. Predict ACC and R4 after each instruction. Observe that XCH swaps, while LD copies.</p><button class="btn btn-outline" data-manual-example="move">Load Lab 1 ↗</button></article>
            <article><b>Lab 2 — Add with carry</b><p>Set R0=9 and R1=9. Run the addition routine. Expect R8=$2 and R9=$1. Explain how TCC moves the carry into the high result nibble.</p><button class="btn btn-outline" data-manual-example="add">Load Lab 2 ↗</button></article>
            <article><b>Lab 3 — Branch on zero</b><p>Use AZ and change the LDM value from 0 to 1. Predict whether the target is taken, then compare PC after the JCN instruction.</p><button class="btn btn-outline" data-manual-example="branch">Load Lab 3 ↗</button></article>
            <article><b>Lab 4 — Test a physical-style input</b><p>Load the TEST program. With TEST low, TZ takes the branch. Toggle TEST high and reset/reassemble; the same branch should now fall through.</p><button class="btn btn-outline" data-manual-example="test">Load Lab 4 ↗</button></article>
            <article><b>Lab 5 — Count to zero</b><p>Start R14 at D and single-step ISZ three times. Watch E, F, 0. The third execution falls through because zero means stop.</p><button class="btn btn-outline" data-manual-example="isz">Load Lab 5 ↗</button></article>
            <article><b>Lab 6 — Read a ROM table</b><p>FIN reads the byte at $010 into P1. Expand the pair panel and check R2=$A, R3=$B. Change the DB byte and reassemble.</p><button class="btn btn-outline" data-manual-example="fin">Load Lab 6 ↗</button></article>
            <article><b>Lab 7 — Call a subroutine</b><p>Step over JMS, inspect the stack, execute the routine, and step over BBL. PC should return to the instruction after JMS.</p><button class="btn btn-outline" data-manual-example="subroutine">Load Lab 7 ↗</button></article>
            <article><b>Lab 8 — Decimal correction</b><p>Run 8+7 with DAA. Compare the raw binary nibble F with the corrected BCD result 15 (high nibble 1, low nibble 5).</p><button class="btn btn-outline" data-manual-example="bcd">Load Lab 8 ↗</button></article>
            <article><b>Lab 9 — Build the four-function calculator</b><p>Start with addition, then compare subtraction's borrow/sign handling, multiplication's repeated-add loop and division's repeated-subtract loop. Change R0 and R1 values.</p><button class="btn btn-outline" data-manual-example="calc-multiply">Load calculator multiply ↗</button></article>
          </div>
          <div class="manual-note"><b>Suggested challenge:</b> write a routine that adds two packed-BCD digits and stores the result in adjacent registers. Then extend it to add two two-digit BCD numbers, carefully handling CY and DAA at each digit.</div>
        </section>

        <section class="manual-chapter" id="m-codebase">
          <div class="manual-kicker">CHAPTER 20</div><h3>How the TypeScript project turns mnemonics into running hardware state.</h3>
          <h4>There are three separate “instruction lists”</h4>
          <div class="manual-idea-grid">
            <article><b>1. Silicon decoder</b><span>Fixed transistor logic in the real 4004. It recognizes binary OPR/OPA patterns and produces control signals. It cannot be edited after fabrication.</span></article>
            <article><b>2. Assembler encoder</b><span>TypeScript logic in <code>assembler.ts</code>. It maps text such as <code>ADD R3</code> to byte $83. It must encode exactly the existing hardware instruction set.</span></article>
            <article><b>3. Reference catalogue</b><span><code>instruction-reference.ts</code> supplies human explanations, formats and examples to the Manual UI. Adding an entry here alone does not make a new instruction execute.</span></article>
          </div>
          <h4>Assembly pipeline: source → symbol table → bytes</h4>
          <ol class="manual-steps"><li><b>Tokenize each line.</b><span>Remove semicolon comments; detect an optional LABEL:; read the mnemonic and comma-separated operands.</span></li><li><b>Pass one: assign addresses.</b><span>ORG changes the location counter; DB reserves raw bytes; each instruction's length is determined; labels are recorded at the current address.</span></li><li><b>Pass two: encode.</b><span>Resolve label operands and validate register, pair, immediate, condition and address ranges. Emit the real opcode bytes into a 4 KB image.</span></li><li><b>Load ROM.</b><span>The CPU receives the assembled bytes and a set of occupied addresses. The PC starts at zero after reset in this lab.</span></li><li><b>Fetch/decode/execute.</b><span><code>processor.ts</code> reads the opcode byte, identifies the family by high nibble or exact byte, reads any second byte, and updates CPU state.</span></li><li><b>Publish a trace.</b><span>The CPU records mnemonic, address, bytes, next PC, ACC, CY, changed register, cycle count and symbolic bus phases for the UI.</span></li></ol>
          <h4>How to add or change an instruction in this codebase</h4>
          <p>First ask whether it is a real 4004 instruction. A new description belongs in <code>instruction-reference.ts</code>; a new encoder belongs in <code>assembler.ts</code>; execution behavior belongs in <code>processor.ts</code>; tests belong in <code>tests/core.smoke.ts</code>. Update a sample in <code>examples.ts</code> and the manual sample browser too. Keep all five in agreement.</p>
          <div class="manual-warning"><b>Do not invent a new silicon opcode.</b> The physical 4004 has a fixed instruction repertoire. You may add an emulator-only teaching pseudo-op, macro or directive, but label it as an extension and do not encode it as if the 4004 understood it.</div>
          <h4>What is not an instruction?</h4>
          <p><code>ORG</code>, <code>DB</code> and <code>END</code> are assembler directives. Labels are names for addresses. Comments are ignored. <code>Step</code>, <code>Back</code>, <code>Run</code> and the UI calculator buttons are debugger/front-end controls. None of these occupy a real 4004 opcode slot.</p>
          <div class="manual-files"><div><code>src/core/assembler.ts</code><span>Parser, first/second assembly pass, symbol resolution and opcode encoding.</span></div><div><code>src/core/processor.ts</code><span>Instruction fetch, decoder branches, data transfers, ALU, PC/stack and virtual I/O state.</span></div><div><code>src/core/types.ts</code><span>Shared TypeScript contracts for records, snapshots and trace entries.</span></div><div><code>src/data/instruction-reference.ts</code><span>All 46 documented mnemonics: encoding, byte/time, operation, flags and examples.</span></div><div><code>src/data/examples.ts</code><span>Working source programs used by Studio and tutorial labs.</span></div><div><code>src/ui/app.ts</code><span>Studio controls, assemble/run/step/back, register presets and calculator workflow.</span></div><div><code>src/ui/manual.ts</code><span>This interactive course, byte decoder and searchable instruction browser.</span></div><div><code>src/core/busicom.ts</code><span>Source-calibrated Busicom behavioral model, kept distinct from CPU ROM execution.</span></div></div>
          <h4>Check your project after editing</h4>
          ${codeBlock(`npm run typecheck
npm test
npm run build`)}
          <p>Typecheck catches TypeScript errors; tests run CPU/assembler/peripheral behavior; build produces the browser-ready output in <code>dist/</code>. The project ships the four SVG schematics in <code>public/schematics/vector/</code>, so no generator or source-image download is needed.</p>
        </section>

        <section class="manual-chapter" id="m-busicom">
          <div class="manual-kicker">CHAPTER 21</div><h3>How the MCS-4 chips worked together in the Busicom 141-PF.</h3>
          <p>The Busicom 141-PF is described by its research source as a printing adding machine: the operator sees entered digits on paper after pressing an operator key. It is a complete application system built around the MCS-4 chips, not a single 4004 chip doing everything.</p>
          <div class="manual-flowline"><span>Keyboard matrix</span><i>→</i><span>4003 shift scan</span><i>→</i><span>4001 ROM ports</span><i>→</i><span>4004 firmware</span><i>↔</i><span>4002 RAM</span><i>→</i><span>Printer 4003s</span></div>
          <p>The 4003 expands serial control into parallel keyboard/printer signals. 4001 ROMs store program code and expose I/O ports. The 4004 scans inputs, dispatches arithmetic and controls the system. The 4002 devices hold working digits and firmware status. The printer is driven by a rotating character drum and hammer timing, not a modern pixel display.</p>
          <h4>Try the Busicom panel</h4>
          <ol class="manual-steps"><li><b>Enter a value.</b><span>Use the digit keys to build the first addend.</span></li><li><b>Press an operator.</b><span>The firmware scans the keyboard matrix and prepares the print operation; the paper output is part of the user-visible behavior.</span></li><li><b>Enter the next value and equals.</b><span>Observe the printed line, firmware state, selected ROM/RAM ports and printer drum sequence in the Busicom panel.</span></li><li><b>Inspect the low-level model.</b><span>Open keyboard scan events, ROM port values, 4002 state nibbles, TEST/index signals and 4003 serial data.</span></li></ol>
          <div class="manual-note"><b>Historical and emulator boundary:</b> this lab's Busicom panel is a source-calibrated behavioral teaching model informed by the reconstructed listing. It is not a boot of original mask-ROM binaries on an electrically complete MCS-4 machine.</div>
          <p>Useful source: <a href="https://www.4004.com/busicom/" target="_blank" rel="noopener">4004.com Busicom 141-PF history and firmware</a>. The original site gives the example <code>18 + 42 + =</code> and explains why the printer is central to the interface.</p>
        </section>

        <section class="manual-chapter" id="m-glossary">
          <div class="manual-kicker">CHAPTER 22</div><h3>Glossary and source documents.</h3>
          <div class="manual-glossary"><div><b>ACC</b><span>4-bit accumulator.</span></div><div><b>CY</b><span>Carry/link flip-flop; SUB input is borrow-in while SUB output is no-borrow.</span></div><div><b>OPR / OPA</b><span>Upper operation nibble / lower modifier nibble of an instruction byte.</span></div><div><b>Nibble</b><span>Four bits.</span></div><div><b>Index register</b><span>One of sixteen 4-bit CPU registers R0–R15.</span></div><div><b>Register pair</b><span>Adjacent even/odd registers used as an 8-bit pair P0–P7.</span></div><div><b>ROM page</b><span>256-byte address region selected by the upper four PC bits.</span></div><div><b>SRC</b><span>Send register control/address to the external chips.</span></div><div><b>CM-RAM</b><span>RAM command-line selection signals.</span></div><div><b>BCD</b><span>Binary-coded decimal: each decimal digit occupies a 4-bit nibble.</span></div><div><b>One-hot</b><span>A bit field where exactly one bit is set.</span></div><div><b>Opcode</b><span>The binary bit pattern that identifies an instruction operation/family.</span></div></div>
          <div class="manual-source-links"><a href="https://www.4004.com/mcs4-manual/" target="_blank" rel="noopener"><b>Intel MCS-4 User Manual (1974) — transcription</b><span>Chapters III, VIII, IX and X cover CPU architecture, instruction definitions, programming and examples. The site warns that the OCR transcription is incomplete; use the scanned manual for authoritative tables.</span>↗</a><a href="https://www.4004.com/research/mcs4/" target="_blank" rel="noopener"><b>MCS-4 research, schematics and masks</b><span>Chip family, reverse-engineering methodology, schematic/mask differences and analyzer background.</span>↗</a><a href="https://www.4004.com/busicom/" target="_blank" rel="noopener"><b>Busicom 141-PF history and firmware</b><span>The original printing adding-machine application and reconstructed commented firmware.</span>↗</a><a href="https://www.4004.com/downloads/" target="_blank" rel="noopener"><b>4004.com downloads</b><span>Recreated firmware, MCS-4 users manual, verified schematics and analyzer package.</span>↗</a><a href="https://bitsavers.trailing-edge.com/components/intel/MCS4/MCS-4_Assembly_Language_Programming_Manual_Dec73.pdf" target="_blank" rel="noopener"><b>Intel 4004 Assembly Language Programming Manual (1973)</b><span>Original programmer-focused source: assembly conventions, arithmetic examples and multi-precision borrow handling.</span>↗</a></div>
          <p class="manual-smallprint">Historical descriptions in this guide are paraphrased from Intel's September 1974 MCS-4 Users Manual (Rev. 5) and the 4004.com research/Busicom pages. The online manual is a machine-read transcription and explicitly says it is not fully proofread; check the scanned original for details obscured by OCR. Simulator-specific behavior is labeled separately.</p>
        </section>
      </div>
    </div>`;
}

function decodeByte(value: number): { mnemonic: string; detail: string; format: string } {
  const hi = value >> 4;
  const lo = value & 15;
  const pair = (value >> 1) & 7;
  if (value === 0) return { mnemonic: 'NOP', detail: 'No operation.', format: '0000 0000' };
  if (hi === 1) return { mnemonic: 'JCN', detail: `Condition mask $${lo.toString(16).toUpperCase()}. A second byte follows with the page-local target.`, format: '0001 CCCC' };
  if (hi === 2) return { mnemonic: (lo & 1) ? 'SRC' : 'FIM', detail: `Register pair P${pair}. ${(lo & 1) ? 'One-byte command-address selection.' : 'A second byte follows with the 8-bit immediate pair value.'}`, format: (lo & 1) ? '0010 PPP1' : '0010 PPP0' };
  if (hi === 3) return { mnemonic: (lo & 1) ? 'JIN' : 'FIN', detail: `Register pair P${pair}. ${(lo & 1) ? 'Jump using the pair as the low PC byte.' : 'Indirect ROM table fetch into the pair; one byte but two memory cycles.'}`, format: (lo & 1) ? '0011 PPP1' : '0011 PPP0' };
  if (hi === 4 || hi === 5) return { mnemonic: hi === 4 ? 'JUN' : 'JMS', detail: `The OPA nibble supplies address bits 11–8; a second byte supplies bits 7–0.`, format: hi === 4 ? '0100 AAAA' : '0101 AAAA' };
  if (hi === 6) return { mnemonic: 'INC', detail: `Increment R${lo}.`, format: '0110 RRRR' };
  if (hi === 7) return { mnemonic: 'ISZ', detail: `Increment R${lo}; a second byte contains the branch target used when the result is nonzero.`, format: '0111 RRRR' };
  if (hi === 8) return { mnemonic: 'ADD', detail: `Add R${lo} and CY to ACC.`, format: '1000 RRRR' };
  if (hi === 9) return { mnemonic: 'SUB', detail: `Subtract R${lo} and incoming borrow from ACC. CY=1 after the operation means no borrow.`, format: '1001 RRRR' };
  if (hi === 10) return { mnemonic: 'LD', detail: `Copy R${lo} into ACC.`, format: '1010 RRRR' };
  if (hi === 11) return { mnemonic: 'XCH', detail: `Exchange ACC and R${lo}.`, format: '1011 RRRR' };
  if (hi === 12) return { mnemonic: 'BBL', detail: `Return through the stack and load immediate nibble $${lo.toString(16).toUpperCase()} into ACC.`, format: '1100 DDDD' };
  if (hi === 13) return { mnemonic: 'LDM', detail: `Load immediate nibble $${lo.toString(16).toUpperCase()} into ACC.`, format: '1101 DDDD' };
  const entry = INSTRUCTION_REFERENCE.find((item) => item.opcode === `$${hex2(value)}`);
  if (entry) return { mnemonic: entry.mnemonic, detail: entry.summary, format: entry.format };
  return { mnemonic: 'RESERVED / UNDEFINED', detail: 'This byte is not one of the 46 defined opcodes represented in this reference.', format: `${bin8(value)}` };
}

function initOpcodeDecoder(root: HTMLElement): void {
  const input = root.querySelector<HTMLInputElement>('#manualOpcodeInput');
  const output = root.querySelector<HTMLElement>('#manualOpcodeOutput');
  if (!input || !output) return;
  const update = () => {
    const text = input.value.trim().replace(/^\$|^0x/i, '');
    if (!/^[\da-f]{1,2}$/i.test(text)) { output.innerHTML = '<div class="manual-invalid">Enter one byte as two hexadecimal digits, for example D5 or 00.</div>'; return; }
    const value = Number.parseInt(text, 16);
    const decoded = decodeByte(value);
    output.innerHTML = `<div class="manual-decoded-top"><div><small>DECODED INSTRUCTION FAMILY</small><b>${escapeHTML(decoded.mnemonic)}</b></div><div><small>BYTE</small><b>$${hex2(value)}</b></div></div><div class="manual-decoded-bits"><div><small>BINARY</small><b>${bin8(value)}</b></div><div><small>OPR / HIGH NIBBLE</small><b>${(value >> 4).toString(2).padStart(4, '0')} · $${(value >> 4).toString(16).toUpperCase()}</b></div><div><small>OPA / LOW NIBBLE</small><b>${(value & 15).toString(2).padStart(4, '0')} · $${(value & 15).toString(16).toUpperCase()}</b></div></div><div class="manual-decoded-format"><small>FORMAT</small><code>${escapeHTML(decoded.format)}</code><p>${escapeHTML(decoded.detail)}</p></div>`;
  };
  input.addEventListener('input', update);
  update();
}

function initInstructionBrowser(root: HTMLElement): void {
  const list = root.querySelector<HTMLElement>('#manualInstructionList');
  const detail = root.querySelector<HTMLElement>('#manualInstructionDetail');
  const search = root.querySelector<HTMLInputElement>('#manualInstructionSearch');
  const category = root.querySelector<HTMLSelectElement>('#manualInstructionCategory');
  const count = root.querySelector<HTMLElement>('#manualInstructionCount');
  if (!list || !detail || !search || !category || !count) return;
  let selected = 'NOP';
  const renderDetail = () => {
    const item = INSTRUCTION_REFERENCE.find((entry) => entry.mnemonic === selected) ?? INSTRUCTION_REFERENCE[0];
    detail.innerHTML = `<div class="manual-instr-head"><div><small>${escapeHTML(item.category)}</small><h4>${escapeHTML(item.mnemonic)}</h4></div><div class="manual-opcode-pill">${escapeHTML(item.opcode)}</div></div><p class="manual-instr-summary">${escapeHTML(item.summary)}</p><div class="manual-instr-meta"><span><small>ENCODING</small><b>${escapeHTML(item.format)}</b></span><span><small>SIZE</small><b>${item.bytes} BYTE${item.bytes === 1 ? '' : 'S'}</b></span><span><small>TIME</small><b>${item.clocks} CLOCKS</b></span></div><h5>What the processor does</h5><p>${escapeHTML(item.operation)}</p><h5>Accumulator / carry behavior</h5><p>${escapeHTML(item.flags)}</p>${item.notes ? `<div class="manual-note"><b>Important note</b><span>${escapeHTML(item.notes)}</span></div>` : ''}<h5>Example</h5><pre class="manual-code"><code>${escapeHTML(item.example)}</code></pre><button class="btn btn-primary manual-load-instruction" data-instruction-example="${escapeHTML(item.mnemonic)}">Load a small test in Studio ↗</button>`;
    const load = detail.querySelector<HTMLButtonElement>('[data-instruction-example]');
    load?.addEventListener('click', () => {
      const samples: Record<string, string> = {
        NOP: '        NOP\nDONE:   JUN DONE', JCN: '        LDM 0\n        JCN AZ, TAKEN\n        LDM 1\n        JUN DONE\nTAKEN:  LDM 2\nDONE:   JUN DONE',
        FIM: '        FIM P2, $A7\nDONE:   JUN DONE', SRC: '        FIM P0, $00\n        SRC P0\nDONE:   JUN DONE', FIN: '        FIM P0, $10\n        FIN P1\nDONE:   JUN DONE\n        ORG $010\n        DB $AB',
        JIN: '        FIM P0, $03\n        JIN P0\nDONE:   JUN DONE', JUN: '        JUN DEST\nDEST:   JUN DEST', JMS: '        JMS SUB\nDONE:   JUN DONE\nSUB:    LDM 5\n        BBL 0',
        INC: '        LDM 4\n        XCH R3\n        INC R3\nDONE:   JUN DONE', ISZ: '        LDM 6\n        XCH R4\nLOOP:   ISZ R4, LOOP\nDONE:   JUN DONE', ADD: '        LDM 4\n        XCH R0\n        LDM 3\n        XCH R1\n        CLC\n        LD R0\n        ADD R1\nDONE:   JUN DONE',
        SUB: '        LDM 8\n        XCH R0\n        LDM 3\n        XCH R1\n        CLC\n        LD R0\n        SUB R1\nDONE:   JUN DONE', LD: '        LDM 7\n        XCH R4\n        LD R4\nDONE:   JUN DONE', XCH: '        LDM 7\n        XCH R4\nDONE:   JUN DONE',
        BBL: '        JMS SUB\nDONE:   JUN DONE\nSUB:    BBL 6', LDM: '        LDM $A\nDONE:   JUN DONE',
      };
      const code = samples[item.mnemonic] ?? `${item.example}\nDONE:   JUN DONE`;
      sendToStudio(code);
    });
  };
  const renderList = () => {
    const query = search.value.trim().toLowerCase();
    const group = category.value;
    const filtered = INSTRUCTION_REFERENCE.filter((item) => (group === 'all' || item.category === group) && (!query || [item.mnemonic, item.summary, item.operation, item.flags, item.opcode].join(' ').toLowerCase().includes(query)));
    count.textContent = `${filtered.length} / ${INSTRUCTION_REFERENCE.length}`;
    list.innerHTML = filtered.map((item) => `<button type="button" class="manual-instr-item ${selected === item.mnemonic ? 'active' : ''}" data-instruction="${escapeHTML(item.mnemonic)}"><b>${escapeHTML(item.mnemonic)}</b><span>${escapeHTML(item.summary)}</span><small>${escapeHTML(item.opcode)} · ${item.bytes}B · ${item.clocks} clk</small></button>`).join('') || '<div class="manual-no-results">No instructions match that search.</div>';
    list.querySelectorAll<HTMLButtonElement>('[data-instruction]').forEach((button) => button.addEventListener('click', () => { selected = button.dataset.instruction || 'NOP'; renderList(); renderDetail(); }));
    if (filtered.length && !filtered.some((item) => item.mnemonic === selected)) { selected = filtered[0].mnemonic; renderDetail(); }
  };
  search.addEventListener('input', renderList);
  category.addEventListener('change', renderList);
  renderList(); renderDetail();
}

export function initManual(): void {
  const mount = document.querySelector<HTMLElement>('#manualMount');
  if (!mount) return;
  mount.innerHTML = renderManual();
  initOpcodeDecoder(mount);
  initInstructionBrowser(mount);
  mount.querySelectorAll<HTMLButtonElement>('[data-manual-example]').forEach((button) => {
    button.addEventListener('click', () => {
      const key = button.dataset.manualExample || 'add';
      const source = key === 'calc-subtract' ? CALC_PROGRAMS.subtract
        : key === 'calc-multiply' ? CALC_PROGRAMS.multiply
        : key === 'calc-divide' ? CALC_PROGRAMS.divide
        : key in CALC_PROGRAMS ? CALC_PROGRAMS[key]
        : key in EXAMPLES ? EXAMPLES[key]
        : EXAMPLES.add;
      sendToStudio(source);
    });
  });
}
