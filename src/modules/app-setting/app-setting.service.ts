import { Injectable, NotFoundException } from '@nestjs/common';
import { FindOptionsWhere } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { DefTransaction } from '~/common/core/decorator';
import { BaseEnum } from '~/common/enums';
import { SuccessResponse, transformKeys } from '~/common/helpers';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import { AppSettingEntity } from '~/entities/system/app-setting.entity';
import { AppSettingRepo } from '~/repositories';
import { UnaccentILike } from '~/typeorm/custom-operator';
import { ActionLogService } from '../action-log/action-log.service';
import { I18nCustomService } from '../i18n-custom-module/i18n.service';
import { CreateAppSettingDto, FilterAppSettingDto, UpdateAppSettingDto } from './dto';

@Injectable()
export class AppSettingService {
  constructor(
    private readonly repo: AppSettingRepo,
    private readonly i18n: I18nCustomService,
    private readonly actionLogService: ActionLogService,
  ) {}

  private async assertUniqueKey(settingKey: string, excludeId?: string) {
    const exist = await this.repo.findOne({ where: { settingKey } });
    if (exist && exist.id !== excludeId) {
      throw new BusinessException(this.i18n.appSettingTranslate('key_exists', { key: settingKey }));
    }
  }

  async findOne(id: string) {
    const item = await this.repo.findOne({ where: { id } });
    if (!item) {
      throw new NotFoundException(this.i18n.appSettingTranslate('not_found'));
    }
    return { message: this.i18n.appSettingTranslate('find_success'), data: transformKeys(item) };
  }

  async findByTab(tab: string) {
    const data = await this.repo.find({
      where: { tab, isDeleted: false },
      order: { settingKey: 'ASC' },
    });
    return { message: this.i18n.appSettingTranslate('find_success'), data };
  }

  async selectBox() {
    const res: any[] = await this.repo.find({
      where: { isDeleted: false },
      select: { id: true, settingKey: true, tab: true },
      order: { settingKey: 'ASC' },
    });
    for (const item of res) {
      item.label = item.settingKey;
      item.value = item.id;
    }
    return res;
  }

  async pagination(body: PaginationDto<FilterAppSettingDto>) {
    const { skip = 0, take = 0, where = {} as FilterAppSettingDto } = body;
    const whereCon: FindOptionsWhere<AppSettingEntity> = {};
    if (where.settingKey) whereCon.settingKey = UnaccentILike(`%${where.settingKey}%`);
    if (where.tab) whereCon.tab = where.tab;
    if ([true, false].includes(where.isDeleted)) whereCon.isDeleted = where.isDeleted;
    const [data, total] = await this.repo.findAndCount({
      where: whereCon,
      skip,
      take,
      order: { tab: 'ASC', settingKey: 'ASC' },
    });
    return { data, total };
  }

  @DefTransaction()
  async create(dto: CreateAppSettingDto, user: UserDto): Promise<SuccessResponse> {
    await this.assertUniqueKey(dto.settingKey);
    const item = new AppSettingEntity();
    item.id = uuidv4();
    item.settingKey = dto.settingKey;
    item.tab = dto.tab;
    item.fieldType = dto.fieldType;
    item.value = dto.value;
    item.createdBy = user.id;
    item.createdDate = new Date();
    await this.repo.insert(item);
    await this.actionLogService.create({
      entityId: item.id,
      entityType: 'AppSettingEntity',
      actionType: BaseEnum.ACTION_LOG.CREATE.code,
      createdBy: user.id,
      actorCode: user.id,
      actorName: user.username,
      description: ` ${this.i18n.appSettingTranslate('create_success')} ${item.settingKey}`,
      dataBefore: '{}',
      dataAfter: JSON.stringify({ item }),
    });
    return { message: this.i18n.appSettingTranslate('create_success'), data: item };
  }

  @DefTransaction()
  async upsert(dto: CreateAppSettingDto, user: UserDto): Promise<SuccessResponse> {
    const exist = await this.repo.findOne({ where: { settingKey: dto.settingKey } });
    if (exist) {
      return this.update(user, exist.id, dto);
    }
    return this.create(dto, user);
  }

  @DefTransaction()
  async update(user: UserDto, id: string, dto: UpdateAppSettingDto): Promise<SuccessResponse> {
    const item = await this.repo.findOne({ where: { id } });
    if (!item) {
      throw new NotFoundException(this.i18n.appSettingTranslate('not_found'));
    }
    if (dto.settingKey) await this.assertUniqueKey(dto.settingKey, id);
    const oldData = JSON.stringify(item);
    const updateData: Partial<AppSettingEntity> = { updatedBy: user.id, updatedDate: new Date() };
    if (dto.settingKey) updateData.settingKey = dto.settingKey;
    if (dto.tab) updateData.tab = dto.tab;
    if (dto.fieldType) updateData.fieldType = dto.fieldType;
    if (dto.value !== undefined) updateData.value = dto.value;
    await this.repo.update(id, updateData);
    await this.actionLogService.create({
      entityId: item.id,
      entityType: 'AppSettingEntity',
      actionType: BaseEnum.ACTION_LOG.UPDATE.code,
      createdBy: user.id,
      actorCode: user.id,
      actorName: user.username,
      description: ` ${this.i18n.appSettingTranslate('update_success')} ${item.settingKey}`,
      dataBefore: oldData,
      dataAfter: JSON.stringify(updateData),
    });
    return { message: this.i18n.appSettingTranslate('update_success') };
  }

  @DefTransaction()
  async deactivate(user: UserDto, id: string): Promise<SuccessResponse> {
    const item = await this.repo.findOne({ where: { id } });
    if (!item) {
      throw new NotFoundException(this.i18n.appSettingTranslate('not_found'));
    }
    await this.repo.update(id, {
      isDeleted: true,
      deletedAt: new Date(),
      deletedBy: user.id,
      updatedBy: user.id,
      updatedDate: new Date(),
    });
    await this.actionLogService.create({
      entityId: item.id,
      entityType: 'AppSettingEntity',
      actionType: BaseEnum.ACTION_LOG.DEACTIVATE.code,
      createdBy: user.id,
      actorCode: user.id,
      actorName: user.username,
      description: ` ${this.i18n.appSettingTranslate('deactivate_success')} ${item.settingKey}`,
      dataBefore: JSON.stringify(item),
      dataAfter: JSON.stringify({ ...item, isDeleted: true }),
    });
    return { message: this.i18n.appSettingTranslate('deactivate_success') };
  }

  @DefTransaction()
  async activate(user: UserDto, id: string): Promise<SuccessResponse> {
    const item = await this.repo.findOne({ where: { id } });
    if (!item) {
      throw new NotFoundException(this.i18n.appSettingTranslate('not_found'));
    }
    await this.repo.update(id, {
      isDeleted: false,
      deletedAt: null,
      deletedBy: null,
      updatedBy: user.id,
      updatedDate: new Date(),
    });
    await this.actionLogService.create({
      entityId: item.id,
      entityType: 'AppSettingEntity',
      actionType: BaseEnum.ACTION_LOG.ACTIVATE.code,
      createdBy: user.id,
      actorCode: user.id,
      actorName: user.username,
      description: ` ${this.i18n.appSettingTranslate('active_success')} ${item.settingKey}`,
      dataBefore: JSON.stringify(item),
      dataAfter: JSON.stringify({ ...item, isDeleted: false }),
    });
    return { message: this.i18n.appSettingTranslate('active_success') };
  }

  async exportToExcel(_filter?: PaginationDto<FilterAppSettingDto>) {}
}
