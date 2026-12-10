// Records the English each translated text of a language was made from, in data/texts/sources/<language>.json.
// Run it once the translations match the English as it is now; check-ids then warns about every translated text
// whose English changes afterwards, on every run, until the translation is updated and recorded again.
// Without a language it records every language in data/texts.
//
//   npm run sync-texts -- ru
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { textSources } from './ids';

const root = fileURLToPath(new URL('..', import.meta.url));
const textsDir = `${root}data/texts`;
const languages = process.argv.length > 2
    ? process.argv.slice(2)
    : (existsSync(textsDir) ? readdirSync(textsDir) : []).filter(file => file.endsWith('.json')).map(file => file.slice(0, -'.json'.length));

const algorithm = JSON.parse(readFileSync(`${root}data/algorithm.json`, 'utf8'));
mkdirSync(`${textsDir}/sources`, { recursive: true });
for (const language of languages) {
    const texts = JSON.parse(readFileSync(`${textsDir}/${language}.json`, 'utf8'));
    writeFileSync(`${textsDir}/sources/${language}.json`, `${JSON.stringify(textSources(algorithm, texts), null, 2)}\n`);
    console.log(`Recorded the English of data/texts/${language}.json in data/texts/sources/${language}.json`);
}
