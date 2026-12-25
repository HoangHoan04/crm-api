import { Body, Param, Query, UseGuards } from '@nestjs/common';
import { CurrentUser, DefController, DefGet, DefPatch, DefPost } from '~/common/core/decorator';
import { JwtAuthGuard, PermissionGuard } from '~/common/guards';
import { PaginationDto, UserDto } from '~/dto';
import {
  ClaimFilterDto,
  CreateClaimDto,
  RegisterWarrantyDto,
  UpdateClaimDto,
  WarrantyFilterDto,
} from '../dto';
import { WarrantyService } from '../warranty.service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('warranties')
export class AdminWarrantyController {
  constructor(private readonly service: WarrantyService) {}
  @DefPost('') register(@Body() dto: RegisterWarrantyDto, @CurrentUser() user: UserDto) {
    return this.service.register(user, dto);
  }
  @DefPost('pagination') pagination(@Body() body: PaginationDto<WarrantyFilterDto>) {
    return this.service.pagination(body);
  }
  @DefGet('lookup') lookup(@Query('serialNo') serialNo: string) {
    return this.service.lookup(serialNo ?? '');
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('warranty-claims')
export class AdminWarrantyClaimController {
  constructor(private readonly service: WarrantyService) {}
  @DefPost('') create(@Body() dto: CreateClaimDto, @CurrentUser() user: UserDto) {
    return this.service.createClaim(user, dto);
  }
  @DefPost('pagination') pagination(@Body() body: PaginationDto<ClaimFilterDto>) {
    return this.service.claimPagination(body);
  }
  @DefPatch(':id') update(
    @Param('id') id: string,
    @Body() dto: UpdateClaimDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.updateClaim(user, id, dto);
  }
}

export const WARRANTY_CONTROLLERS = [AdminWarrantyController, AdminWarrantyClaimController];
