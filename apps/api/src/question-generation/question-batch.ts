import type { GeneratedItem, Language, Level, QuestionCategory } from '@ft/shared';

import type { Prisma } from '../generated/prisma/client';

/**
 * One slice of the bank: one language + one level + one category (fr / B1 / grammar). The field
 * names match the QuestionBank columns, so a Cell works as a Prisma filter.
 */
export type Cell = { lang: Language; level: Level; category: QuestionCategory };

/** A stored question, as read to spot duplicates. */
type Stored = { question: string; readText: string | null };

/**
 * Seconds on the clock for a generated question, by category and level. The model never picks it.
 */
const TIME_LIMIT_S: Record<QuestionCategory, Record<Level, number>> = {
  vocabulary: { A1: 30, A2: 45, B1: 45, B2: 45, C1: 60, C2: 60 },
  grammar: { A1: 30, A2: 45, B1: 60, B2: 60, C1: 75, C2: 90 },
  reading: { A1: 75, A2: 105, B1: 90, B2: 120, C1: 165, C2: 180 },
};

/** Trims, lowercases and squeezes the spaces, so two texts can be compared. */
const normalise = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ');

/** The text that identifies a question: passage + question, normalised. */
const itemKey = ({ question, readText }: GeneratedItem | Stored) =>
  [readText ?? '', question].map(normalise).join('\n');

/** Keeps the generated items that are not already in the cell, nor twice in the batch. */
export function freshItems(items: readonly GeneratedItem[], stored: readonly Stored[]) {
  const seen = new Set(stored.map(itemKey));
  return items.filter((item) => {
    const key = itemKey(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Turns generated items into rows for createMany: the item + the cell + sourceId null (not
 * reviewed) + the time limit. The level comes from the cell, never from the model.
 */
export function toRows(
  cell: Cell,
  items: readonly GeneratedItem[],
): Prisma.QuestionBankCreateManyInput[] {
  const timeLimitS = TIME_LIMIT_S[cell.category][cell.level];
  return items.map((item) => ({ ...item, ...cell, sourceId: null, timeLimitS }));
}
