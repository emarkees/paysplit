import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

@ApiTags('System')
@Controller()
export class AppController {
  @Get()
  @ApiOperation({ summary: 'API metadata endpoint' })
  getRoot() {
    return {
      service: 'PaySplit API',
      version: '1.0.0',
      docs: '/docs',
    };
  }
}
