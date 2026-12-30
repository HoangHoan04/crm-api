import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response } from 'express';

/** Không ghi mật khẩu, mã, khóa ra nhật ký. */
const SECRET = /password|token|secret|ticket|verifier|^code$|^state$|otp/i;
const mask = (v: unknown) =>
  JSON.stringify(v, (k, x) => (k && typeof x === 'string' && SECRET.test(k) ? '***' : x));

@Injectable()
export class LoggerMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: Function) {
    console.log('---------LoggerMiddleware----------');
    if (req.body) {
      console.log('[BODY]', mask(req.body));
    }
    if (req.params) {
      console.log('[PARAMS]', mask(req.params));
    }
    if (req.query) {
      console.log('[QUERY]', mask(req.query));
    }
    console.log('-------------------');
    next();
  }
}
