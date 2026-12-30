import {
  ArgumentsHost,
  CanActivate,
  Catch,
  ExceptionFilter,
  ExecutionContext,
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiException } from '~/common/systems/exceptions';
import { CoreClientService } from '../core-link/core-client.service';
import { CoreAccountService } from './services/core-account.service';

const ACT = 'core:act';
/** Đường dẫn dành cho hệ thống (`service`) hay thay mặt người dùng (`user`). */
export const CoreAct = (act: 'user' | 'service') => SetMetadata(ACT, act);

/** Chỉ Core gọi được, bằng token Core ký cho đúng việc này. */
@Injectable()
export class CoreCallGuard implements CanActivate {
  constructor(
    private readonly core: CoreClientService,
    private readonly accounts: CoreAccountService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext) {
    if (!this.core.enabled) throw new NotFoundException('CRM chưa nối với Core');
    const act = this.reflector.get<'user' | 'service'>(ACT, ctx.getHandler());
    if (!act) return false;
    const req = ctx.switchToHttp().getRequest();
    const m = /^Bearer (\S+)$/i.exec(req.headers.authorization ?? '');
    if (!m) throw new UnauthorizedException('Thiếu token của Core');
    const p = await this.core.verifyModuleCall(m[1], act);
    if (act === 'user') {
      const user = await this.accounts.actingUser(p.sub);
      if (!user)
        throw new ForbiddenException({
          code: 'NO_ACCOUNT',
          message: 'Bạn chưa có tài khoản ở CRM',
        });
      req.user = user;
    }
    return true;
  }
}

const CODES: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
};

/** Lỗi trả cho Core theo giao ước: `{ code, message }`, không lộ chi tiết bên trong. */
@Catch()
export class CoreExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('CoreApi');
  catch(e: any, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse();
    const status =
      e instanceof HttpException
        ? e.getStatus()
        : e instanceof ApiException
          ? (e.httpCode ?? 400)
          : 500;
    const body: any = e instanceof HttpException ? e.getResponse() : null;
    if (status >= 500) this.logger.error(e?.stack ?? e);
    let message =
      status >= 500 ? 'CRM gặp lỗi, vui lòng thử lại sau' : body?.message || e.message || 'Lỗi';
    if (e?.messages)
      message = Object.entries(e.messages)
        .map(([k, v]) => `${k}${v}`)
        .join('; ');
    res.status(status).json({ code: body?.code || CODES[status] || 'ERROR', message });
  }
}
