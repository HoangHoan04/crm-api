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
  ChangeCloseDateDto,
  ChangeStageDto,
  CloseLostDto,
  CloseWonDto,
  CreateOpportunityDto,
  ForecastQueryDto,
  OpportunityFilterDto,
  ReopenDto,
  UpdateOpportunityDto,
} from '../dto';
import { OpportunityPoolService } from '../opportunity-pool.service';
import { OpportunityService } from '../opportunity.service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('opportunities')
export class AdminOpportunityController {
  constructor(
    private readonly service: OpportunityService,
    private readonly pool: OpportunityPoolService,
  ) {}

  @DefPost('', { summary: 'Tạo cơ hội' })
  create(@Body() dto: CreateOpportunityDto, @CurrentUser() user: UserDto) {
    return this.service.create(dto, user);
  }
  @DefPost('pagination') pagination(
    @Body() body: PaginationDto<OpportunityFilterDto>,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.pagination(body, user);
  }
  @DefPost('forecast', { summary: 'Dự báo doanh số gia quyền theo tháng' })
  forecast(@Body() q: ForecastQueryDto) {
    return this.service.forecast(q);
  }
  @DefGet('pool', { summary: 'Bể cơ hội bị bỏ quên (QT-26)' }) poolList() {
    return this.pool.list();
  }
  @DefPost(':id/claim', { summary: 'Nhận cơ hội từ bể chung' })
  claim(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.pool.claim(user, id);
  }
  @DefGet(':id') findOne(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.findOne(id, user);
  }
  @DefPatch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateOpportunityDto, @CurrentUser() user: UserDto) {
    return this.service.update(user, id, dto);
  }
  @DefPut(':id/stage')
  changeStage(@Param('id') id: string, @Body() dto: ChangeStageDto, @CurrentUser() user: UserDto) {
    return this.service.changeStage(user, id, dto);
  }
  @DefPut(':id/close-date')
  changeCloseDate(
    @Param('id') id: string,
    @Body() dto: ChangeCloseDateDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.changeCloseDate(user, id, dto);
  }
  @DefPut(':id/won')
  closeWon(@Param('id') id: string, @Body() dto: CloseWonDto, @CurrentUser() user: UserDto) {
    return this.service.closeWon(user, id, dto);
  }
  @DefPut(':id/lost')
  closeLost(@Param('id') id: string, @Body() dto: CloseLostDto, @CurrentUser() user: UserDto) {
    return this.service.closeLost(user, id, dto);
  }
  @DefPut(':id/reopen')
  reopen(@Param('id') id: string, @Body() dto: ReopenDto, @CurrentUser() user: UserDto) {
    return this.service.reopen(user, id, dto);
  }
  @DefDelete(':id') remove(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.softDelete(user, id);
  }
}
