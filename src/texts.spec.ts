import profiles from '../golden/profiles.json';
import { assess } from './assessment';
import { findCountry } from './countries';
import { ALGORITHM } from './data';
import { localizeAlgorithm } from './texts';
import { Algorithm, AlgorithmTexts, CountryFigures, Sex } from './types';

const algorithm = (): Algorithm => ({
    tobacco: { questionId: 'smokeControl', dailyOptionId: 'Daily', cigarettesQuestionId: 'cigarettesControl' },
    questions: [
        {
            id: 'stressControl', label: 'Stress level', question: 'How much stress?', required: true, description: 'About stress.',
            overview: [{ title: 'Why we ask', body: 'Because.' }, { title: 'Why it matters', body: 'It does.' }],
            sources: [{ title: 'A study', url: 'https://example.org/study' }],
            options: [{ id: 'Low', label: 'Low', weight: 2 }, { id: 'High', label: 'High', weight: -6 }],
        },
        {
            id: 'bmiControl', label: 'Select BMI', question: 'What is your BMI?', required: false, description: 'About BMI.',
            overview: [], sources: [{ title: 'Another study', url: 'https://example.org/another' }],
            options: [{ id: '<25', label: '<25', weight: 2 }, { id: '44>', label: '44>', weight: -8 }],
        },
    ],
});

const russian = (): AlgorithmTexts => ({
    questions: {
        stressControl: {
            label: 'Уровень стресса', question: 'Сколько стресса?', description: 'О стрессе.',
            overview: [{ title: 'Зачем мы спрашиваем', body: 'Потому что.' }, { title: 'Почему это важно', body: 'Важно.' }],
            options: { Low: 'Низкий', High: 'Высокий' },
        },
        bmiControl: { label: 'Выберите ИМТ', question: 'Какой у вас ИМТ?', description: 'Об ИМТ.' },
    },
});

