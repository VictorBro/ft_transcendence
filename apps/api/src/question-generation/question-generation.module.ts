import { Module } from '@nestjs/common';

import { LlmModule } from '../llm/llm.module';
import { QuestionStockService } from './question-stock.service';

/**
 * Everything about writing new questions with the LLM.
 * Used by PlacementModule, which calls QuestionStockService.restock on each draw.
 */
@Module({
  imports: [LlmModule],
  providers: [QuestionStockService],
  exports: [QuestionStockService],
})
export class QuestionGenerationModule {}
