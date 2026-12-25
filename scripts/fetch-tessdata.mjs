// Downloads Tesseract language data into resources/tessdata for offline OCR.
//
//   npm run fetch:lang            # downloads chi_sim + eng
//   npm run fetch:lang -- deu fra # downloads German + French
//
// Source: tesseract-ocr/tessdata_fast (smaller, recommended for screenshots).
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, '..', 'resources', 'tessdata');
const langs = process.argv.slice(2).filter((a) => !a.startsWith('-'));
if (langs.length === 0) langs.push('chi_sim', 'eng');

const urlsFor = (lang) => [
  `https://cdn.jsdelivr.net/gh/tesseract-ocr/tessdata_fast@main/${lang}.traineddata`,
  `https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/main/${lang}.traineddata`,
];

await mkdir(outDir, { recursive: true });

for (const lang of langs) {
  const dest = join(outDir, `${lang}.traineddata`);
  if (existsSync(dest)) {
    console.log(`✓ ${lang}.traineddata already present — skipping`);
    continue;
  }
  process.stdout.write(`Downloading ${lang}.traineddata … `);
  let buffer;
  const errors = [];
  for (const url of urlsFor(lang)) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      if (!res.ok) {
        errors.push(`${new URL(url).host}: HTTP ${res.status}`);
        continue;
      }
      const candidate = Buffer.from(await res.arrayBuffer());
      if (candidate.length < 100_000) {
        errors.push(`${new URL(url).host}: response was too small to be traineddata`);
        continue;
      }
      buffer = candidate;
      break;
    } catch (error) {
      errors.push(`${new URL(url).host}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  if (!buffer) {
    console.error(`FAILED. Check the language code and network. ${errors.join('; ')}`);
    process.exitCode = 1;
    continue;
  }
  const temp = `${dest}.tmp`;
  await writeFile(temp, buffer);
  await rename(temp, dest);
  console.log(`done (${(buffer.length / 1_048_576).toFixed(1)} MB)`);
}

console.log(`\nLanguage data is in ${outDir}`);
console.log('It will be seeded into the OCR cache on next app start — fully offline.');
