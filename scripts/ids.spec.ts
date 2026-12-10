import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { idProblems, outdatedTexts, Release, textSources, textsProblems, textsReport } from './ids';
import { Algorithm, AlgorithmQuestion, AlgorithmTexts } from '../src/types';

const question = (id: string, ...optionIds: string[]): AlgorithmQuestion => ({
    id, label: id, question: id, required: true, description: '', overview: [], sources: [],
    options: optionIds.map(optionId => ({ id: optionId, label: optionId, weight: 0 })),
});
const algorithm = (...questions: AlgorithmQuestion[]): Algorithm => ({
    tobacco: { questionId: 'smokeControl', dailyOptionId: 'Daily', cigarettesQuestionId: 'cigarettesControl' },
    questions,
});
const release = (version: string, ...questions: AlgorithmQuestion[]): Release => ({ version, algorithm: algorithm(...questions), texts: {}, sources: {} });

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

    it('counts a blank text as no translation', () => {
        const texts = complete();
        texts.questions.bmiControl.label = '  ';

        expect(textsReport(english, texts).missing).toEqual(['bmiControl.label']);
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

describe('textSources and outdatedTexts', () => {
    const english = (description: string): Algorithm => algorithm({ ...question('stressControl', 'Low', 'High'), description });
    const texts: AlgorithmTexts = { questions: { stressControl: { description: 'О стрессе.', options: { Low: 'Низкий' } } } };

    it('record the English of each translated text, and only of those', () => {
        expect(textSources(english('About stress.'), texts)).toEqual({
            'stressControl.description': 'About stress.',
            'stressControl.options["Low"]': 'Low',
        });
    });

    it('find nothing while the English is the one recorded', () => {
        const sources = textSources(english('About stress.'), texts);

        expect(outdatedTexts(english('About stress.'), texts, sources)).toEqual([]);
    });

    it('list a translated text whose English changed after it was recorded, on every run until it is recorded again', () => {
        const sources = textSources(english('About stress.'), texts);

        expect(outdatedTexts(english('What stress is.'), texts, sources)).toEqual(['stressControl.description']);
        expect(outdatedTexts(english('What stress is.'), texts, textSources(english('What stress is.'), texts))).toEqual([]);
    });

    it('list a translated text with no recorded English, and leave an untranslated one to the missing texts', () => {
        expect(outdatedTexts(english('About stress.'), texts, {})).toEqual(['stressControl.description', 'stressControl.options["Low"]']);
    });
});

describe('textsProblems', () => {
    const translated: AlgorithmTexts = {
        questions: { stressControl: { label: 'Стресс', question: 'Сколько?', description: 'О стрессе.', options: { Low: 'Низкий', High: 'Высокий' } } },
    };
    const head = (version: string, texts: Record<string, AlgorithmTexts>): Release => {
        const result = { ...release(version, question('stressControl', 'Low', 'High')), texts };
        result.sources = Object.fromEntries(Object.entries(texts).map(([language, value]) => [language, textSources(result.algorithm, value)]));
        return result;
    };

    it('finds nothing in a complete language that matches the recorded English', () => {
        expect(textsProblems(null, head('1.3.0', { ru: translated }))).toEqual({ errors: [], warnings: [] });
    });

    it('stops texts for ids the algorithm does not have and warns about texts that show in English', () => {
        const problems = textsProblems(null, head('1.3.0', {
            ru: { questions: { stressControl: { label: 'Стресс', question: 'Сколько?', description: 'О стрессе.', options: { Low: 'Низкий', Medium: 'Средний' } } } },
        }));

        expect(problems).toEqual({
            errors: ['data/texts/ru.json has texts for stressControl.options["Medium"], which the algorithm does not have'],
            warnings: ['Shown in English, with no translation in data/texts/ru.json: stressControl.options["High"]'],
        });
    });

    it('warns, in one line per language, about translations whose English changed since it was recorded', () => {
        const changed = head('1.3.0', { ru: translated });
        changed.algorithm.questions[0].label = 'Stress level';
        changed.algorithm.questions[0].options[1].label = 'Quite high';

        expect(textsProblems(null, changed).warnings).toEqual([
            'Translated in data/texts/ru.json from English that has changed since: stressControl.label, stressControl.options["High"]. '
            + 'Once the translations match the English, record it with npm run sync-texts -- ru',
        ]);
    });

    it('stops a language that was removed or renamed without a new major version', () => {
        const base = head('1.2.0', { ru: translated, pt: translated });

        expect(textsProblems(base, head('1.3.0', { ru: translated, 'pt-BR': translated })).errors)
            .toEqual(['Language "pt" was removed or renamed without a new major version; apps import it as texts/pt']);
        expect(textsProblems(base, head('2.0.0', { ru: translated })).errors).toEqual([]);
    });
});

describe('the language files in data/texts', () => {
    const root = fileURLToPath(new URL('..', import.meta.url));
    const english: Algorithm = JSON.parse(readFileSync(`${root}data/algorithm.json`, 'utf8'));
    const files = (existsSync(`${root}data/texts`) ? readdirSync(`${root}data/texts`) : []).filter(file => file.endsWith('.json'));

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
