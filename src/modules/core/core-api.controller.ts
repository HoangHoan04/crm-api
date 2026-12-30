import { Body, Param, Query, UseFilters, UseGuards } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { CurrentUser, DefController, DefGet, DefPost } from '~/common/core/decorator';
import { UserDto } from '~/dto';
import { CoreAct, CoreCallGuard, CoreExceptionFilter } from './core.guard';
import { DatasetQuery } from './dataset.rules';
import {
  CoreLogoutDto,
  CoreUsersSyncDto,
  DecideDto,
  PrivacyExecuteDto,
  PrivacyFindDto,
} from './dto';
import { CoreAccountService } from './services/core-account.service';
import { CoreApprovalService } from './services/core-approval.service';
import { CoreInsightService } from './services/core-insight.service';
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
    private readonly approvals: CoreApprovalService,
    private readonly insight: CoreInsightService,
  ) {}

  @CoreAct('service') @DefGet('manifest') manifest() {
    return {
      module: 'CRM',
      contract: 1,
      version: '2.0.0',
      features: ['users', 'logout', 'approvals', 'metrics', 'search', 'datasets', 'privacy'],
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

  @CoreAct('user') @DefGet('approvals') listApprovals(
    @CurrentUser() user: UserDto,
    @Query('view') view?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.approvals.list(user, view, Number(page), Number(pageSize));
  }
  @CoreAct('user') @DefPost('approvals/:id/decide') decide(
    @CurrentUser() user: UserDto,
    @Param('id') id: string,
    @Body() dto: DecideDto,
  ) {
    return this.approvals.decide(user, id, dto);
  }
  @CoreAct('user') @DefGet('metrics') metrics(
    @CurrentUser() user: UserDto,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.insight.metrics(user, from, to);
  }
  @CoreAct('user') @DefGet('search') search(
    @CurrentUser() user: UserDto,
    @Query('q') q: string,
    @Query('limit') limit?: string,
  ) {
    return this.insight.search(user, q, Number(limit));
  }
  @CoreAct('user') @DefGet('datasets') datasets(@CurrentUser() user: UserDto) {
    return this.insight.datasets(user);
  }
  @CoreAct('user') @DefPost('datasets/:code/query') query(
    @CurrentUser() user: UserDto,
    @Param('code') code: string,
    @Body() body: DatasetQuery,
  ) {
    return this.insight.query(user, code, body);
  }
}
