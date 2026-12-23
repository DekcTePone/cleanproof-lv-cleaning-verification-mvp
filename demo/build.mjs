// Builds demo/index.html from src.html by embedding the PDF fonts.
// Usage: node demo/build.mjs [address where the demo is hosted, used in its QR codes]
import { readFileSync, writeFileSync } from 'node:fs';

const here = (file) => new URL(file, import.meta.url);
const font = (file) => readFileSync(here(`fonts/${file}`)).toString('base64');
const values = {
  '%%R%%': font('SofiaSans-Regular-subset.ttf'),
  '%%B%%': font('SofiaSans-Bold-subset.ttf'),
  '%%URL%%': process.argv[2] ?? 'https://example.com/',
};

let html = readFileSync(here('src.html'), 'utf8');
for (const [mark, value] of Object.entries(values)) html = html.replaceAll(mark, () => value);
writeFileSync(here('index.html'), html);
console.log('Built demo/index.html');
