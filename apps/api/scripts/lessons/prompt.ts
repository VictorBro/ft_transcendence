/**
 * What the model reads to write a lesson (#83): lessons:author sends it,
 * and `lessons:check <id> --rules` prints it for the /author-lessons skill.
 *
 * The system prompt is the same for every lesson of a kind, so both
 * providers cache it from the second lesson on. It holds the ground truth,
 * not a summary of it: the kind's schema and validator sources as they
 * are in @ft/shared, and one complete lesson that passes them. A change
 * to a rule reaches the next run with nothing to update here.
 *
 * The user message holds what changes per lesson: the outline entry, its
 * neighbours and the titles already taken.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type {
  Language,
  Level,
  LessonKind,
  LessonOutlineEntry,
  LessonOutlineFile,
} from '@ft/shared';

/** Raise it when the prompt changes: every file records the version it was written with. */
export const PROMPT_VERSION = 'author-6';

const SHARED = join(__dirname, '../../../../packages/shared');
const LESSONS = join(SHARED, 'src/lessons');
const FIXTURES = join(SHARED, 'test/fixtures');

/** Sources every kind needs: the envelope and its building blocks, the shared checks, the Markdown. */
const COMMON = [
  'schemas/artifactCommon.ts',
  'validation/common.ts',
  'domain/richText.ts',
  'domain/lessonCopy.ts',
];

const BY_KIND: Record<
  LessonKind,
  { sources: string[]; sample: { brief: string; content?: string } }
> = {
  vocabulary: {
    sources: [
      'schemas/vocabulary.ts',
      'validation/vocabulary.ts',
      'domain/vocabularyLesson.ts',
      'domain/vocabularyAnswers.ts',
    ],
    sample: { brief: 'content/briefs/fr-classroom-objects.json' },
  },
  grammar: {
    sources: ['schemas/grammar.ts', 'validation/grammar.ts', 'validation/grammarLength.ts'],
    sample: {
      brief: 'samples/briefs/fr-verb-etre-present.json',
      content: 'samples/lessons/fr-verb-etre-present.json',
    },
  },
  functions: {
    sources: ['schemas/functions.ts', 'validation/functions.ts', 'domain/functionsLesson.ts'],
    sample: {
      brief: 'samples/briefs/fr-ordering-at-a-cafe.json',
      content: 'samples/lessons/fr-ordering-at-a-cafe.json',
    },
  },
  reading: {
    sources: ['schemas/reading.ts', 'validation/reading.ts', 'domain/readingLesson.ts'],
    sample: {
      brief: 'samples/briefs/fr-reading-a-text-message.json',
      content: 'samples/lessons/fr-reading-a-text-message.json',
    },
  },
};

/** What the complete step writes: the model may leave these out, they are overwritten anyway. */
const COMPUTED: Record<LessonKind, string> = {
  vocabulary: 'targetCount, estimatedMinutes',
  grammar:
    'estimatedMinutes (both files) and the timeLimitS of every content page (copied from the brief exam plan, null elsewhere). You DO choose every estimatedDurationS, explanationDurationS and the brief exam timeLimitS, within GRAMMAR_LENGTH',
  functions:
    'estimatedMinutes (both files), and every estimatedDurationS and timeLimitS of the content',
  reading:
    'estimatedMinutes (both files), every estimatedDurationS and timeLimitS of the content, and every skimSeconds',
};

/** A fixture on one line: fewer tokens, read the same. */
const minified = (path: string) => JSON.stringify(JSON.parse(readFileSync(path, 'utf8')));

