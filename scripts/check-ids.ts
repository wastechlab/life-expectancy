// Compares the question and option ids in data/algorithm.json with the same file at a base git ref (the target
// branch of a pull request) and fails when an id is gone without a new major version, or a BMI option id has
// the wrong shape. It also checks each language in data/texts against the algorithm: it fails on texts for ids
// the algorithm does not have and on a language gone without a new major version, and it warns about texts that
// show in English and about translations whose English changed since it was recorded (npm run sync-texts).
// Without a base ref it checks the BMI ids and the languages alone.
//
//   npm run check-ids -- origin/main
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { idProblems, textsProblems, type Release } from './ids';

const root = fileURLToPath(new URL('..', import.meta.url));
const baseRef = process.argv[2];

/** The language files of a directory listing, such as "ru.json" for "ru". */
const languagesIn = (names: string[]): string[] => names.filter(name => name.endsWith('.json')).map(name => name.slice(0, -'.json'.length));

interface Tree {
    read(path: string): string;
    /** The file names in a directory, or none when there is no such directory. */
    list(directory: string): string[];
}

function readRelease(tree: Tree): Release {
    const json = (path: string) => JSON.parse(tree.read(path));
    return {
        algorithm: json('data/algorithm.json'),
        version: json('package.json').version,
        texts: Object.fromEntries(languagesIn(tree.list('data/texts')).map(language => [language, json(`data/texts/${language}.json`)])),
        sources: Object.fromEntries(languagesIn(tree.list('data/texts/sources'))
            .map(language => [language, json(`data/texts/sources/${language}.json`)])),
    };
}

function baseRelease(): Release | null {
    if (!baseRef) {
        return null;
    }
    // A ref that does not resolve is a broken setup, such as a shallow checkout, and must not pass as "no base".
    execFileSync('git', ['rev-parse', '--verify', '--quiet', `${baseRef}^{commit}`], { cwd: root, stdio: 'ignore' });
    const git = (...args: string[]): string => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
    // ls-tree with a path lists what is there and nothing, without an error, for a path the base does not have.
    const list = (directory: string): string[] => git('ls-tree', '--name-only', baseRef, '--', `${directory}/`)
        .split('\n').filter(Boolean).map(path => path.slice(directory.length + 1));
    if (git('ls-tree', '--name-only', baseRef, '--', 'data/algorithm.json').trim() === '') {
        // The base predates the algorithm file, as on the very first pull request; there is nothing to keep.
        console.log(`No data/algorithm.json at ${baseRef}; only the BMI ids and the languages are checked.`);
        return null;
    }
    // Anything else that goes wrong reading the base fails the check rather than skipping it.
    return readRelease({ read: path => git('show', `${baseRef}:${path}`), list });
}

const head = readRelease({
    read: path => readFileSync(`${root}${path}`, 'utf8'),
    list: directory => existsSync(`${root}${directory}`) ? readdirSync(`${root}${directory}`) : [],
});
const base = baseRelease();
const texts = textsProblems(base, head);
const problems = [...idProblems(base, head), ...texts.errors];
for (const problem of problems) {
    console.error(problem);
}
// GitHub shows a ::warning:: workflow command as an annotation on the pull request, where it is seen. Its data
// escapes %, CR and LF.
const annotation = (message: string): string => message.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
for (const warning of texts.warnings) {
    console.log(process.env.GITHUB_ACTIONS ? `::warning::${annotation(warning)}` : `Warning: ${warning}`);
}
process.exitCode = problems.length > 0 ? 1 : 0;
