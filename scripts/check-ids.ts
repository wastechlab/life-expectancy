// Compares the question and option ids in data/algorithm.json with the same file at a base git ref (the target
// branch of a pull request) and fails when an id is gone without a new major version, or a BMI option id has
// the wrong shape. It also checks each language in data/texts against the algorithm: it fails on texts for ids
// the algorithm does not have, and warns about texts that show in English and about translations of English
// that changed since the base. Without a base ref it checks the BMI ids and the languages alone.
//
//   npm run check-ids -- origin/main
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { idProblems, textsProblems, type Release } from './ids';

const root = fileURLToPath(new URL('..', import.meta.url));
const baseRef = process.argv[2];

function readRelease(read: (path: string) => string, textFiles: string[]): Release {
    return {
        algorithm: JSON.parse(read('data/algorithm.json')),
        version: JSON.parse(read('package.json')).version,
        texts: Object.fromEntries(textFiles
            .filter(file => file.endsWith('.json'))
            .map(file => [file.slice(0, -'.json'.length), JSON.parse(read(`data/texts/${file}`))])),
    };
}

function baseRelease(): Release | null {
    if (!baseRef) {
        return null;
    }
    // A ref that does not resolve is a broken setup, such as a shallow checkout, and must not pass as "no base".
    execFileSync('git', ['rev-parse', '--verify', '--quiet', `${baseRef}^{commit}`], { cwd: root, stdio: 'ignore' });
    const git = (...args: string[]): string => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    let textFiles: string[] = [];
    try {
        textFiles = git('ls-tree', '--name-only', `${baseRef}:data/texts`).split('\n').filter(Boolean);
    } catch {
        // The base predates the languages, so no translation there can have fallen behind.
    }
    try {
        return readRelease(path => git('show', `${baseRef}:${path}`), textFiles);
    } catch {
        // The base predates the algorithm file, as on the very first pull request; there is nothing to keep.
        console.log(`No data/algorithm.json at ${baseRef}; only the BMI ids and the languages are checked.`);
        return null;
    }
}

const base = baseRelease();
const head = readRelease(path => readFileSync(`${root}${path}`, 'utf8'), readdirSync(`${root}data/texts`));
const texts = textsProblems(base, head);
const problems = [...idProblems(base, head), ...texts.errors];
for (const problem of problems) {
    console.error(problem);
}
// GitHub shows a workflow command such as ::warning:: as an annotation on the pull request, where it is seen.
for (const warning of texts.warnings) {
    console.log(process.env.GITHUB_ACTIONS ? `::warning::${warning}` : `Warning: ${warning}`);
}
process.exitCode = problems.length > 0 ? 1 : 0;
