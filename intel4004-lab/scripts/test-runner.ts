import { runCoreSmokeTests } from '../tests/core.smoke.ts';

const results = runCoreSmokeTests();
for (const result of results) console.log(`✓ ${result}`);
console.log(`\n${results.length} smoke tests passed.`);
