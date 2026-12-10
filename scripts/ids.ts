import type { Algorithm, AlgorithmTexts } from '../src/types';

const BMI_QUESTION_ID = 'bmiControl';
/** "<25", "28" or "44>": the BMI answer is matched to a measured index by the number in its id. */
const BMI_OPTION_ID = /^(<\d+(\.\d+)?|\d+(\.\d+)?|\d+(\.\d+)?>)$/;
/** A text with no letter, such as a BMI option's "<25", reads the same in every language. */
const LETTER = /\p{L}/u;

export interface Release {
    algorithm: Algorithm;
    version: string;
    /** Language → the texts of data/texts/<language>.json. */
    texts: Record<string, AlgorithmTexts>;
    /** Language → the English its texts were translated from, data/texts/sources/<language>.json; see `textSources`. */
    sources: Record<string, Record<string, string>>;
}

function major(version: string): number {
    return Number(version.split('.')[0]);
}

/**
 * What stops a change to the algorithm from merging. Saved answers are stored by question and option id, so an id
 * that disappears breaks every answer stored with it: removing or renaming one is a breaking change and needs a
 * new major version. `base` is `null` when there is nothing to compare with yet.
 */
export function idProblems(base: Release | null, head: Release): string[] {
    const problems: string[] = [];

    const bmiQuestion = head.algorithm.questions.find(question => question.id === BMI_QUESTION_ID);
    for (const option of bmiQuestion?.options ?? []) {
        if (!BMI_OPTION_ID.test(option.id)) {
            problems.push(`BMI option id "${option.id}" is not a number, "<number" or "number>"`);
        }
    }

    if (base === null || major(head.version) > major(base.version)) {
        return problems;
    }

    for (const question of base.algorithm.questions) {
        const kept = head.algorithm.questions.find(item => item.id === question.id);
        if (!kept) {
            problems.push(`Question "${question.id}" was removed or renamed without a new major version`);
            continue;
        }
        for (const option of question.options) {
            if (!kept.options.some(item => item.id === option.id)) {
                problems.push(`Option "${option.id}" of "${question.id}" was removed or renamed without a new major version`);
            }
        }
    }

    return problems;
}

const optionPath = (questionId: string, optionId: string): string => `${questionId}.options[${JSON.stringify(optionId)}]`;

/** Every text of the algorithm, by a path such as `stressControl.overview[1].body` or `stressControl.options["Low"]`. */
export function englishTexts(algorithm: Algorithm): Map<string, string> {
    const texts = new Map<string, string>();
    for (const question of algorithm.questions) {
        texts.set(`${question.id}.label`, question.label);
        texts.set(`${question.id}.question`, question.question);
        texts.set(`${question.id}.description`, question.description);
        question.overview.forEach((item, index) => {
            texts.set(`${question.id}.overview[${index}].title`, item.title);
            texts.set(`${question.id}.overview[${index}].body`, item.body);
        });
        for (const option of question.options) {
            texts.set(optionPath(question.id, option.id), option.label);
        }
    }
    return texts;
}

/** Every text of a language, by the same paths as `englishTexts`. A blank text counts as no translation. */
function translatedTexts(texts: AlgorithmTexts): Map<string, string> {
    const translated = new Map<string, string>();
    const add = (path: string, text: string | undefined): void => {
        if (text !== undefined && text.trim() !== '') {
            translated.set(path, text);
        }
    };
    for (const [id, question] of Object.entries(texts.questions)) {
        add(`${id}.label`, question.label);
        add(`${id}.question`, question.question);
        add(`${id}.description`, question.description);
        (question.overview ?? []).forEach((item, index) => {
            add(`${id}.overview[${index}].title`, item.title);
            add(`${id}.overview[${index}].body`, item.body);
        });
        for (const [optionId, label] of Object.entries(question.options ?? {})) {
            add(optionPath(id, optionId), label);
        }
    }
    return translated;
}

