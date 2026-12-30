import { Body, HttpException, Param, Query, Res, UseGuards } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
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
import { esc, POST_JS, sendBrandPage } from '../public/page';
import { InviteFilterDto, NpsService, SaveSurveyDto } from './nps.service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('nps-surveys')
export class AdminNpsController {
  constructor(private readonly service: NpsService) {}
  @DefPost('pagination') list(@Body() body: PaginationDto<object>) {
    return this.service.list(body);
  }
  @DefPost('preview', { summary: 'Đếm số khách sẽ được hỏi' }) preview(@Body() dto: SaveSurveyDto) {
    return this.service.preview(dto);
  }
  @DefPost('') create(@Body() dto: SaveSurveyDto, @CurrentUser() user: UserDto) {
    return this.service.save(user, dto);
  }
  @DefGet(':id') detail(@Param('id') id: string) {
    return this.service.detail(id);
  }
  @DefPut(':id') update(
    @Param('id') id: string,
    @Body() dto: SaveSurveyDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.save(user, dto, id);
  }
  @DefDelete(':id') remove(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.remove(user, id);
  }
  @DefPut(':id/start') start(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.start(user, id);
  }
  @DefPut(':id/stop') stop(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.stop(user, id);
  }
  @DefPost(':id/responses/pagination') responses(
    @Param('id') id: string,
    @Body() body: PaginationDto<InviteFilterDto>,
  ) {
    return this.service.responses(id, body);
  }
}

export class NpsAnswerDto {
  @ApiProperty() @IsInt() @Min(0) @Max(10) score: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) comment?: string;
}

const STYLE = `<style>.s{display:grid;grid-template-columns:repeat(11,1fr);gap:6px;margin:16px 0 6px;border:0;padding:0}.s label{margin:0}.s input{position:absolute;opacity:0;width:1px}.s span{display:block;text-align:center;padding:12px 0;border:1px solid #d1d5db;border-radius:8px;cursor:pointer;font-weight:600}.s input:checked+span{background:var(--c);border-color:var(--c);color:#fff}.s input:focus-visible+span{outline:3px solid #93c5fd}.ends{display:flex;justify-content:space-between}@media(max-width:560px){.s{grid-template-columns:repeat(6,1fr)}}</style>`;

@DefController('nps')
export class PublicNpsController {
  constructor(private readonly service: NpsService) {}

  @DefGet(':token') async view(
    @Param('token') token: string,
    @Query('d') d: string,
    @Res() res: Response,
  ) {
    try {
      const i = await this.service.publicInfo(token);
      const thanks = `<h1>Cảm ơn bạn</h1><p>Chúng tôi đã nhận được đánh giá của bạn.</p>`;
      const form = `<form id="f"><h1>${esc(i.question)}</h1><fieldset class="s"><legend class="soft">Chọn điểm từ 0 đến 10</legend>${Array.from({ length: 11 }, (_, n) => `<label><input type="radio" name="score" value="${n}" required${d === String(n) ? ' checked' : ''}><span>${n}</span></label>`).join('')}</fieldset><p class="soft ends"><span>0: không bao giờ</span><span>10: chắc chắn có</span></p><label>Vì sao bạn chọn điểm này?<textarea name="comment" rows="4" maxlength="2000"></textarea></label><button>Gửi đánh giá</button><p class="err" role="alert"></p></form>`;
      sendBrandPage(res, {
        title: 'Khảo sát',
        brand: i.brand,
        body: `${STYLE}<section class="card" id="box">${i.answered ? thanks : form}</section>`,
        script: i.answered
          ? undefined
          : `${POST_JS}\nvar f=document.getElementById('f');busy(f,function(){return post('',{score:Number(f.elements.score.value),comment:f.elements.comment.value||undefined}).then(function(){document.getElementById('box').innerHTML=${JSON.stringify(thanks)}})});`,
      });
    } catch (e) {
      if (!(e instanceof HttpException)) throw e;
      sendBrandPage(res, {
        title: 'Khảo sát không còn hiệu lực',
        brand: {},
        status: 404,
        body: '<section class="card"><h1>Khảo sát không còn hiệu lực</h1><p>Đường dẫn sai hoặc khảo sát đã đóng.</p></section>',
      });
    }
  }

  @DefPost(':token') answer(@Param('token') token: string, @Body() dto: NpsAnswerDto) {
    return this.service.answer(token, dto.score, dto.comment);
  }
}
