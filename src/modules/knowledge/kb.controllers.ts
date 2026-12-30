import { Body, Param, Query, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';
import {
  CurrentUser,
  DefController,
  DefDelete,
  DefGet,
  DefPost,
  DefPut,
} from '~/common/core/decorator';
import { JwtAuthGuard, PermissionGuard } from '~/common/guards';
import { PaginationDto, UserDto } from '~/dto';
import { CompanyProfileService } from '../app-setting/company-profile.service';
import { esc, sendBrandPage } from '../public/page';
import { renderArticle } from './kb.rules';
import { ArticleFilterDto, helpUrl, KnowledgeService, SaveArticleDto } from './kb.service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('knowledge')
export class AdminKnowledgeController {
  constructor(private readonly service: KnowledgeService) {}
  @DefPost('pagination') list(@Body() body: PaginationDto<ArticleFilterDto>) {
    return this.service.list(body);
  }
  @DefGet('categories') categories() {
    return this.service.categories();
  }
  @DefPost('') create(@Body() dto: SaveArticleDto, @CurrentUser() user: UserDto) {
    return this.service.save(user, dto);
  }
  @DefPut(':id') update(
    @Param('id') id: string,
    @Body() dto: SaveArticleDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.save(user, dto, id);
  }
  @DefDelete(':id') remove(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.remove(user, id);
  }
}

/** Phần mọi nhân viên dùng khi trả lời khách, tách riêng để cấp quyền riêng. */
@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('canned-answers')
export class AdminCannedAnswerController {
  constructor(private readonly service: KnowledgeService) {}
  @DefGet('') search(@Query('keyword') keyword?: string) {
    return this.service.search(keyword);
  }
  @DefPut(':id/used') used(@Param('id') id: string) {
    return this.service.used(id);
  }
}

const VOTE_JS = `document.querySelectorAll('[data-v]').forEach(function(b){b.onclick=function(){fetch(location.pathname.replace(/\\/$/,'')+'/vote',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({helpful:b.dataset.v==='1'})});document.getElementById('vote').textContent='Cảm ơn bạn đã góp ý.'}})`;

/** Trang khách tự tra cứu, không cần đăng nhập. */
@DefController('help')
export class PublicHelpController {
  constructor(
    private readonly service: KnowledgeService,
    private readonly company: CompanyProfileService,
  ) {}

  @DefGet('') async index(@Query('q') q: string, @Res() res: Response) {
    const kw = typeof q === 'string' ? q.slice(0, 100) : '';
    const [rows, brand] = await Promise.all([this.service.publicList(kw), this.company.get()]);
    const groups = new Map<string, typeof rows>();
    for (const a of rows) groups.set(a.category, [...(groups.get(a.category) ?? []), a]);
    const body = `<section class="card"><h1>Hỏi đáp và hướng dẫn</h1>
<form method="get" class="row" role="search"><input name="q" type="search" value="${esc(kw)}" aria-label="Tìm trong hướng dẫn" placeholder="Bạn cần tìm gì?" style="flex:1;min-width:200px"><button>Tìm</button></form></section>
${[...groups].map(([c, list]) => `<section class="card"><h2>${esc(c || 'Chung')}</h2><ul>${list.map(a => `<li><a href="${esc(helpUrl(a.slug))}">${esc(a.title)}</a></li>`).join('')}</ul></section>`).join('')}
${rows.length ? '' : `<section class="card"><p>${kw ? 'Không tìm thấy bài nào khớp. Hãy thử từ khác hoặc liên hệ với chúng tôi.' : 'Chưa có bài hướng dẫn nào.'}</p></section>`}`;
    sendBrandPage(res, { title: 'Hỏi đáp và hướng dẫn', brand, body });
  }

  @DefGet(':slug') async article(@Param('slug') slug: string, @Res() res: Response) {
    const [a, brand] = await Promise.all([this.service.publicArticle(slug), this.company.get()]);
    const back = `<p><a href="${esc(helpUrl())}">Tất cả hướng dẫn</a></p>`;
    if (!a)
      return void sendBrandPage(res, {
        title: 'Không tìm thấy bài',
        brand,
        status: 404,
        body: `<section class="card"><h1>Không tìm thấy bài</h1>${back}</section>`,
      });
    sendBrandPage(res, {
      title: a.title,
      brand,
      script: VOTE_JS,
      body: `${back}<article class="card"><h1>${esc(a.title)}</h1>${renderArticle(a.content)}</article><section class="card" id="vote"><p>Bài này có giúp được bạn không?</p><div class="row"><button class="alt" data-v="1">Có</button><button class="alt" data-v="0">Chưa</button></div></section>`,
    });
  }

  @DefPost(':slug/vote') vote(@Param('slug') slug: string, @Body() body: { helpful?: boolean }) {
    return this.service.vote(slug, body?.helpful === true);
  }
}
