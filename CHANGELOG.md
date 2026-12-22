# Changelog

Every version that moves a result has a **Results change** section, which says what moved, for whom and by
roughly how much. Apps that use the package repeat it in their own release notes, so people know why an estimate
they saw before has changed.

## 1.2.0

Nothing in the method, the weights or the calculation changed, so every result is the same as in 1.1.0. Two
English texts read differently, and their translations follow.

- The questions in five more languages: Spanish `texts/es`, Portuguese of Brazil `texts/pt-BR`, Polish
  `texts/pl`, French `texts/fr` and German `texts/de`. A native speaker has not read them.
- The alcohol question asks how often you drink, as its options do, in English and in Russian.
- The background to the tobacco question speaks about health and no longer about how much the answer moves the
  estimate.
- Four Russian answers about aging are shorter, so that they fit their field on a phone.

## 1.1.0

Nothing in the method, the data or the calculation changed, so every result is the same as in 1.0.1. Apps that
do not ask for a language see no change at all: `ALGORITHM` and everything else that was there keep their shape
and their English texts.

- The questions in other languages. Each language is an entry point of its own,
  `@wastechlab/life-expectancy/texts/<language>`, so an app loads only the language it shows, and
  `localizeAlgorithm(ALGORITHM, TEXTS)` lays its texts over the English algorithm by question and option id. A
  text a language does not have stays in English. The types `AlgorithmTexts` and `QuestionTexts` describe the
  texts.
- Russian is the first language, `texts/ru`.
- The specs and `npm run check-ids` check each language against the algorithm. Texts for an id the algorithm
  does not have, or a language removed within a major version, fail the build. Texts that show in English are
  reported, and so is every translation whose English changed after `npm run sync-texts` recorded it.
- `npm run build` now clears `dist` first, so the package holds nothing from an earlier build.

## 1.0.1

Nothing in the method, the data or the calculation changed, so every result is the same as in 1.0.0 and an app
can stay on 1.0.0.

- Versions are now published to npm by this repository's release workflow through a trusted publisher, without a
  stored npm token.
- The development tools were updated, and `npm run docs:view` now serves the documents as web pages on your
  machine.

## 1.0.0

The first public release.

- The algorithm. Ten questions with their options, weights and sources, and the rule that hands daily tobacco
  use over to the cigarettes question.
- The country table. Life expectancy at birth for 237 countries and areas, from the 2023 estimates of UN World
  Population Prospects 2024, rounded to hundredths, with `npm run build-countries` to rebuild it from the
  published file.
- The calculation. `assess`, `futureDates`, `ageAt`, `findCountry`, `countryAverage`, `cigarettesActive`, `bmi`,
  `nearestBmiOption`, `BMI_LIMITS`, `checkOwnExpectancy` and `checkBirthDate`.
- Golden profiles, one for each branch of the formula, with their results.
