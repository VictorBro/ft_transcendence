import { Module } from '@nestjs/common';

import { SpeechController } from './speech.controller';
import { SpeechService } from './speech.service';

@Module({
  // RedisModule is global and ConfigModule too: nothing to import.
  controllers: [SpeechController],
  providers: [SpeechService],
})
export class SpeechModule {}
