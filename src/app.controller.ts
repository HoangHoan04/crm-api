import { Controller, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { NO_CONTENT_ROUTES } from './common/constants';
import { DefGet } from './common/core/decorator';

@ApiTags('Root')
@Controller({ path: '/', version: '1.00' })
export class AppController {
  @DefGet()
  root() {
    return { message: 'API is running' };
  }

  @DefGet(NO_CONTENT_ROUTES)
  noContent(@Res() res: Response) {
    res.status(204).send();
  }
}
