import { Body, Param, UseGuards } from '@nestjs/common';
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
import { CodeFilterDto, CreateCodesDto, PromotionFilterDto, SavePromotionDto } from './dto';
import { PromotionService } from './promotion.service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('promotions')
export class AdminPromotionController {
  constructor(private readonly service: PromotionService) {}
  @DefPost('', { summary: 'Tạo chương trình khuyến mại' }) create(
    @Body() dto: SavePromotionDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.create(this.service.saveDto(dto), user);
  }
  @DefPost('pagination') pagination(@Body() body: PaginationDto<PromotionFilterDto>) {
    return this.service.list(body);
  }
  @DefGet(':id', { summary: 'Chi tiết kèm số lượt dùng, tiền đã giảm, doanh thu' }) findOne(
    @Param('id') id: string,
  ) {
    return this.service.detail(id);
  }
  @DefPut(':id') update(
    @Param('id') id: string,
    @Body() dto: SavePromotionDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.update(user, id, this.service.saveDto(dto));
  }
  @DefPut('activate/:id') activate(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.setActive(user, id, true);
  }
  @DefPut('deactivate/:id') deactivate(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.setActive(user, id, false);
  }
  @DefDelete(':id') remove(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.softDelete(user, id);
  }
  @DefPost(':id/codes', { summary: 'Đặt một mã hoặc sinh nhiều mã' }) codes(
    @Param('id') id: string,
    @Body() dto: CreateCodesDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.createCodes(user, id, dto);
  }
  @DefPost(':id/codes/pagination') listCodes(
    @Param('id') id: string,
    @Body() body: PaginationDto<CodeFilterDto>,
  ) {
    return this.service.listCodes(id, body);
  }
  @DefPut('codes/:codeId/activate') openCode(
    @Param('codeId') id: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.setCodeActive(user, id, true);
  }
  @DefPut('codes/:codeId/deactivate') lockCode(
    @Param('codeId') id: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.setCodeActive(user, id, false);
  }
}
