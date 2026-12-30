import { Body, Headers, Param, Query, Req, Res, UnauthorizedException } from '@nestjs/common';
import { Response } from 'express';
import { DefController, DefGet, DefPost } from '~/common/core/decorator';
import { esc, page } from '../public/page';
import { InboxChannelService } from './channel.service';
import { ChatStartDto, SendTextDto } from './dto';
import { parseFacebook, parseZalo, verifyFacebook, verifyZalo } from './inbox.rules';
import { InboxIntakeService } from './intake.service';
import { WebChatService } from './web-chat.service';
import { WIDGET_JS } from './widget';

/** Địa chỉ nhận sự kiện Facebook, Zalo và ô chat website. */
@DefController('inbox')
export class PublicInboxController {
  constructor(
    private readonly intake: InboxIntakeService,
    private readonly channels: InboxChannelService,
    private readonly chat: WebChatService,
  ) {}

  /** Facebook kiểm địa chỉ khi khai báo: phải trả nguyên văn mã thử. */
  @DefGet('facebook') facebookVerify(@Query() q: Record<string, string>, @Res() res: Response) {
    const ok =
      !!process.env.FB_VERIFY_TOKEN &&
      q['hub.mode'] === 'subscribe' &&
      q['hub.verify_token'] === process.env.FB_VERIFY_TOKEN;
    res
      .status(ok ? 200 : 403)
      .type('text')
      .send(ok ? String(q['hub.challenge'] ?? '') : '');
  }

  @DefPost('facebook') async facebook(
    @Req() req: any,
    @Headers('x-hub-signature-256') sig: string,
    @Body() body: any,
  ) {
    if (!verifyFacebook(req.rawBody, sig, process.env.FB_APP_SECRET))
      throw new UnauthorizedException();
    await this.intake.enqueue(parseFacebook(body));
    return { success: true };
  }

  @DefPost('zalo') async zalo(
    @Req() req: any,
    @Headers('x-zevent-signature') sig: string,
    @Body() body: any,
  ) {
    const { ZALO_APP_ID, ZALO_OA_SECRET } = process.env;
    if (!verifyZalo(req.rawBody, sig, body, ZALO_APP_ID, ZALO_OA_SECRET))
      throw new UnauthorizedException();
    await this.intake.enqueue(parseZalo(body));
    return { success: true };
  }

  @DefGet('zalo/callback') async zaloCallback(
    @Query() q: Record<string, string>,
    @Res() res: Response,
  ) {
    try {
      const name = await this.channels.zaloCallback(q);
      res
        .type('html')
        .send(page('Đã kết nối', `<p>${esc(name)} đã nối với CRM. Bạn đóng trang này được.</p>`));
    } catch (e: any) {
      res
        .status(400)
        .type('html')
        .send(page('Chưa kết nối được', `<p>${esc(String(e?.message ?? 'Lỗi'))}</p>`));
    }
  }

  @DefGet('widget.js') widget(@Res() res: Response) {
    res
      .type('application/javascript')
      .set('Cache-Control', 'public, max-age=3600')
      .set('Cross-Origin-Resource-Policy', 'cross-origin')
      .send(WIDGET_JS);
  }

  @DefGet('web/:key') info(@Param('key') key: string) {
    return this.chat.info(key);
  }
  @DefPost('web/:key/start') start(@Param('key') key: string, @Body() dto: ChatStartDto) {
    return this.chat.start(key, dto);
  }
  @DefGet('web/:key/messages') poll(
    @Param('key') key: string,
    @Headers('x-chat-token') token: string,
  ) {
    return this.chat.poll(key, token);
  }
  @DefPost('web/:key/messages') send(
    @Param('key') key: string,
    @Headers('x-chat-token') token: string,
    @Body() dto: SendTextDto,
  ) {
    return this.chat.send(key, token, dto);
  }
}
