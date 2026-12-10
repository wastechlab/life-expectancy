import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { idProblems, outdatedTexts, Release, textsProblems, textsReport } from './ids';
import { Algorithm, AlgorithmQuestion, AlgorithmTexts } from '../src/types';

const question = (id: string, ...optionIds: string[]): AlgorithmQuestion => ({
    id, label: id, question: id, required: true, description: '', overview: [], sources: [],
    options: optionIds.map(optionId => ({ id: optionId, label: optionId, weight: 0 })),
});
const algorithm = (...questions: AlgorithmQuestion[]): Algorithm => ({
    tobacco: { questionId: 'smokeControl', dailyOptionId: 'Daily', cigarettesQuestionId: 'cigarettesControl' },
    questions,
});
const release = (version: string, ...questions: AlgorithmQuestion[]): Release => ({ version, algorithm: algorithm(...questions), texts: {} });

describe('idProblems', () => {
    const base = release('1.2.0', question('stressControl', 'Low', 'High'), question('bmiControl', '<25', '25', '44>'));

    it('lets a change through that keeps every id and adds new ones', () => {
        const head = release('1.3.0', question('stressControl', 'Low', 'High', 'Medium'), question('bmiControl', '<25', '25', '44>'),
            question('sunControl', 'Often'));

        expect(idProblems(base, head)).toEqual([]);
    });

    it('stops an option that was removed or renamed without a new major version', () => {
        const head = release('1.3.0', question('stressControl', 'Low', 'Very high'), question('bmiControl', '<25', '25', '44>'));

        expect(idProblems(base, head)).toEqual(['Option "High" of "stressControl" was removed or renamed without a new major version']);
    });

    it('stops a question that was removed without a new major version', () => {
        const head = release('1.2.1', question('bmiControl', '<25', '25', '44>'));

        expect(idProblems(base, head)).toEqual(['Question "stressControl" was removed or renamed without a new major version']);
    });

    it('lets a removal through with a new major version', () => {
        const head = release('2.0.0', question('bmiControl', '<25', '25', '44>'));

        expect(idProblems(base, head)).toEqual([]);
    });

    it('stops a BMI option whose id is not a number with an optional open end', () => {
        const head = release('2.0.0', question('stressControl', 'Low', 'High'), question('bmiControl', '<25', '25.5', '44>', 'obese'));

        expect(idProblems(base, head)).toEqual(['BMI option id "obese" is not a number, "<number" or "number>"']);
    });

    it('checks only the BMI ids when there is no earlier version to compare with', () => {
        const head = release('1.0.0', question('bmiControl', '<25', '>44'));

        expect(idProblems(null, head)).toEqual(['BMI option id ">44" is not a number, "<number" or "number>"']);
    });
});

describe('textsReport', () => {
    const english = algorithm(
        { ...question('stressControl', 'Low', 'High'), description: 'About stress.', overview: [{ title: 'Why we ask', body: 'Because.' }] },
        { ...question('bmiControl', '<25', '44>'), description: 'About BMI.' },
    );
    const complete = (): AlgorithmTexts => ({
        questions: {
            stressControl: {
                label: 'Стресс', question: 'Сколько стресса?', description: 'О стрессе.',
                overview: [{ title: 'Зачем мы спрашиваем', body: 'Потому что.' }],
                options: { Low: 'Низкий', High: 'Высокий' },
            },
            bmiControl: { label: 'ИМТ', question: 'Какой у вас ИМТ?', description: 'Об ИМТ.' },
        },
    });

    it('finds nothing in a language that has every text with letters in it', () => {
        expect(textsReport(english, complete())).toEqual({ stale: [], missing: [] });
    });

    it('lists the texts a language lacks, which show in English', () => {
        const texts = complete();
        delete texts.questions.bmiControl;
        texts.questions.stressControl.overview = [{ title: 'Зачем мы спрашиваем' }];
        texts.questions.stressControl.options = { Low: 'Низкий' };

        expect(textsReport(english, texts).missing).toEqual([
            'stressControl.overview[0].body', 'stressControl.options["High"]',
            'bmiControl.label', 'bmiControl.question', 'bmiControl.description',
        ]);
    });

    it('lists texts for questions, options and overview items the algorithm does not have', () => {
        const texts = complete();
        texts.questions.sunControl = { label: 'Солнце' };
        texts.questions.stressControl.options = { Low: 'Низкий', High: 'Высокий', 'Very High': 'Очень высокий' };
        texts.questions.stressControl.overview?.push({ title: 'Лишний' });

        expect(textsReport(english, texts)).toEqual({
            stale: ['stressControl.overview[1]', 'stressControl.options["Very High"]', 'sunControl'],
            missing: [],
        });
    });
});

