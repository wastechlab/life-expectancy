import { Algorithm, AlgorithmQuestion, AlgorithmTexts, QuestionTexts } from './types.js';

/**
 * A value of a record from outside the package, never one inherited from `Object.prototype`. `Object.hasOwn`
 * would say the same, but older engines, such as Safari before 15.4, do not have it.
 */
function own<T>(record: Record<string, T> | undefined, key: string): T | undefined {
    return record !== undefined && Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;
}

/** The translation, or the English when there is none: a blank text is no translation. */
function text(translated: unknown, english: string): string {
    return typeof translated === 'string' && translated.trim() !== '' ? translated : english;
}

// Each object starts as a copy of the English one, so a field the algorithm gains later is carried over as well.
function localizeQuestion(question: AlgorithmQuestion, texts: QuestionTexts | undefined): AlgorithmQuestion {
    return {
        ...question,
        label: text(texts?.label, question.label),
        question: text(texts?.question, question.question),
        description: text(texts?.description, question.description),
        overview: question.overview.map((item, index) => ({
            ...item,
            title: text(texts?.overview?.[index]?.title, item.title),
            body: text(texts?.overview?.[index]?.body, item.body),
        })),
        sources: question.sources.map(source => ({ ...source })),
        options: question.options.map(option => ({ ...option, label: text(own(texts?.options, option.id), option.label) })),
    };
}

/**
 * The algorithm with its texts in another language, such as `TEXTS` from `@wastechlab/life-expectancy/texts/ru`.
 * Each text the language has replaces the English one and each text it lacks stays English. Ids, weights,
 * sources and the tobacco rule are the algorithm's own, so the answers and the result are the same in every
 * language, and texts for ids the algorithm does not have are ignored. Neither argument is changed.
 */
export function localizeAlgorithm(algorithm: Algorithm, texts: AlgorithmTexts): Algorithm {
    return {
        ...algorithm,
        tobacco: { ...algorithm.tobacco },
        questions: algorithm.questions.map(question => localizeQuestion(question, own(texts.questions, question.id))),
    };
}
