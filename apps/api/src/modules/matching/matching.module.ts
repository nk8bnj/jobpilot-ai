import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { MatchingService } from './matching.service';

@Module({
  imports: [DatabaseModule],
  providers: [MatchingService],
  exports: [MatchingService],
})
export class MatchingModule {}
