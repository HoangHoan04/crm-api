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
import { UserDto } from '~/dto';
import {
  MembershipConfigDto,
  SaveTierDto,
  SetTierDto,
  TierService,
} from '../services/tier.service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('membership')
export class AdminMembershipController {
  constructor(private readonly service: TierService) {}
  @DefGet('tiers') list() {
    return this.service.list();
  }
  @DefPost('tiers') create(@Body() dto: SaveTierDto, @CurrentUser() user: UserDto) {
    return this.service.save(user, dto);
  }
  @DefPut('tiers/:id') update(
    @Param('id') id: string,
    @Body() dto: SaveTierDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.save(user, dto, id);
  }
  @DefDelete('tiers/:id') remove(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.remove(user, id);
  }
  @DefPut('config') config(@Body() dto: MembershipConfigDto, @CurrentUser() user: UserDto) {
    return this.service.saveConfig(user, dto);
  }
  @DefPost('review', { summary: 'Xét hạng ngay cho mọi khách' }) review() {
    return this.service.runNow();
  }
  @DefPut('customers/:id', { summary: 'Xếp hạng tay' }) setTier(
    @Param('id') id: string,
    @Body() dto: SetTierDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.setManual(user, id, dto);
  }
}

/** Phần ai cũng xem được: hạng của khách và danh sách hạng để chọn. */
@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('customer-tiers')
export class AdminCustomerTierController {
  constructor(private readonly service: TierService) {}
  @DefGet('select-box') selectBox() {
    return this.service.selectBox();
  }
  @DefGet('customers/:id') forCustomer(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.forCustomer(user, id);
  }
}