/** The rules of one kind: its sources, one lesson that passes them, and the reply format. */
export function systemPrompt(kind: LessonKind): string {
  const { sources, sample } = BY_KIND[kind];
  const files = [...COMMON, ...sources]
    .map(
      (f) =>
        `<source path="packages/shared/src/lessons/${f}">\n${readFileSync(join(LESSONS, f), 'utf8')}\n</source>`,
    )
    .join('\n\n');
  const example = sample.content
    ? `{"brief":${minified(join(FIXTURES, sample.brief))},"content":${minified(join(FIXTURES, sample.content))}}`
    : `{"brief":${minified(join(FIXTURES, sample.brief))}}`;

  return `You write ${kind} lessons for a language learning app. A lesson is ${
    sample.content
      ? 'two JSON files, a brief (the plan) and a content file (the playable lesson)'
      : 'one JSON file, its brief: the app builds the playable lesson from it'
  }. A program checks every lesson with the zod schemas and validators below and sends you back every issue until the lesson passes.

# The rules: the source code that checks your lesson

${files}

# A complete lesson that passes every check

${example}

# How to answer

- Answer with ONE JSON object and nothing else: no prose, no Markdown, no code fence. Minified, on one line.
- The first time: ${sample.content ? '{"brief":{…},"content":{…}}' : '{"brief":{…}}'}.
- The program writes these fields itself, so you may leave them out: schemaVersion, id, lang, level, locales, kind, topic, theme, scoring, provenance, ${COMPUTED[kind]}.${
    sample.content ? ' The content file copies its title and objective from the brief.' : ''
  }
- When the program sends you issues, answer either the whole lesson again in the same shape, or only edits:
  {"edits":[{"file":"brief","path":"targets.3.examForms","value":["un livre"]},{"file":"content","path":"steps.2.pages.0.items.1","delete":true}]}
  A path is the one of the issue: dot-separated, numbers are array indices, the "brief." or "content." prefix may stay. Every path refers to the lesson as the issues describe it, even after a delete in the same reply. "value" replaces what is at the path; "delete" removes it. Prefer edits when few things are wrong; resend the whole lesson when the structure is wrong.
- The example above is a model of the format and the quality expected, not content to copy: write a new lesson for the outline entry you are given, in its course language and level.
- Title: at most 80 characters, one line, in the course language. objective[course language]: at most 200 characters, one line.
- Write natural, correct language. Teach exactly what the outline entry's intent says, at its CEFR level.
- The French help around the exercises (instructions, explanations, hints, notes) addresses the learner with tu, as the interface does: "Choisis le mot", "ton nom", never "Choisissez" or "votre nom". Vous stays only where the lesson teaches it.

# What the checks cannot see

The program checks the shape of the lesson, not whether a learner who answers correctly is marked right. Check every item yourself:

- A gap with no hint (every exam gap) has exactly one correct answer. If another word, verb, tense or structure taught in the lesson also fits, rule it out with context, or give the verb in brackets at the end of "after" ("partir à six heures. (devoir)"); otherwise accept every answer that fits.
- accepted.answers holds every correct spelling the learner may type: lowercase when the gap is mid-sentence, a final ? or ! with and without the space before it. Matching keeps case and punctuation.
- In a choice item, exactly one choice is correct in that sentence: a distractor must be wrong, not just less usual. The same for every word-order sentence: list every correct order.
- Agreement follows the sentence: the gender of the speaker (je suis convaincue for a woman), of the noun (la randonnée était fatigante), the number of the subject.
- A rule, a pitfall or an explanation states no more than is true: no "only", "never" or "nine verbs" unless it holds, and no item, example or answer of the lesson contradicts it.
- Test only words and forms this lesson or the lessons before it teach.
- Every text is in its locale's language, and every translation says what the sentence says. A role name matches the name the speaker gives.
- Try every exam item as a learner who knows the whole language, not only this lesson: a synonym, another tense (a past verb when nothing anchors the present), the subjunctive where the indicative is also standard, the full form beside the contraction (do not, does not), the other spelling (okay, OK). Rule each out with context or accept it.
- A noun with one form for both genders (un or une touriste, élève, collègue) leaves the agreement open: make the gender clear in the sentence or accept both.
- A distractor the lesson does not teach can still be correct (le next to un in « C'est ___ cahier. »): every distractor must be wrong in that sentence, whatever the learner knows.
- An error spotter sentence has exactly one word that can be changed to make it correct. If changing another word also fixes it (Woher wohnst du? fixed as Woher kommst du?), rewrite the sentence.
- A word at the start of a sentence is written with its capital in answers and accepted answers (D'abord), and a sentence that uses a comma elsewhere in the lesson keeps it in the answers.
- The German help addresses the learner with du, like the French help with tu, and the English help is British (lift, flat).
- Facts are true: places, dates, science and what a word means in the other locales. Never invent a word or a compound in a translation.
- A frame never bends the language to force the answer: if the natural sentence takes another form, change the sentence, not the language.
- In a build-the-reply item with extra tiles, the learner is told that not every word fits, so every tile that is not extra must be needed: the sentence is wrong or incomplete without it. An opening And or Yes, a linking but or so, an adverb, please, a possessive before a plural, a closing time phrase or object can all be left out: put them in the same tile as their neighbour ("gern bewerben.", "the twins tonight?"), and give the extra tiles the same shape. The last verb needs what follows it (talking to / her sister, never cooking / for them), and the final ? or . stays on the last word.
- When a verb gap also takes another tense, the page instructions or the cue name the tense: "in Bristol. (work, present simple)". The same for a determiner or a pronoun: the instructions list the candidates (this, that, these or those), or the sentence rules out the, my, it and here.
- A verb with two constructions takes both: We hope ___ in a small hotel is to stay, and also we'll stay. A time word can stand in two places: What time shall we meet tomorrow, What time tomorrow shall we meet. An accepted family is complete: That's a good idea, It's a good idea.
- The accepted answers of an open gap start with the full form and the variants people really say; no place goes to an unlikely mix. A contraction accepted in one item is accepted in every item like it ('ll not, 've got). Punctuation counts, so a comma never falls inside the gap: ", please?" stands in "after".
- What an explanation says about the distractors is true of each one of them.
- When a whole request or promise is to be typed, more than 8 answers fit: put the deciding words in brackets in "after" ("? (could, pick … up)", ". (stop, there)"), and accept every form that uses them.
- An exam prompt with a second correct word, a synonym, a phrasal form (chop, chop up) or another noun (a three-course meal or dinner), accepts it or rules it out: enough first letters to exclude it (coe… for coerce, since c… is also compel), in French and in German alike.
- Two near-synonyms on one matching page (penniless, hard up, skint) each get a matchingLabel that tells them apart, by register or by use.
- The opening phrase of a sentence describes its subject, in the course language and in the translations.
- What practice accepts for a target, the exam accepts too: put the same variants in its examForms, or rule them out with context.
- Distractors are plausible at the level, of the same kind as the answer, so the item tests the point and not common sense.`;
}

