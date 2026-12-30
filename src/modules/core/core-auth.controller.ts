import { Body, Logger, Query, Req, Res } from '@nestjs/common';
import { Request, Response } from 'express';
import { DefController, DefGet, DefPost } from '~/common/core/decorator';
import { openJson, sealJson } from '~/common/helpers/secret-box.helper';
import { AuthAdminService } from '../auth/service/auth-admin.service';
import { CoreClientService } from '../core-link/core-client.service';
import { adminWebUrl, randomToken, s256, safeReturnUrl } from '../core-link/core.rules';
import { CoreTicketDto } from './dto';
import { CoreAccountService } from './services/core-account.service';

const COOKIE = 'crm_core_login';
const FLOW_MS = 10 * 60_000;
interface Flow {
  state: string;
  nonce: string;
  verifier: string;
  challenge: string;
  returnUrl: string;
  exp: number;
}
const readCookie = (req: Request) =>
  (req.headers.cookie ?? '')
    .split(/;\s*/)
    .find(c => c.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);

/** Đăng nhập một lần qua Core (OpenID Connect, Authorization Code + PKCE). Máy chủ đổi mã, trình duyệt không cầm token của Core. */
@DefController('auth/core')
export class CoreAuthController {
  private readonly logger = new Logger(CoreAuthController.name);
  constructor(
    private readonly core: CoreClientService,
    private readonly accounts: CoreAccountService,
    private readonly auth: AuthAdminService,
  ) {}

  private cookie(res: Response, value: string, maxAge: number) {
    res.cookie(COOKIE, value, {
      httpOnly: true,
      sameSite: 'lax',
      secure: !!this.core.config?.redirectUri.startsWith('https:'),
      path: '/api/auth/core',
      maxAge,
    });
  }

  private toLogin(res: Response, message: string) {
    res.redirect(302, `${adminWebUrl()}/login?coreError=${encodeURIComponent(message)}`);
  }

  @DefGet('config') config() {
    const c = this.core.config;
    return {
      enabled: !!c,
      logoutUrl: c
        ? `${c.url}/connect/logout?${new URLSearchParams({ client_id: c.clientId, post_logout_redirect_uri: `${adminWebUrl()}/login` })}`
        : null,
    };
  }

  /** `challenge` là SHA-256 của chuỗi trang đăng nhập giữ, để chỉ trình duyệt đó đổi được vé. */
  @DefGet('start') start(
    @Query('returnUrl') returnUrl: string,
    @Query('challenge') challenge: string,
    @Res() res: Response,
  ) {
    const c = this.core.config;
    if (!c) return void this.toLogin(res, 'CRM chưa nối với Core');
    if (!/^[\w-]{43}$/.test(challenge ?? ''))
      return void this.toLogin(res, 'Vui lòng đăng nhập lại từ trang này');
    const f: Flow = {
      state: randomToken(),
      nonce: randomToken(),
      verifier: randomToken(),
      challenge,
      returnUrl: safeReturnUrl(returnUrl),
      exp: Date.now() + FLOW_MS,
    };
    this.cookie(res, sealJson(f, c.clientSecret), FLOW_MS);
    res.redirect(
      302,
      `${c.url}/connect/authorize?${new URLSearchParams({
        response_type: 'code',
        client_id: c.clientId,
        redirect_uri: c.redirectUri,
        scope: 'openid profile email',
        state: f.state,
        nonce: f.nonce,
        code_challenge: s256(f.verifier),
        code_challenge_method: 'S256',
      })}`,
    );
  }

  @DefGet('callback') async callback(
    @Query() q: Record<string, string>,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const raw = readCookie(req);
    this.cookie(res, '', 0);
    let f: Flow | null = null;
    try {
      f = raw ? openJson<Flow>(decodeURIComponent(raw), this.core.config?.clientSecret) : null;
    } catch {
      f = null;
    }
    if (!this.core.enabled || !f || f.exp < Date.now() || !q.state || q.state !== f.state)
      return void this.toLogin(res, 'Phiên đăng nhập đã hết hạn, vui lòng thử lại');
    if (q.error || !q.code)
      return void this.toLogin(
        res,
        q.error === 'access_denied'
          ? 'Bạn chưa được cấp quyền vào CRM ở Core'
          : 'Core không cho đăng nhập, vui lòng thử lại',
      );
    try {
      const id = await this.core.exchangeCode(q.code, f.verifier, f.nonce);
      const user = await this.accounts.forLogin(id);
      const ticket = await this.accounts.issueTicket(user.id!, id.sid ?? null, f.challenge);
      // Vé nằm sau dấu # nên không vào nhật ký máy chủ web hay tiêu đề Referer.
      res.redirect(
        302,
        `${adminWebUrl()}/login/core#${new URLSearchParams({ ticket, returnUrl: f.returnUrl })}`,
      );
    } catch (e: any) {
      const known = typeof e?.getStatus === 'function';
      if (!known) this.logger.warn(`Đăng nhập qua Core: ${e?.message}`);
      this.toLogin(res, known ? e.message : 'Không kết nối được Core, vui lòng thử lại');
    }
  }

  @DefPost('session') async session(@Body() dto: CoreTicketDto, @Req() req: Request) {
    const t = await this.accounts.redeemTicket(dto.ticket, dto.verifier);
    return this.auth.loginByCore(t.userId, t.coreSid, {
      ip: req.ip!,
      userAgent: req.headers['user-agent'] ?? '',
      tokenId: String(req.headers['tokenid'] ?? ''),
    });
  }
}