describe('outdatedTexts', () => {
    const withTexts = (base: Release, description: string, translation: string | undefined): Release => ({
        ...base,
        algorithm: algorithm({ ...question('stressControl', 'Low'), description }),
        texts: { ru: { questions: { stressControl: translation === undefined ? {} : { description: translation } } } },
    });
    const before = withTexts(release('1.2.0'), 'About stress.', 'О стрессе.');

    it('lists a text whose English changed while its translation did not', () => {
        expect(outdatedTexts(before, withTexts(before, 'What stress is.', 'О стрессе.'), 'ru')).toEqual(['stressControl.description']);
    });

    it('lets the change through when the translation changed with the English', () => {
        expect(outdatedTexts(before, withTexts(before, 'What stress is.', 'Что такое стресс.'), 'ru')).toEqual([]);
    });

    it('leaves a text with no translation to the list of missing ones', () => {
        const base = withTexts(release('1.2.0'), 'About stress.', undefined);

        expect(outdatedTexts(base, withTexts(base, 'What stress is.', undefined), 'ru')).toEqual([]);
    });

    it('finds nothing for a language that is new, which was translated from the English as it is now', () => {
        const base = { ...before, texts: {} };

        expect(outdatedTexts(base, withTexts(base, 'What stress is.', 'О стрессе.'), 'ru')).toEqual([]);
    });
});

describe('textsProblems', () => {
    const head = (texts: AlgorithmTexts): Release => ({ ...release('1.3.0', question('stressControl', 'Low', 'High')), texts: { ru: texts } });

    it('stops texts for ids the algorithm does not have and warns about texts that show in English', () => {
        const problems = textsProblems(null, head({
            questions: { stressControl: { label: 'Стресс', question: 'Сколько?', description: 'О стрессе.', options: { Low: 'Низкий', Medium: 'Средний' } } },
        }));

        expect(problems).toEqual({
            errors: ['data/texts/ru.json has texts for stressControl.options["Medium"], which the algorithm does not have'],
            warnings: ['Shown in English, with no translation in data/texts/ru.json: stressControl.options["High"]'],
        });
    });

    it('warns about a translation whose English changed since the base', () => {
        const texts: AlgorithmTexts = {
            questions: { stressControl: { label: 'Стресс', question: 'Сколько?', description: 'О стрессе.', options: { Low: 'Низкий', High: 'Высокий' } } },
        };
        const base = head(texts);
        const changed = head(texts);
        changed.algorithm.questions[0].options[1].label = 'Quite high';

        expect(textsProblems(base, changed)).toEqual({
            errors: [],
            warnings: ['The English of stressControl.options["High"] changed, and data/texts/ru.json still has the translation it had before'],
        });
    });
});

describe('the language files in data/texts', () => {
    const root = fileURLToPath(new URL('..', import.meta.url));
    const english: Algorithm = JSON.parse(readFileSync(`${root}data/algorithm.json`, 'utf8'));
    const files = readdirSync(`${root}data/texts`).filter(file => file.endsWith('.json'));

    it('include Russian', () => {
        expect(files).toContain('ru.json');
    });

    for (const file of files) {
        it(`${file} has texts only for ids the algorithm has`, () => {
            const texts: AlgorithmTexts = JSON.parse(readFileSync(`${root}data/texts/${file}`, 'utf8'));

            expect(textsReport(english, texts).stale).toEqual([]);
        });
    }
});
