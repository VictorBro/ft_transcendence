import { createZodDto } from 'nestjs-zod';
import { SpeechInfoSchema, SpeechQuerySchema } from '@ft/shared';

// The query string of GET /speech, checked by the global CodeValidationPipe like a body.
export class SpeechQueryDto extends createZodDto(SpeechQuerySchema) {}
// What goes out: only documents the answer in Swagger, as tutor.dto.ts does.
export class SpeechInfoDto extends createZodDto(SpeechInfoSchema) {}
