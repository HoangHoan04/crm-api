import { Injectable } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, IsUrl, MaxLength } from 'class-validator';
import { DefTransaction } from '~/common/core/decorator';
import { BaseEnum } from '~/common/enums';
import { UserDto } from '~/dto';
import { AppSettingRepo } from '~/repositories';
import { ActionLogService } from '../action-log/action-log.service';
import { I18nCustomService } from '../i18n-custom-module/i18n.service';

const KEY = 'COMPANY_PROFILE';

export class CompanyProfileDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) name: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) taxCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) address?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) email?: string;
  @ApiPropertyOptional({ description: 'Địa chỉ https của logo' })
  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(500)
  logoUrl?: string;
}

/** Tên, địa chỉ, logo công ty hiện trên các trang gửi cho khách: báo giá trực tuyến, trang tự tra cứu, khảo sát. */
@Injectable()
export class CompanyProfileService {
  constructor(
    private readonly repo: AppSettingRepo,
    private readonly logs: ActionLogService,
    private readonly i18n: I18nCustomService,
  ) {}

  async get(): Promise<Partial<CompanyProfileDto>> {
    const s = await this.repo.findOne({ where: { settingKey: KEY, isDeleted: false } });
    return s?.value ? JSON.parse(s.value) : {};
  }

  @DefTransaction()
  async save(user: UserDto, d: CompanyProfileDto) {
    const before = await this.get();
    const value = JSON.stringify({
      name: d.name.trim(),
      taxCode: d.taxCode || undefined,
      address: d.address || undefined,
      phone: d.phone || undefined,
      email: d.email || undefined,
      logoUrl: d.logoUrl || undefined,
    });
    const s = await this.repo.findOne({ where: { settingKey: KEY } });
    if (s) await this.repo.update(s.id!, { value, isDeleted: false, updatedBy: user.id });
    else
      await this.repo.insert({
        settingKey: KEY,
        tab: 'company',
        fieldType: 'json',
        value,
        createdBy: user.id,
      } as any);
    await this.logs.create({
      entityId: s?.id ?? user.id,
      entityType: 'AppSettingEntity',
      actionType: BaseEnum.ACTION_LOG.UPDATE.code,
      createdBy: user.id,
      actorCode: user.code,
      actorName: user.name,
      description: 'Sửa thông tin công ty trên trang gửi khách',
      dataBefore: JSON.stringify(before),
      dataAfter: value,
    } as any);
    return { message: this.i18n.commonTranslate('update_success') };
  }
}
