import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createPublicKey } from 'crypto';
import { coreConfig, CoreIdentity } from './core.rules';

const JWKS_RETRY_MS = 60_000;
const TIMEOUT_MS = 10_000;

export class CoreError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

/** Nói chuyện với Core Platform: kiểm chữ ký token, lấy token máy và gọi API của Core. */
@Injectable()
export class CoreClientService {
  private readonly logger = new Logger(CoreClientService.name);
  private readonly jwt = new JwtService({});
  private keys = new Map<string, string>();
  private keysAt = 0;
  private token: { value: string; until: number } | null = null;

  get config() {
    return coreConfig();
  }
  get enabled() {
    return !!this.config;
  }

  private async loadKeys() {
    // Gặp mã khóa lạ thì tải lại, nhưng không quá một lần mỗi phút để không bị lợi dụng dội Core.
    if (Date.now() - this.keysAt < JWKS_RETRY_MS) return;
    this.keysAt = Date.now();
    try {
      const res = await fetch(`${this.config!.internalUrl}/.well-known/jwks.json`, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body: any = await res.json();
      const next = new Map<string, string>();
      for (const k of body?.keys ?? [])
        if (k.kty === 'RSA' && k.kid && (!k.use || k.use === 'sig'))
          next.set(
            k.kid,
            createPublicKey({ key: k, format: 'jwk' })
              .export({ type: 'spki', format: 'pem' })
              .toString(),
          );
      if (next.size) this.keys = next;
    } catch (e: any) {
      if (!this.keys.size) this.keysAt = 0;
      this.logger.warn(`Không tải được khóa ký của Core: ${e?.message}`);
    }
  }

  /** Kiểm chữ ký, nơi cấp, nơi nhận và hạn. */
  async verify(token: string): Promise<any> {
    const c = this.config;
    if (!c) throw new UnauthorizedException('Chưa nối Core');
    try {
      const header = this.jwt.decode(token, { complete: true })?.header;
      if (header?.alg !== 'RS256' || !header.kid) throw new Error('bad header');
      if (!this.keys.has(header.kid)) await this.loadKeys();
      const publicKey = this.keys.get(header.kid);
      if (!publicKey) throw new Error('unknown kid');
      const p = await this.jwt.verifyAsync(token, {
        publicKey,
        algorithms: ['RS256'],
        issuer: c.url,
        audience: c.clientId,
        clockTolerance: 30,
      });
      if (!p.exp) throw new Error('no exp');
      return p;
    } catch {
      throw new UnauthorizedException('Token của Core không hợp lệ');
    }
  }

  /** Token Core gửi kèm khi gọi sang CRM. id_token có cùng nơi nhận nên phải phân biệt bằng token_use. */
  async verifyModuleCall(token: string, act: 'user' | 'service') {
    const p = await this.verify(token);
    if (p.token_use !== 'module_call' || p.act !== act || (act === 'user' && !p.sub))
      throw new UnauthorizedException('Token của Core không dùng được cho việc này');
    return p as { sub: string };
  }

  async exchangeCode(code: string, verifier: string, nonce: string): Promise<CoreIdentity> {
    const c = this.config!;
    const body = await this.tokenRequest({
      grant_type: 'authorization_code',
      code,
      redirect_uri: c.redirectUri,
      code_verifier: verifier,
    });
    const id = await this.verify(body.id_token);
    if (id.nonce !== nonce || !id.sub || id.token_use === 'module_call')
      throw new UnauthorizedException('Token của Core không hợp lệ');
    return id;
  }

  private async tokenRequest(form: Record<string, string>) {
    const c = this.config!;
    const res = await fetch(`${c.internalUrl}/connect/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        ...form,
        client_id: c.clientId,
        client_secret: c.clientSecret,
      }).toString(),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body: any = await res.json().catch(() => ({}));
    if (!res.ok)
      throw new CoreError(
        body.error_description || `Core trả về ${res.status}`,
        res.status,
        body.error,
      );
    return body;
  }

  private async machineToken() {
    if (this.token && this.token.until > Date.now()) return this.token.value;
    const b = await this.tokenRequest({ grant_type: 'client_credentials' });
    this.token = {
      value: b.access_token,
      until: Date.now() + (Number(b.expires_in ?? 300) - 60) * 1000,
    };
    return this.token.value;
  }

  /** Gọi API của Core bằng danh nghĩa phân hệ. Token bị thu hồi giữa chừng thì xin lại một lần. */
  async call<T = any>(
    method: 'GET' | 'POST',
    path: string,
    body?: unknown,
    timeout = TIMEOUT_MS,
  ): Promise<T> {
    const c = this.config;
    if (!c) throw new CoreError('Chưa nối Core', 503, 'NOT_CONFIGURED');
    const form = body instanceof FormData;
    for (let retry = false; ; retry = true) {
      const res = await fetch(`${c.internalUrl}/api${path}`, {
        method,
        headers: {
          authorization: `Bearer ${await this.machineToken()}`,
          ...(body && !form ? { 'content-type': 'application/json' } : {}),
        },
        body: body ? (form ? (body as FormData) : JSON.stringify(body)) : undefined,
        signal: AbortSignal.timeout(timeout),
      });
      if (res.status === 401 && !retry) {
        this.token = null;
        continue;
      }
      const data: any = await res.json().catch(() => null);
      if (!res.ok)
        throw new CoreError(data?.message || `Core trả về ${res.status}`, res.status, data?.code);
      return data as T;
    }
  }
}