export interface TextsReport {
    /** Questions, options and overview items the language has texts for and the algorithm does not have. */
    stale: string[];
    /** Texts of the algorithm the language has no translation for, so they show in English. */
    missing: string[];
}

/** How one language's texts match the algorithm. */
export function textsReport(algorithm: Algorithm, texts: AlgorithmTexts): TextsReport {
    const stale: string[] = [];
    for (const [id, question] of Object.entries(texts.questions)) {
        const english = algorithm.questions.find(item => item.id === id);
        if (!english) {
            stale.push(id);
            continue;
        }
        (question.overview ?? []).forEach((_, index) => {
            if (index >= english.overview.length) {
                stale.push(`${id}.overview[${index}]`);
            }
        });
        for (const optionId of Object.keys(question.options ?? {})) {
            if (!english.options.some(option => option.id === optionId)) {
                stale.push(optionPath(id, optionId));
            }
        }
    }

    const translated = translatedTexts(texts);
    const missing = [...englishTexts(algorithm)]
        .filter(([path, english]) => !translated.has(path) && LETTER.test(english))
        .map(([path]) => path);

    return { stale, missing };
}

/**
 * The English each translated text of a language is made from, by path: what `npm run sync-texts` records in
 * data/texts/sources/<language>.json once the translation matches the English as it is now.
 */
export function textSources(algorithm: Algorithm, texts: AlgorithmTexts): Record<string, string> {
    const translated = translatedTexts(texts);
    return Object.fromEntries([...englishTexts(algorithm)].filter(([path]) => translated.has(path)));
}

/**
 * Translated texts whose English is no longer the English recorded in `sources`, so the translation may still
 * say what the old English did. A translated text with no recorded English counts too. This compares with the
 * record rather than with an earlier commit, so a text stays on the list until its translation is brought up to
 * date and recorded again.
 */
export function outdatedTexts(algorithm: Algorithm, texts: AlgorithmTexts, sources: Record<string, string>): string[] {
    const recorded = new Map(Object.entries(sources));
    const translated = translatedTexts(texts);
    return [...englishTexts(algorithm)]
        .filter(([path, english]) => translated.has(path) && recorded.get(path) !== english)
        .map(([path]) => path);
}

export interface TextsProblems {
    /** Stop the change: texts for ids the algorithm does not have, and a language gone within a major version. */
    errors: string[];
    /** Do not stop it: texts that show in English, and translations of English that has changed since. */
    warnings: string[];
}

/**
 * How the language files match the algorithm. A text with no translation shows in English, so a missing one is
 * a warning; a text for an id that is gone means the language file was not kept up with the algorithm. Apps
 * import each language by its name, so like an id a language stays within a major version.
 */
export function textsProblems(base: Release | null, head: Release): TextsProblems {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (base !== null && major(head.version) <= major(base.version)) {
        for (const language of Object.keys(base.texts).sort()) {
            if (!Object.hasOwn(head.texts, language)) {
                errors.push(`Language "${language}" was removed or renamed without a new major version; apps import it as texts/${language}`);
            }
        }
    }

    for (const language of Object.keys(head.texts).sort()) {
        const file = `data/texts/${language}.json`;
        const texts = head.texts[language];
        const { stale, missing } = textsReport(head.algorithm, texts);
        for (const path of stale) {
            errors.push(`${file} has texts for ${path}, which the algorithm does not have`);
        }
        if (missing.length > 0) {
            warnings.push(`Shown in English, with no translation in ${file}: ${missing.join(', ')}`);
        }
        const outdated = outdatedTexts(head.algorithm, texts, head.sources[language] ?? {});
        if (outdated.length > 0) {
            warnings.push(`Translated in ${file} from English that has changed since: ${outdated.join(', ')}. `
                + `Once the translations match the English, record it with npm run sync-texts -- ${language}`);
        }
    }

    return { errors, warnings };
}
