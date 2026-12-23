import { Body, Query, UseGuards } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import { CurrentUser, DefController, DefGet, DefPost } from '~/common/core/decorator';
import { JwtAuthGuard, PermissionGuard } from '~/common/guards';
import { UserDto } from '~/dto';
import { ReportService } from '../services/report.service';

const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
const monthStart = () => `${today().slice(0, 7)}-01`;

class ExportFilterDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() customerGroupId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() ownerEmployeeId?: string;
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('reports')
export class AdminReportController {
  constructor(private readonly service: ReportService) {}
  @DefGet('overview', { summary: 'Doanh số chốt, doanh thu, tiền thu, lãi gộp (QT-40)' }) overview(
    @CurrentUser() user: UserDto,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.service.overview(user, from || monthStart(), to || today());
  }
  @DefGet('monthly') monthly(@CurrentUser() user: UserDto, @Query('year') year?: string) {
    return this.service.monthly(user, Number(year) || Number(today().slice(0, 4)));
  }
  @DefGet('by-employee') byEmployee(
    @CurrentUser() user: UserDto,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.service.byEmployee(user, from || monthStart(), to || today());
  }
  @DefGet('funnel') funnel(
    @CurrentUser() user: UserDto,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.service.funnel(user, from || monthStart(), to || today());
  }
  @DefGet('forecast-accuracy') forecast(
    @CurrentUser() user: UserDto,
    @Query('period') period?: string,
  ) {
    return this.service.forecastAccuracy(user, period || today().slice(0, 7));
  }
  @DefPost('forecast-snapshot', { summary: 'Chụp dự báo tháng ngay (bình thường tự chạy ngày 1)' })
  snapshot(@Query('period') period?: string) {
    return this.service.snapshotForecast(period || today().slice(0, 7));
  }
  @DefGet('support') support(@Query('from') from?: string, @Query('to') to?: string) {
    return this.service.support(from || monthStart(), to || today());
  }
  @DefGet('retention') retention(@Query('from') from?: string, @Query('to') to?: string) {
    return this.service.retention(from || monthStart(), to || today());
  }
  @DefGet('campaigns') campaigns(@Query('from') from?: string, @Query('to') to?: string) {
    return this.service.campaigns(from || '2000-01-01', to || today());
  }
  @DefGet('clv') clv(@CurrentUser() user: UserDto, @Query('years') years?: string) {
    return this.service.clv(user, Number(years) || 3);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('exports')
export class AdminExportController {
  constructor(private readonly service: ReportService) {}
  @DefPost('customers', { summary: 'Xuất danh sách khách (quyền riêng, có nhật ký — QT-57)' })
  customers(@Body() dto: ExportFilterDto, @CurrentUser() user: UserDto) {
    return this.service.exportCustomers(user, dto);
  }
  @DefGet('log') log() {
    return this.service.exportLog();
  }
}

export const REPORT_CONTROLLERS = [AdminReportController, AdminExportController];
