import { Body, HttpException, Param, Req, Res } from '@nestjs/common';
import { Request, Response } from 'express';
import { DefController, DefGet, DefPost } from '~/common/core/decorator';
import { sendBrandPage } from '../../public/page';
import { QuoteAskDto, QuoteDecideDto } from '../dto';
import { QUOTE_JS, quoteBody } from '../public-quote.page';
import { QuoteLinkService } from '../services/quote-link.service';

/** Trang báo giá cho khách, mở bằng đường dẫn riêng, không cần đăng nhập. */
@DefController('quote')
export class PublicQuoteController {
  constructor(private readonly service: QuoteLinkService) {}

  @DefGet(':token') async view(@Param('token') token: string, @Res() res: Response) {
    try {
      const d = await this.service.publicData(token);
      sendBrandPage(res, {
        title: `Báo giá ${d.code}`,
        brand: d.company,
        body: quoteBody(d),
        script: QUOTE_JS,
      });
    } catch (e) {
      if (!(e instanceof HttpException)) throw e;
      sendBrandPage(res, {
        title: 'Không mở được báo giá',
        brand: {},
        status: 404,
        body: '<section class="card"><h1>Không mở được báo giá</h1><p>Đường dẫn sai hoặc đã được thu hồi. Vui lòng liên hệ người bán.</p></section>',
      });
    }
  }
  @DefPost(':token/view') viewed(@Param('token') token: string) {
    return this.service.viewed(token);
  }
  @DefPost(':token/ask') ask(@Param('token') token: string, @Body() dto: QuoteAskDto) {
    return this.service.ask(token, dto.name, dto.text);
  }
  @DefPost(':token/decide') decide(
    @Param('token') token: string,
    @Body() dto: QuoteDecideDto,
    @Req() req: Request,
  ) {
    return this.service.decide(token, dto, `${req.ip}, ${req.headers['user-agent'] ?? ''}`);
  }
}
