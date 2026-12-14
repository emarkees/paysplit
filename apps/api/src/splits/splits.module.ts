import { Module } from '@nestjs/common';
import { SplitExecutionService } from './split-execution.service';
import { SplitRulesController } from './split-rules.controller';
import { SplitRulesService } from './split-rules.service';
import { SplitsController } from './splits.controller';

@Module({
  controllers: [SplitRulesController, SplitsController],
  providers: [SplitRulesService, SplitExecutionService],
  exports: [SplitRulesService, SplitExecutionService],
})
export class SplitsModule {}
