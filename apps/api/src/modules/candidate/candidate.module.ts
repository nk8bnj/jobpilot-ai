import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { CandidateService } from './candidate.service';

@Module({
  imports: [DatabaseModule],
  providers: [CandidateService],
  exports: [CandidateService],
})
export class CandidateModule {}
