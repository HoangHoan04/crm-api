import { Body, Headers, Param, Query, Req, Res, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'crypto';
import { Request, Response } from 'express';
import { DefController, DefGet, DefPost } from '~/common/core/decorator';
import { CallEventDto } from '../call-center/dto';
import { CallService } from '../call-center/services/call.service';
import { MarketplaceSyncService } from '../channel/services/marketplace-sync.service';
import { SepayEventDto } from '../finance/dto';
import { verifySepay } from '../finance/sepay';
import { BankService } from '../finance/services/bank.service';
import { SubmitWebFormDto } from '../lead/dto';
import { WebFormService } from '../lead/web-form.service';
import { MessagingService } from '../privacy/services/messaging.service';

const page = (title: string, body: string) =>
  `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title>` +
  `<body style="font-family:system-ui,sans-serif;max-width:30rem;margin:15vh auto;padding:0 1rem;line-height:1.5"><h1 style="font-size:1.4rem">${title}</h1>${body}</body></html>`;
const esc = (s: string) =>
  s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Địa chỉ công khai, không cần đăng nhập: biểu mẫu web, đường dẫn trong tin, sự kiện tổng đài. */
@DefController('')
export class PublicController {
  constructor(
    private readonly forms: WebFormService,
    private readonly messaging: MessagingService,
    private readonly calls: CallService,
    private readonly marketplace: MarketplaceSyncService,
    private readonly bank: BankService,
  ) {}

  @DefGet('forms/:key') form(@Param('key') key: string) {
    return this.forms.publicInfo(key);
  }

  @DefPost('forms/:key') submit(@Param('key') key: string, @Body() dto: SubmitWebFormDto) {
    return this.forms.submit(key, dto);
  }

  /** Đếm bấm rồi chuyển tới địa chỉ thật đã lưu trong tin. */
  @DefGet('t/:id/:index') async click(
    @Param('id') id: string,
    @Param('index') index: string,
    @Res() res: Response,
  ) {
    const url = await this.messaging.click(id, Number(index));
    // Không trả về res: ResolvePromisesInterceptor sẽ duyệt cả đối tượng phản hồi và làm sập tiến trình.
    if (url) res.redirect(302, url);
    else res.status(404).type('html').send(page('Đường dẫn không còn hiệu lực', ''));
  }

  /** Mở trang chưa rút ngay, vì trình quét thư hay tự mở đường dẫn; khách bấm nút mới rút. */
  @DefGet('u/:id') unsubscribePage(@Res() res: Response) {
    res
      .type('html')
      .send(
        page(
          'Từ chối nhận tin',
          '<p>Bấm nút dưới đây, chúng tôi sẽ ngừng gửi tin quảng cáo qua kênh này ngay.</p><form method="post"><button style="font-size:1rem;padding:.6rem 1.2rem">Từ chối nhận tin</button></form>',
        ),
      );
  }

  @DefPost('u/:id') async unsubscribe(@Param('id') id: string, @Res() res: Response) {
    const ok = await this.messaging.unsubscribe(id);
    res
      .status(ok ? 200 : 404)
      .type('html')
      .send(
        ok
          ? page('Đã ghi nhận', '<p>Bạn sẽ không nhận tin quảng cáo qua kênh này nữa.</p>')
          : page('Đường dẫn không còn hiệu lực', ''),
      );
  }

  /** Sàn gọi về sau khi người bán cấp quyền. Shopee nhận mã trạng thái trong đường dẫn, sàn khác qua tham số. */
  @DefGet(['marketplace/callback', 'marketplace/callback/:state']) async marketplaceCallback(
    @Param('state') state: string,
    @Query() query: Record<string, string>,
    @Res() res: Response,
  ) {
    try {
      const name = await this.marketplace.callback(state || query.state, query);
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

  /** Giao dịch ngân hàng từ SePay; phải trả đúng {"success": true}. */
  @DefPost('bank/sepay') sepay(@Req() req: Request, @Body() dto: SepayEventDto) {
    if (!verifySepay(req.headers, (req as any).rawBody)) throw new UnauthorizedException();
    return this.bank.sepay(dto);
  }

  /** Sự kiện từ nhà cung cấp tổng đài; chưa đặt khóa thì đóng hẳn. */
  @DefPost('calls/events') callEvent(
    @Headers('x-webhook-secret') secret: string,
    @Body() dto: CallEventDto,
  ) {
    const want = Buffer.from(process.env.CALL_WEBHOOK_SECRET || '');
    const got = Buffer.from(secret || '');
    if (!want.length || want.length !== got.length || !timingSafeEqual(want, got))
      throw new UnauthorizedException();
    return this.calls.handleEvent(dto);
  }
}
