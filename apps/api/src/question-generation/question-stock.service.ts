import { Inject, Injectable, Logger } from '@nestjs/common';
import { GeneratedItem, generatedBatchSchema } from '@ft/shared';

import { LLM_PROVIDER, LlmError, LlmProvider } from '../llm/llm.provider';
import {
  questionRestockDuration,
  questionRestockFailures,
  questionRestockInserted,
  questionRestocks,
  RestockFailureReason,
  RestockStatus,
} from '../metrics/metrics';
import { PrismaService } from '../prisma/prisma.service';
import { buildQuestionBatchPrompt } from './prompts/question-batch.prompt';
import { Cell, freshItems, toRows } from './question-batch';

/** A learner down to this many unseen questions in a cell triggers a restock. */
const RESTOCK_AT = 3;
/** After a failure, or a batch with nothing new, a cell is left alone this long (10 minutes). */
const COOLDOWN_MS = 10 * 60_000;

/**
 * What restock returns: stocked (enough left), busy (already running), cooling (failed less
 * than 10 min ago), filled (saved "inserted" new questions) or failed.
 */
export type RestockOutcome = {
  status: 'stocked' | 'busy' | 'cooling' | 'filled' | 'failed';
  inserted: number;
};

// ============================================================================
//  UTILS
// ============================================================================

/** Counts a restock in the metrics ("empty" for a fill with nothing new), then returns it. */
function counted(cell: Cell, outcome: RestockOutcome & { status: RestockStatus }): RestockOutcome {
  const status: RestockStatus =
    outcome.status === 'filled' && outcome.inserted === 0 ? 'empty' : outcome.status;
  const { lang, level, category } = cell;
  questionRestocks.inc({ lang, level, category, status });
  return outcome;
}

/** Why a restock failed, for the metrics: llm, llm_disabled (the fixture) or other. */
function failureReason(error: unknown): RestockFailureReason {
  if (!(error instanceof LlmError)) return 'other';
  return error.reason === 'disabled' ? 'llm_disabled' : 'llm';
}

// ============================================================================
//  RESTOCK SERVICE
// ============================================================================

/**
 * Keeps the question bank stocked: when a learner runs low in a cell, it asks the LLM for a
 * new batch and saves the new questions. One instance for the whole API.
 */
@Injectable()
export class QuestionStockService {
  private readonly logger = new Logger(QuestionStockService.name);
  /** The restocks running now: "fr:B1:grammar" → its promise. */
  private readonly inFlight = new Map<string, Promise<RestockOutcome>>();
  /** Cell → the time (ms) before which it is left alone. */
  private readonly coolingUntil = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
  ) {}

  /** Asks the LLM for one batch for this cell. A retryable LlmError gets one second try. */
  private async generate(cell: Cell, key: string): Promise<GeneratedItem[]> {
    const request = {
      purpose: `question-batch:${cell.category}`,
      schema: generatedBatchSchema(cell.category),
      ...buildQuestionBatchPrompt(cell),
    } as const;
    try {
      return (await this.llm.generateStructured(request)).items;
    } catch (error) {
      if (!(error instanceof LlmError && error.retryable)) throw error;
      this.logger.warn(`retrying ${key}: ${error.message}`);
      return (await this.llm.generateStructured(request)).items;
    }
  }

  /**
   * The restock itself: generate, drop the duplicates, save. Every error becomes "failed" and
   * cools the cell down, so it never rejects. Nothing new cools it down too.
   */
  private async fill(cell: Cell, key: string): Promise<RestockOutcome> {
    const stop = questionRestockDuration.startTimer({ category: cell.category });
    try {
      const items = await this.generate(cell, key);
      const stored = await this.prisma.questionBank.findMany({
        where: cell,
        select: { question: true, readText: true },
      });
      const { count } = await this.prisma.questionBank.createMany({
        data: toRows(cell, freshItems(items, stored)),
      });
      this.logger.log(`restocked ${key}: ${count} of ${items.length} questions were new`);
      if (count === 0) this.coolingUntil.set(key, Date.now() + COOLDOWN_MS);
      const { lang, level, category } = cell;
      questionRestockInserted.inc({ lang, level, category }, count);
      return counted(cell, { status: 'filled', inserted: count });
    } catch (error) {
      this.logger.warn(`restock ${key} failed: ${String(error)}`);
      this.coolingUntil.set(key, Date.now() + COOLDOWN_MS);
      questionRestockFailures.inc({ category: cell.category, reason: failureReason(error) });
      return counted(cell, { status: 'failed', inserted: 0 });
    } finally {
      stop();
    }
  }

  /**
   * The entry, called on each placement draw. Stops if enough questions are left, if a restock
   * of this cell is running, or if the cell is cooling down. Otherwise starts fill(). Never rejects.
   */
  async restock(cell: Cell, unseen: number): Promise<RestockOutcome> {
    if (unseen > RESTOCK_AT) return { status: 'stocked', inserted: 0 };

    const key = `${cell.lang}:${cell.level}:${cell.category}`;
    if (this.inFlight.has(key)) return counted(cell, { status: 'busy', inserted: 0 });
    if (Date.now() < (this.coolingUntil.get(key) ?? 0)) {
      return counted(cell, { status: 'cooling', inserted: 0 });
    }

    const job = this.fill(cell, key).finally(() => this.inFlight.delete(key));
    this.inFlight.set(key, job);
    return job;
  }
}
