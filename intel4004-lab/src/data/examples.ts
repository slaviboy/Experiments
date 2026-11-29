/** Small programs used by the tutorial, studio and calculator. */
export const EXAMPLES: Record<string, string> = {
    add: `; Add two 4-bit values. Result: R9:R8\n; Change the starting R0/R1 values in the CPU panel.\n        LD  R0\n        ADD R1\n        XCH R8\n        TCC\n        XCH R9\nDONE:   JUN DONE`,
    count: `; Count R0 down from 5 to zero.\n        LDM 5\n        XCH R0\nLOOP:   LD  R0\n        DAC\n        XCH R0\n        LD  R0\n        JCN AN, LOOP\nDONE:   JUN DONE`,
    mul: `; Multiply R0 by R1 using repeated addition.\n; R8 = low nibble, R9 = high nibble.\n        LDM 0\n        XCH R8\n        LDM 0\n        XCH R9\n        LD  R1\n        XCH R10\n        LD  R10\n        JCN AZ, DONE\nLOOP:   CLC\n        LD  R8\n        ADD R0\n        XCH R8\n        TCC\n        ADD R9\n        XCH R9\n        LD  R10\n        DAC\n        XCH R10\n        LD  R10\n        JCN AN, LOOP\nDONE:   JUN DONE`,
    div: `; Integer division: quotient R8, remainder R9.\n; Repeatedly subtract R1 from R9.\n        LDM 0\n        XCH R8\n        LD  R0\n        XCH R9\n        LD  R1\n        JCN AZ, ERR\nLOOP:   LD  R9\n        CLC\n        SUB R1\n        JCN C0, DONE\n        XCH R9\n        INC R8\n        JUN LOOP\nERR:    LDM 1\n        XCH R10\nDONE:   JUN DONE`
     ,ram: `; Select virtual bank 5, write nibble A, then read it back.\n        LDM 5\n        DCL\n        FIM P0, $00\n        SRC P0\n        LDM $A\n        WRM\n        LDM 0\n        RDM\nDONE:   JUN DONE`,
    move: `; Copy a nibble from ACC to R4, then load it back.\n        LDM $A\n        XCH R4\n        LDM 0\n        LD R4\nDONE:   JUN DONE`,
    branch: `; AZ is true because ACC is zero, so this branches to TAKEN.\n        LDM 0\n        JCN AZ, TAKEN\n        LDM 1\n        JUN DONE\nTAKEN:  LDM 2\nDONE:   JUN DONE`,
    test: `; TEST defaults low (0) in the emulator. TZ branches when TEST is low.\n        JCN TZ, TEST_LOW\n        LDM 1\n        JUN DONE\nTEST_LOW: LDM 2\nDONE:   JUN DONE`,
    isz: `; ISZ increments R14, branches while the result is nonzero.\n        LDM $D\n        XCH R14\nLOOP:   ISZ R14, LOOP\nDONE:   JUN DONE`,
    fin: `; Read byte $AB from ROM page 0 address $010 into P1 (R2:R3).\n        FIM P0, $10\n        FIN P1\nDONE:   JUN DONE\n        ORG $010\n        DB $AB,$CD`,
    bcd: `; 8 + 7 = 15 decimal (packed BCD result in R9:R8).\n        LDM 8\n        XCH R0\n        LDM 7\n        CLC\n        ADD R0\n        DAA\n        XCH R8\n        TCC\n        XCH R9\nDONE:   JUN DONE`,
    subroutine: `; Add R0 and R1 in a reusable subroutine. Result R9:R8.\n        JMS ADD_NIBBLES\nDONE:   JUN DONE\nADD_NIBBLES:\n        CLC\n        LD R0\n        ADD R1\n        XCH R8\n        TCC\n        XCH R9\n        BBL 0`
  };
export const CALC_PROGRAMS: Record<string, string> = {
    add: `; 4-bit addition. R8 = low nibble, R9 = carry.\n        LD  R0\n        ADD R1\n        XCH R8\n        TCC\n        XCH R9\nDONE:   JUN DONE`,
    subtract: `; Signed single-digit subtraction.\n; R8 = magnitude, R9 = sign (1 means negative).\n        LD  R0\n        CLC\n        SUB R1\n        XCH R8\n        JCN C1, POS\n        LD  R8\n        CMA\n        IAC\n        XCH R8\n        LDM 1\n        XCH R9\n        JUN DONE\nPOS:    LDM 0\n        XCH R9\nDONE:   JUN DONE`,
    multiply: `; Multiply by repeated addition.\n; R8:R9 = 8-bit result, R10 = loop counter.\n        LDM 0\n        XCH R8\n        LDM 0\n        XCH R9\n        LD  R1\n        XCH R10\n        LD  R10\n        JCN AZ, DONE\nLOOP:   CLC\n        LD  R8\n        ADD R0\n        XCH R8\n        TCC\n        ADD R9\n        XCH R9\n        LD  R10\n        DAC\n        XCH R10\n        LD  R10\n        JCN AN, LOOP\nDONE:   JUN DONE`,
    divide: `; Integer divide by repeated subtraction.\n; R8 = quotient, R9 = remainder.\n        LDM 0\n        XCH R8\n        LD  R0\n        XCH R9\n        LD  R1\n        JCN AZ, ERR\nLOOP:   LD  R9\n        CLC\n        SUB R1\n        JCN C0, DONE\n        XCH R9\n        INC R8\n        JUN LOOP\nERR:    LDM 1\n        XCH R10\nDONE:   JUN DONE`
  };
