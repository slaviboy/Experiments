import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const expected = [
  ['4001', 2864, 1360],
  ['4002', 3250, 2760],
  ['4003', 1064, 740],
  ['4004', 3250, 4020],
];

for (const [id, width, height] of expected) {
  const relative = `public/schematics/vector/intel-${id}-schematic.svg`;
  const filename = path.join(root, relative);
  const [svg, info] = await Promise.all([readFile(filename, 'utf8'), stat(filename)]);
  if (!svg.startsWith('<?xml') || !svg.includes('<svg ') || !svg.includes(`viewBox="0 0 ${width} ${height}"`)) {
    throw new Error(`${relative} is missing a valid SVG root or expected viewBox ${width} × ${height}`);
  }
  if (/<image\b/i.test(svg) || /data:image\//i.test(svg)) {
    throw new Error(`${relative} contains embedded raster image data; expected native SVG geometry`);
  }
  if (!/<(?:line|rect|path|circle)\b/.test(svg)) {
    throw new Error(`${relative} contains no expected vector geometry elements`);
  }
  console.log(`✓ ${id}: ${width} × ${height} SVG · ${(info.size / 1024).toFixed(1)} KiB · vector geometry only`);
}

console.log('\n4 bundled MCS-4 SVG schematics verified.');
