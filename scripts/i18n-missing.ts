/**
 * Liste les textes passés à tr() (et les title/subtitle de PageHeader) sans traduction EN ou AR.
 * Usage : npx tsx scripts/i18n-missing.ts src/pages/MaPage.tsx [...]
 */
import { readFileSync } from 'node:fs';
import { translateText } from '../src/i18n';

const missing = new Set<string>();
for (const file of process.argv.slice(2)) {
  const source = readFileSync(file, 'utf8');
  const patterns = [/\btr\(\s*'([^'\n]*)'\s*\)/g, /\btr\(\s*"([^"\n]*)"\s*\)/g, /\b(?:title|subtitle)="([^"]+)"/g];
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) {
      const text = match[1];
      if (translateText(text, 'en') === text || translateText(text, 'ar') === text) missing.add(text);
    }
  }
}
for (const text of missing) console.log(text);