interface LessonRequest {
  entry: LessonOutlineEntry;
  lang: Language;
  level: Level;
  /** The entry's outline: the five entries on each side go in the prompt. */
  outline: LessonOutlineFile;
  /** Every title already written in this course language. */
  usedTitles: string[];
}

/** The first prompt of a lesson: its outline entry, the lessons around it, the titles taken. */
export function lessonPrompt(r: LessonRequest): string {
  const at = r.outline.entries.findIndex((e) => e.id === r.entry.id);
  const neighbours = [
    ...r.outline.entries.slice(Math.max(0, at - 5), at),
    ...r.outline.entries.slice(at + 1, at + 6),
  ];
  const near = neighbours.map((e) => `- ${e.id} (${e.kind}): ${e.workingTitle}. ${e.intent}`);
  return `Write the lesson for this outline entry. Course language: ${r.lang}. Level: ${r.level}.

${JSON.stringify(r.entry, null, 2)}

The lessons around it in the course, so you neither repeat them nor teach what comes later:
${near.join('\n') || '(none)'}

Titles already taken in this course, not to reuse: ${r.usedTitles.length ? r.usedTitles.join(' | ') : '(none)'}`;
}

/** Every later prompt: what is still wrong, and the edits that could not apply. */
export function issuesPrompt(
  issues: { path: string; message: string }[],
  editProblems: string[],
): string {
  const lines = issues.map((i) => `- ${i.path || '(file)'}: ${i.message}`);
  const problems = editProblems.length
    ? `\n\nSome of your edits could not apply:\n${editProblems.map((p) => `- ${p}`).join('\n')}`
    : '';
  return `The lesson does not pass yet. ${issues.length} issue${issues.length === 1 ? '' : 's'}:
${lines.join('\n')}${problems}

Fix every issue. Prefer answering with {"edits":[{"file":"brief"|"content","path":"...","value":...}]} so you only send the changed fields instead of rewriting the whole lesson. If you rewrite, include both "brief" and "content" (when applicable), as one minified JSON object.`;
}
