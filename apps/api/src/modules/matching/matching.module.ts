import { MockModel } from '../ai/mock-model';
import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { MatchingService } from './matching.service';

@Module({
  imports: [DatabaseModule],
  providers: [MatchingService, MockModel],
  exports: [MatchingService],
})
export class MatchingModule {}
