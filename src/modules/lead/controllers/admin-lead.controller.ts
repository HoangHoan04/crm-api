import { Body, Param, UseGuards } from '@nestjs/common';
import {
  CurrentUser,
  DefController,
  DefDelete,
  DefGet,
  DefPatch,
  DefPost,
  DefPut,
} from '~/common/core/decorator';
import { JwtAuthGuard, PermissionGuard } from '~/common/guards';
import { PaginationDto, UserDto } from '~/dto';
import {
  AssignLeadDto,
  ConvertLeadDto,
  CreateLeadDto,
  DisqualifyLeadDto,
  LeadFilterDto,
  NurtureLeadDto,
  UpdateLeadDto,
} from '../dto';
import { LeadService } from '../lead.service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('leads')
export class AdminLeadController {
  constructor(private readonly service: LeadService) {}

  @DefPost('', { summary: 'Tạo tiềm năng; trả kèm hồ sơ có thể trùng' })
  create(@Body() dto: CreateLeadDto, @CurrentUser() user: UserDto) {
    return this.service.create(dto, user);
  }
  @DefPost('pagination') pagination(
    @Body() body: PaginationDto<LeadFilterDto>,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.pagination(body, user);
  }
  @DefGet(':id') findOne(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.findOne(id, user);
  }
  @DefPatch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateLeadDto, @CurrentUser() user: UserDto) {
    return this.service.update(user, id, dto);
  }
  @DefPut(':id/assign')
  assign(@Param('id') id: string, @Body() dto: AssignLeadDto, @CurrentUser() user: UserDto) {
    return this.service.assign(user, id, dto);
  }
  @DefPut(':id/contacted') contacted(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.markContacted(user, id);
  }
  @DefPut(':id/qualify') qualify(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.qualify(user, id);
  }
  @DefPut(':id/nurture')
  nurture(@Param('id') id: string, @Body() dto: NurtureLeadDto, @CurrentUser() user: UserDto) {
    return this.service.nurture(user, id, dto);
  }
  @DefPut(':id/disqualify')
  disqualify(
    @Param('id') id: string,
    @Body() dto: DisqualifyLeadDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.disqualify(user, id, dto);
  }
  @DefPost(':id/convert', { summary: 'Chuyển đổi thành khách hàng, liên hệ, cơ hội' })
  convert(@Param('id') id: string, @Body() dto: ConvertLeadDto, @CurrentUser() user: UserDto) {
    return this.service.convert(user, id, dto);
  }
  @DefDelete(':id') remove(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.softDelete(user, id);
  }
}