describe('localizeAlgorithm', () => {
    it('puts every text the language has in place of the English one', () => {
        const [stress, bmi] = localizeAlgorithm(algorithm(), russian()).questions;

        expect([stress.label, stress.question, stress.description]).toEqual(['Уровень стресса', 'Сколько стресса?', 'О стрессе.']);
        expect(stress.overview).toEqual([{ title: 'Зачем мы спрашиваем', body: 'Потому что.' }, { title: 'Почему это важно', body: 'Важно.' }]);
        expect(stress.options.map(option => option.label)).toEqual(['Низкий', 'Высокий']);
        expect([bmi.label, bmi.question, bmi.description]).toEqual(['Выберите ИМТ', 'Какой у вас ИМТ?', 'Об ИМТ.']);
    });

    it('keeps the English of every text the language lacks', () => {
        const texts: AlgorithmTexts = {
            questions: {
                stressControl: { label: 'Уровень стресса', overview: [{ body: 'Потому что.' }], options: { High: 'Высокий' } },
            },
        };

        const [stress, bmi] = localizeAlgorithm(algorithm(), texts).questions;

        expect([stress.label, stress.question, stress.description]).toEqual(['Уровень стресса', 'How much stress?', 'About stress.']);
        expect(stress.overview).toEqual([{ title: 'Why we ask', body: 'Потому что.' }, { title: 'Why it matters', body: 'It does.' }]);
        expect(stress.options.map(option => option.label)).toEqual(['Low', 'Высокий']);
        expect(bmi).toEqual(algorithm().questions[1]);
    });

    it('keeps the English of a text the language leaves empty or blank', () => {
        const texts: AlgorithmTexts = { questions: { stressControl: { label: '', question: ' \n', options: { Low: '  ' } } } };

        const [stress] = localizeAlgorithm(algorithm(), texts).questions;

        expect([stress.label, stress.question]).toEqual(['Stress level', 'How much stress?']);
        expect(stress.options[0].label).toBe('Low');
    });

    it('carries over fields of the algorithm it does not translate, including ones added later', () => {
        const english = { ...algorithm(), edition: 2 };
        english.questions[0] = { ...english.questions[0], unit: 'level' } as typeof english.questions[0];

        const localized = localizeAlgorithm(english, russian());

        expect(localized).toMatchObject({ edition: 2, questions: [{ unit: 'level', label: 'Уровень стресса' }, {}] });
    });

    it('gives the algorithm back as it is for a language with no texts', () => {
        expect(localizeAlgorithm(algorithm(), { questions: {} })).toEqual(algorithm());
        expect(localizeAlgorithm(ALGORITHM, { questions: {} })).toEqual(ALGORITHM);
    });

    it('changes only texts: ids, weights, sources, the order and the tobacco rule stay the algorithm\'s own', () => {
        const strip = (value: Algorithm) => ({
            tobacco: value.tobacco,
            questions: value.questions.map(({ id, required, sources, options, overview }) => ({
                id, required, sources, overviewItems: overview.length, options: options.map(({ id: optionId, weight }) => ({ optionId, weight })),
            })),
        });

        expect(strip(localizeAlgorithm(algorithm(), russian()))).toEqual(strip(algorithm()));
    });

    it('ignores texts for questions, options and overview items the algorithm does not have', () => {
        const texts = russian();
        texts.questions.sunControl = { label: 'Солнце' };
        texts.questions.stressControl.options = { Low: 'Низкий', Medium: 'Средний', toString: 'Строка' };
        texts.questions.stressControl.overview?.push({ title: 'Лишний', body: 'Лишний.' });

        const localized = localizeAlgorithm(algorithm(), texts);

        expect(localized.questions.map(question => question.id)).toEqual(['stressControl', 'bmiControl']);
        expect(localized.questions[0].options.map(option => option.label)).toEqual(['Низкий', 'High']);
        expect(localized.questions[0].overview.length).toBe(2);
    });

    it('never reads an id from the prototype of the texts', () => {
        const english = algorithm();
        english.questions[0].id = 'constructor';
        english.questions[0].options[0].id = 'toString';

        const [question] = localizeAlgorithm(english, { questions: {} }).questions;

        expect(question.label).toBe('Stress level');
        expect(question.options[0].label).toBe('Low');
    });

    it('changes neither the algorithm nor the texts it is given', () => {
        const english = algorithm();
        const texts = russian();

        const localized = localizeAlgorithm(english, texts);
        localized.questions[0].sources[0].title = 'Changed';
        localized.tobacco.dailyOptionId = 'Changed';

        expect(english).toEqual(algorithm());
        expect(texts).toEqual(russian());
    });
});

describe('the Russian texts', () => {
    it('come from texts/ru and replace the English by id', async () => {
        const { TEXTS } = await import('./generated/texts/ru');

        const localized = localizeAlgorithm(ALGORITHM, TEXTS);
        const stress = localized.questions.find(question => question.id === 'stressControl');
        const bmi = localized.questions.find(question => question.id === 'bmiControl');

        expect(stress?.label).toBe('Уровень стресса');
        expect(stress?.options.find(option => option.id === 'Very Low')?.label).toBe('Очень низкий');
        // BMI options have no words to translate and stay as they are.
        expect(bmi?.options.map(option => option.label)).toEqual(ALGORITHM.questions.find(question => question.id === 'bmiControl')?.options.map(option => option.label));
    });

    it('never move a result: every golden profile gets the same range in Russian as in English', async () => {
        const { TEXTS } = await import('./generated/texts/ru');
        const russianAlgorithm = localizeAlgorithm(ALGORITHM, TEXTS);
        const now = new Date(profiles.now);

        for (const profile of profiles.profiles) {
            const input = {
                birthDate: new Date(`${profile.birthDate}T00:00:00.000Z`),
                sex: profile.sex as Sex,
                countries: profile.countries.map(code => findCountry(code) as CountryFigures),
                ownExpectancy: profile.ownExpectancy,
                answers: profile.answers,
                now,
            };

            expect(assess(input, russianAlgorithm)).toEqual(assess(input));
        }
    });
});
