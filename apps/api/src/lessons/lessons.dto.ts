import { createZodDto } from 'nestjs-zod';
import {
  AchievementListSchema,
  LessonCardSchema,
  LessonDiscussionSchema,
  LessonPageSchema,
  LessonQuerySchema,
  lessons,
  TodaySchema,
} from '@ft/shared';

/*
 * A DTO (Data Transfer Object) describes the shape of the data that comes
 * into the API or goes out of it, a bit like a printed order form.
 *
 * The shapes already exist as Zod schemas in @ft/shared, which the front uses
 * too. But Nest and Swagger need a class, not a schema, so createZodDto turns
 * each schema into a class. The {} bodies are empty because there is nothing
 * to add.
 */

// What goes out: these classes only document the answers in Swagger (/api/docs).
export class TodayDto extends createZodDto(TodaySchema) {}
export class LessonPageDto extends createZodDto(LessonPageSchema) {}
export class LessonCardDto extends createZodDto(LessonCardSchema) {}
export class AttemptReadDto extends createZodDto(lessons.player.AttemptReadSchema) {}
export class AttemptViewDto extends createZodDto(lessons.player.AttemptViewSchema) {}
export class PageResultDto extends createZodDto(lessons.player.PageResultSchema) {}
export class AchievementListDto extends createZodDto(AchievementListSchema) {}

// What comes in: the search params (?q=…&sort=…&page=…). Nest checks them
// against the schema before the controller receives them. Bad values are
// replaced, not refused: page=0 becomes 1 and sort=foo becomes position, so
// the search never answers 400.
export class LessonQueryDto extends createZodDto(LessonQuerySchema) {}

// The body of a start: { locale }, which fixes the attempt's mother tongue.
export class StartAttemptDto extends createZodDto(lessons.player.StartAttemptSchema) {}

// The body of a page: { attemptId, answers }, the answers by unit ref.
export class SubmitPageDto extends createZodDto(lessons.player.SubmitPageSchema) {}

// The body of a discussion message: { attemptId, message, history }, or a 400
// request.invalid.
export class LessonDiscussionDto extends createZodDto(LessonDiscussionSchema) {}
