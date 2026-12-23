import { NotFoundException } from '@nestjs/common';
import { FindOptionsWhere } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { BaseEnum } from '~/common/enums';
import { SuccessResponse } from '~/common/helpers';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import { CatalogBaseEntity } from '~/entities';
import { PrimaryRepo } from '~/repositories';
import { UnaccentILike } from '~/typeorm/custom-operator';
import { ActionLogService } from '../action-log/action-log.service';
import { I18nCustomService } from '../i18n-custom-module/i18n.service';
import { CatalogFilterDto, CreateCatalogDto, UpdateCatalogDto } from './dto';

/**
 * Nghiệp vụ chung của các danh mục có mã và tên: tạo, sửa, ngừng dùng, kích hoạt, xóa mềm.
 * - Ngừng dùng (isActive = false): không chọn được cho chứng từ mới, vẫn hiện trong lịch sử (DB-03).
 * - Xóa mềm (isDeleted = true): ẩn khỏi mọi màn hình, mã được dùng lại (DB-02).
 */
export abstract class BaseCatalogService<T extends CatalogBaseEntity> {
  protected abstract readonly entityType: string;
  protected abstract readonly label: string;
  /** Các cột riêng của danh mục được nhận từ DTO. */
  protected readonly extraFields: string[] = [];
  /** Cột bổ sung cùng `code` trong khóa duy nhất (ví dụ appliesTo của lý do). */
  protected readonly uniqueScope: string[] = [];

  constructor(
    protected readonly repo: PrimaryRepo<T>,
    protected readonly i18n: I18nCustomService,
    protected readonly actionLogService: ActionLogService,
  ) {}

  protected notFound(): never {
    throw new NotFoundException(this.i18n.commonTranslate('entity_not_found'));
  }

  protected async getOrFail(id: string): Promise<T> {
    const item = await this.repo.findOne({
      where: { id, isDeleted: false } as FindOptionsWhere<T>,
    });
    if (!item) this.notFound();
    return item;
  }

  protected async assertUniqueCode(dto: Partial<T>, excludeId?: string) {
    const where: any = { code: dto.code, isDeleted: false };
    for (const f of this.uniqueScope) where[f] = dto[f];
    const exist = await this.repo.findOne({ where });
    if (exist && exist.id !== excludeId) {
      throw new BusinessException(this.i18n.commonTranslate('code_existing'));
    }
  }

  /** Kiểm tra riêng của từng danh mục, chạy trước khi ghi. */
  protected async validate(_data: Partial<T>, _id?: string): Promise<void> {}

  protected pick(dto: Record<string, any>): Partial<T> {
    const out: any = {};
    for (const f of ['code', 'name', 'description', ...this.extraFields]) {
      if (dto[f] !== undefined) out[f] = dto[f];
    }
    return out;
  }

  protected async log(
    user: UserDto,
    id: string,
    action: keyof typeof BaseEnum.ACTION_LOG,
    description: string,
    before: unknown,
    after: unknown,
  ) {
    await this.actionLogService.create({
      entityId: id,
      entityType: this.entityType,
      actionType: BaseEnum.ACTION_LOG[action].code,
      createdBy: user.id,
      actorCode: user.code,
      actorName: user.name,
      description,
      dataBefore: JSON.stringify(before ?? {}),
      dataAfter: JSON.stringify(after ?? {}),
    } as any);
  }

  async findOne(id: string) {
    return { message: this.i18n.commonTranslate('find_success'), data: await this.getOrFail(id) };
  }

  async selectBox(filter: Record<string, any> = {}) {
    const rows: any[] = await this.repo.find({
      where: { ...filter, isDeleted: false, isActive: true } as any,
      order: { name: 'ASC' } as any,
    });
    return rows.map(r => ({ ...r, label: `${r.code} - ${r.name}`, value: r.id }));
  }

  async pagination(body: PaginationDto<CatalogFilterDto & Record<string, any>>) {
    const { skip = 0, take = 20, where = {} as CatalogFilterDto & Record<string, any> } = body;
    const whereCon: any = { isDeleted: false };
    if (where.code) whereCon.code = UnaccentILike(`%${where.code}%`);
    if (where.name) whereCon.name = UnaccentILike(`%${where.name}%`);
    if ([true, false].includes(where.isActive)) whereCon.isActive = where.isActive;
    for (const f of this.extraFields) if (where[f] !== undefined) whereCon[f] = where[f];
    const [data, total] = await this.repo.findAndCount({
      where: whereCon,
      skip,
      take,
      order: { createdDate: 'DESC' } as any,
    });
    return { data, total };
  }

  async create(
    dto: CreateCatalogDto & Record<string, any>,
    user: UserDto,
  ): Promise<SuccessResponse> {
    const data = this.pick(dto);
    await this.assertUniqueCode(data);
    await this.validate(data);
    const item: any = { ...data, id: uuidv4(), createdBy: user.id };
    await this.repo.insert(item);
    await this.log(user, item.id, 'CREATE', `Tạo ${this.label}: ${item.name}`, {}, item);
    return { message: this.i18n.commonTranslate('create_success') };
  }

  async update(
    user: UserDto,
    id: string,
    dto: UpdateCatalogDto & Record<string, any>,
  ): Promise<SuccessResponse> {
    const item = await this.getOrFail(id);
    const data = this.pick(dto);
    const merged = { ...item, ...data };
    if (data.code !== undefined || this.uniqueScope.some(f => data[f] !== undefined)) {
      await this.assertUniqueCode(merged, id);
    }
    await this.validate(merged, id);
    await this.repo.update(id, { ...data, updatedBy: user.id } as any);
    await this.log(user, id, 'UPDATE', `Cập nhật ${this.label}: ${item.name}`, item, data);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async setActive(user: UserDto, id: string, isActive: boolean): Promise<SuccessResponse> {
    const item = await this.getOrFail(id);
    await this.repo.update(id, { isActive, updatedBy: user.id } as any);
    await this.log(
      user,
      id,
      isActive ? 'ACTIVATE' : 'DEACTIVATE',
      `${isActive ? 'Kích hoạt' : 'Ngừng dùng'} ${this.label}: ${item.name}`,
      { isActive: item.isActive },
      { isActive },
    );
    return {
      message: this.i18n.commonTranslate(isActive ? 'active_success' : 'remove_success'),
    };
  }

  /** Xóa mềm. Lớp con có thể chặn khi danh mục đang được dùng (QT-07). */
  async softDelete(user: UserDto, id: string): Promise<SuccessResponse> {
    const item = await this.getOrFail(id);
    await this.assertDeletable(id);
    await this.repo.update(id, {
      isDeleted: true,
      deletedAt: new Date(),
      deletedBy: user.id,
      updatedBy: user.id,
    } as any);
    await this.log(user, id, 'DELETE', `Xóa ${this.label}: ${item.name}`, item, {
      isDeleted: true,
    });
    return { message: this.i18n.commonTranslate('delete_success') };
  }

  protected async assertDeletable(_id: string): Promise<void> {}
}
