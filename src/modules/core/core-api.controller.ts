import { Body, UseFilters, UseGuards } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { DefController, DefGet, DefPost } from '~/common/core/decorator';
import { CoreAct, CoreCallGuard, CoreExceptionFilter } from './core.guard';
import { CoreLogoutDto, CoreUsersSyncDto, PrivacyExecuteDto, PrivacyFindDto } from './dto';
import { CoreAccountService } from './services/core-account.service';
import { CorePrivacyService } from './services/core-privacy.service';

/** Đường dẫn Core gọi sang CRM, theo docs/GIAO-UOC-V2.md của Core (phiên bản 1). */
@SkipThrottle({ short: true, long: true })
@UseFilters(CoreExceptionFilter)
@UseGuards(CoreCallGuard)
@DefController('core/v1')
export class CoreApiController {
  constructor(
    private readonly accounts: CoreAccountService,
    private readonly privacy: CorePrivacyService,
  ) {}

  @CoreAct('service') @DefGet('manifest') manifest() {
    return {
      module: 'CRM',
      contract: 1,
      version: '2.0.0',
      features: ['users', 'logout', 'privacy'],
    };
  }
  @CoreAct('service') @DefPost('users/sync') sync(@Body() dto: CoreUsersSyncDto) {
    return this.accounts.syncMany(dto.users);
  }
  @CoreAct('service') @DefPost('logout') logout(@Body() dto: CoreLogoutDto) {
    return this.accounts.logout(dto.coreUserId, dto.sid);
  }
  @CoreAct('service') @DefPost('privacy/find') find(@Body() dto: PrivacyFindDto) {
    return this.privacy.find(dto);
  }
  @CoreAct('service') @DefPost('privacy/execute') execute(@Body() dto: PrivacyExecuteDto) {
    return this.privacy.execute(dto);
  }
}
