import { Body, UseGuards } from '@nestjs/common';
import { CurrentUser, DefController, DefGet, DefPut } from '~/common/core/decorator';
import { JwtAuthGuard, PermissionGuard } from '~/common/guards';
import { UserDto } from '~/dto';
import { CompanyProfileDto, CompanyProfileService } from '../company-profile.service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('company-profile')
export class AdminCompanyProfileController {
  constructor(private readonly service: CompanyProfileService) {}
  @DefGet('') async get() {
    return { data: await this.service.get() };
  }
  @DefPut('') save(@Body() dto: CompanyProfileDto, @CurrentUser() user: UserDto) {
    return this.service.save(user, dto);
  }
}
