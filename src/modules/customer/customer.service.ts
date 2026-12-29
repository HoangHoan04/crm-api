import { inScope, scopeOf } from '~/common/helpers/scope.helper';
import { Injectable, NotFoundException } from '@nestjs/common';
import { In, Not } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { DefTransaction } from '~/common/core/decorator';
import { BaseEnum } from '~/common/enums';
import { normalizeEmail, normalizePhone, SuccessResponse } from '~/common/helpers';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import { ContactEntity, CustomerEntity, LeadEntity, OpportunityEntity } from '~/entities';
import { ContactRepo, CustomerRepo } from '~/repositories';
import { UnaccentILike } from '~/typeorm/custom-operator';
import { WmsLinkService } from '../wms/services/wms-link.service';
import { ActionLogService } from '../action-log/action-log.service';
import { I18nCustomService } from '../i18n-custom-module/i18n.service';
import { NumberSeriesService } from '../number-series/number-series.service';
import {
  ChangeOwnerDto,
  CreateContactDto,
  CreateCustomerDto,
  CustomerFilterDto,
  DuplicateCheckDto,
  UpdateContactDto,
  UpdateCustomerDto,
} from './dto';

export interface DuplicateMatch {
  source: 'customer' | 'contact' | 'lead';
  id: string;
  code?: string;
  name: string;
  matchedBy: ('phone' | 'email' | 'taxCode')[];
}

@Injectable()
export class CustomerService {
  constructor(
    private readonly repo: CustomerRepo,
    private readonly contactRepo: ContactRepo,
    private readonly numberSeries: NumberSeriesService,
    private readonly i18n: I18nCustomService,
    private readonly actionLogService: ActionLogService,
    private readonly wms: WmsLinkService,
  ) {}

  private async log(
    user: UserDto,
    id: string,
    action: string,
    description: string,
    before: unknown,
    after: unknown,
  ) {
    await this.actionLogService.create({
      entityId: id,
      entityType: 'CustomerEntity',
      actionType: BaseEnum.ACTION_LOG[action].code,
      createdBy: user.id,
      actorCode: user.code,
      actorName: user.name,
      description,
      dataBefore: JSON.stringify(before ?? {}),
      dataAfter: JSON.stringify(after ?? {}),
    } as any);
  }

  async getOrFail(id: string): Promise<CustomerEntity> {
    const item = await this.repo.findOne({ where: { id, isDeleted: false } });
    if (!item) throw new NotFoundException(this.i18n.commonTranslate('customer_not_found'));
    return item;
  }

  /** QT-17: mã số thuế là duy nhất trong các khách hàng chưa xóa. */
  private async assertUniqueTaxCode(taxCode?: string, excludeId?: string) {
    if (!taxCode) return;
    const exist = await this.repo.findOne({ where: { taxCode, isDeleted: false } });
    if (exist && exist.id !== excludeId) {
      throw new BusinessException(this.i18n.commonTranslate('tax_code_existing'));
    }
  }

  private async assertUniqueCode(code: string) {
    const exist = await this.repo.findOne({ where: { code, isDeleted: false } });
    if (exist) throw new BusinessException(this.i18n.commonTranslate('code_existing'));
  }

  /**
   * Tìm hồ sơ trùng theo số điện thoại, email, mã số thuế trong khách hàng, liên hệ và tiềm năng.
   * QT-17: trùng điện thoại hoặc email chỉ cảnh báo, không chặn.
   */
  async findDuplicates(dto: DuplicateCheckDto, excludeLeadId?: string): Promise<DuplicateMatch[]> {
    const phone = normalizePhone(dto.phone);
    const email = normalizeEmail(dto.email);
    const taxCode = dto.taxCode?.trim() || null;
    if (!phone && !email && !taxCode) return [];
    const manager = this.repo.manager;
    const out = new Map<string, DuplicateMatch>();
    const add = (
      source: DuplicateMatch['source'],
      row: any,
      by: DuplicateMatch['matchedBy'][number],
    ) => {
      const key = `${source}:${row.id}`;
      const cur = out.get(key) ?? {
        source,
        id: row.id,
        code: row.code,
        name: row.name ?? row.fullName,
        matchedBy: [],
      };
      if (!cur.matchedBy.includes(by)) cur.matchedBy.push(by);
      out.set(key, cur);
    };
    const notDeleted = { isDeleted: false };
    if (phone) {
      (
        await manager.find(CustomerEntity, { where: { ...notDeleted, phoneNormalized: phone } })
      ).forEach(r => add('customer', r, 'phone'));
      (
        await manager.find(ContactEntity, { where: { ...notDeleted, phoneNormalized: phone } })
      ).forEach(r => add('contact', r, 'phone'));
      (
        await manager.find(LeadEntity, { where: { ...notDeleted, phoneNormalized: phone } })
      ).forEach(r => add('lead', r, 'phone'));
    }
    if (email) {
      (await manager.find(CustomerEntity, { where: { ...notDeleted, email } })).forEach(r =>
        add('customer', r, 'email'),
      );
      (await manager.find(ContactEntity, { where: { ...notDeleted, email } })).forEach(r =>
        add('contact', r, 'email'),
      );
      (await manager.find(LeadEntity, { where: { ...notDeleted, email } })).forEach(r =>
        add('lead', r, 'email'),
      );
    }
    if (taxCode) {
      (await manager.find(CustomerEntity, { where: { ...notDeleted, taxCode } })).forEach(r =>
        add('customer', r, 'taxCode'),
      );
      (await manager.find(LeadEntity, { where: { ...notDeleted, taxCode } })).forEach(r =>
        add('lead', r, 'taxCode'),
      );
    }
    return [...out.values()].filter(m => !(m.source === 'lead' && m.id === excludeLeadId));
  }

  /** Tạo khách hàng. Dùng được bên trong giao dịch của nghiệp vụ khác (chuyển đổi tiềm năng). */
  async createEntity(dto: CreateCustomerDto, user: UserDto): Promise<CustomerEntity> {
    const ownerEmployeeId = dto.ownerEmployeeId || user.employeeId;
    if (!ownerEmployeeId) {
      throw new BusinessException(this.i18n.commonTranslate('owner_required'));
    }
    await this.assertUniqueTaxCode(dto.taxCode);
    const code = dto.code || (await this.numberSeries.next('customer'));
    if (dto.code) await this.assertUniqueCode(code);
    const item = this.repo.create({
      ...dto,
      id: uuidv4(),
      code,
      ownerEmployeeId,
      channelRole: dto.channelRole || 'direct',
      phoneNormalized: normalizePhone(dto.phone),
      email: normalizeEmail(dto.email),
      taxCode: dto.taxCode?.trim() || null,
      createdBy: user.id,
    });
    await this.repo.insert(item);
    await this.wms.customerSaved([item.id!]);
    await this.log(user, item.id, 'CREATE', `Tạo khách hàng: ${item.name}`, {}, item);
    return item;
  }

  @DefTransaction()
  async create(dto: CreateCustomerDto, user: UserDto) {
    const duplicates = await this.findDuplicates(dto);
    const item = await this.createEntity(dto, user);
    return {
      message: this.i18n.commonTranslate('create_success'),
      data: { id: item.id, code: item.code, duplicates },
    };
  }

  @DefTransaction()
  async update(user: UserDto, id: string, dto: UpdateCustomerDto): Promise<SuccessResponse> {
    const item = await this.getOrFail(id);
    if (dto.taxCode !== undefined) await this.assertUniqueTaxCode(dto.taxCode, id);
    if (dto.parentCustomerId === id) {
      throw new BusinessException(this.i18n.commonTranslate('parent_cannot_be_self'));
    }
    const data: Partial<CustomerEntity> = { ...dto, updatedBy: user.id };
    if (dto.phone !== undefined) data.phoneNormalized = normalizePhone(dto.phone);
    if (dto.email !== undefined) data.email = normalizeEmail(dto.email);
    if (dto.taxCode !== undefined) data.taxCode = dto.taxCode?.trim() || null;
    await this.repo.update(id, data);
    await this.wms.customerSaved([id]);
    await this.log(user, id, 'UPDATE', `Cập nhật khách hàng: ${item.name}`, item, data);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Bàn giao khách cho người khác, kèm các cơ hội đang mở (NV-03, bước 6). */
  @DefTransaction()
  async changeOwner(user: UserDto, id: string, dto: ChangeOwnerDto): Promise<SuccessResponse> {
    const item = await this.getOrFail(id);
    await this.repo.update(id, { ownerEmployeeId: dto.ownerEmployeeId, updatedBy: user.id });
    let moved = 0;
    if (dto.includeOpenOpportunities !== false) {
      const res = await this.repo.manager.update(
        OpportunityEntity,
        { customerId: id, status: 'open', isDeleted: false },
        { ownerEmployeeId: dto.ownerEmployeeId, updatedBy: user.id },
      );
      moved = res.affected ?? 0;
    }
    await this.log(
      user,
      id,
      'UPDATE',
      `Bàn giao khách hàng ${item.name} và ${moved} cơ hội đang mở`,
      { ownerEmployeeId: item.ownerEmployeeId },
      { ownerEmployeeId: dto.ownerEmployeeId, movedOpportunities: moved },
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  @DefTransaction()
  async setActive(user: UserDto, id: string, isActive: boolean): Promise<SuccessResponse> {
    const item = await this.getOrFail(id);
    await this.repo.update(id, { isActive, updatedBy: user.id });
    await this.wms.customerSaved([id]);
    await this.log(
      user,
      id,
      isActive ? 'ACTIVATE' : 'DEACTIVATE',
      `${isActive ? 'Kích hoạt' : 'Ngừng theo dõi'} khách hàng: ${item.name}`,
      { isActive: item.isActive },
      { isActive },
    );
    return { message: this.i18n.commonTranslate(isActive ? 'active_success' : 'remove_success') };
  }

  /** QT-05: khách đã có cơ hội thì không xóa, chỉ ngừng theo dõi. */
  @DefTransaction()
  async softDelete(user: UserDto, id: string): Promise<SuccessResponse> {
    const item = await this.getOrFail(id);
    const used = await this.repo.manager.count(OpportunityEntity, { where: { customerId: id } });
    if (used) throw new BusinessException(this.i18n.commonTranslate('customer_has_transactions'));
    const now = new Date();
    await this.repo.update(id, {
      isDeleted: true,
      deletedAt: now,
      deletedBy: user.id,
      updatedBy: user.id,
    });
    await this.contactRepo.update(
      { customerId: id, isDeleted: false },
      { isDeleted: true, deletedAt: now, deletedBy: user.id, updatedBy: user.id },
    );
    await this.wms.customerSaved([id]);
    await this.log(user, id, 'DELETE', `Xóa khách hàng: ${item.name}`, item, { isDeleted: true });
    return { message: this.i18n.commonTranslate('delete_success') };
  }

  async findOne(id: string, user?: UserDto) {
    const item = await this.repo.findOne({
      where: { id, isDeleted: false },
      relations: { customerGroup: true, territory: true, leadSource: true, ownerEmployee: true },
    });
    if (!item) throw new NotFoundException(this.i18n.commonTranslate('customer_not_found'));
    if (user && !(await inScope(this.repo.manager, user, (item as any).ownerEmployeeId)))
      throw new NotFoundException();
    const contacts = await this.contactRepo.find({
      where: { customerId: id, isDeleted: false },
      order: { isPrimary: 'DESC', fullName: 'ASC' },
    });
    return { message: this.i18n.commonTranslate('find_success'), data: { ...item, contacts } };
  }

  async pagination(body: PaginationDto<CustomerFilterDto>, user?: UserDto) {
    const { skip = 0, take = 20, where = {} as CustomerFilterDto } = body;
    const w: any = { isDeleted: false };
    if (where.code) w.code = UnaccentILike(`%${where.code}%`);
    if (where.name) w.name = UnaccentILike(`%${where.name}%`);
    if (where.taxCode) w.taxCode = UnaccentILike(`%${where.taxCode}%`);
    if (where.phone) w.phoneNormalized = UnaccentILike(`%${normalizePhone(where.phone)}%`);
    for (const f of [
      'customerType',
      'customerGroupId',
      'territoryId',
      'ownerEmployeeId',
      'channelRole',
    ]) {
      if (where[f]) w[f] = where[f];
    }
    if ([true, false].includes(where.isActive)) w.isActive = where.isActive;
    const scope = user ? await scopeOf(this.repo.manager, user) : null;
    const scoped = (x: any) =>
      scope && !scope.all ? { ...x, ownerEmployeeId: In(scope.employeeIds) } : x;
    const [data, total] = await this.repo.findAndCount({
      where: Array.isArray(w) ? w.map(scoped) : scoped(w),
      skip,
      take,
      order: { createdDate: 'DESC' },
      relations: { ownerEmployee: true },
    });
    return { data, total };
  }

  async selectBox(keyword?: string) {
    const rows = await this.repo.find({
      where: keyword
        ? [
            { isDeleted: false, isActive: true, name: UnaccentILike(`%${keyword}%`) },
            { isDeleted: false, isActive: true, code: UnaccentILike(`%${keyword}%`) },
          ]
        : { isDeleted: false, isActive: true },
      select: { id: true, code: true, name: true, taxCode: true },
      order: { name: 'ASC' },
      take: 50,
    });
    return rows.map(r => ({ ...r, label: `${r.code} - ${r.name}`, value: r.id }));
  }

  // ---------- Liên hệ ----------

  /** Mỗi khách chỉ có một liên hệ chính. */
  private async unsetPrimary(customerId: string, exceptId?: string) {
    await this.contactRepo.update(
      { customerId, isPrimary: true, isDeleted: false, ...(exceptId ? { id: Not(exceptId) } : {}) },
      { isPrimary: false },
    );
  }

  async createContactEntity(customerId: string | null, dto: CreateContactDto, user: UserDto) {
    if (customerId && dto.isPrimary) await this.unsetPrimary(customerId);
    const contact = this.contactRepo.create({
      ...dto,
      id: uuidv4(),
      customerId,
      isPrimary: dto.isPrimary ?? false,
      phoneNormalized: normalizePhone(dto.phone),
      email: normalizeEmail(dto.email),
      createdBy: user.id,
    });
    await this.contactRepo.insert(contact);
    return contact;
  }

  @DefTransaction()
  async addContact(user: UserDto, customerId: string, dto: CreateContactDto) {
    const customer = await this.getOrFail(customerId);
    const hasContact = await this.contactRepo.count({ where: { customerId, isDeleted: false } });
    const contact = await this.createContactEntity(
      customerId,
      { ...dto, isPrimary: dto.isPrimary ?? hasContact === 0 },
      user,
    );
    await this.log(
      user,
      customerId,
      'UPDATE',
      `Thêm liên hệ ${contact.fullName} cho ${customer.name}`,
      {},
      contact,
    );
    return { message: this.i18n.commonTranslate('create_success'), data: { id: contact.id } };
  }

  @DefTransaction()
  async updateContact(
    user: UserDto,
    contactId: string,
    dto: UpdateContactDto,
  ): Promise<SuccessResponse> {
    const contact = await this.contactRepo.findOne({ where: { id: contactId, isDeleted: false } });
    if (!contact) throw new NotFoundException(this.i18n.commonTranslate('contact_not_found'));
    if (dto.isPrimary && contact.customerId) await this.unsetPrimary(contact.customerId, contactId);
    const data: Partial<ContactEntity> = { ...dto, updatedBy: user.id };
    if (dto.phone !== undefined) data.phoneNormalized = normalizePhone(dto.phone);
    if (dto.email !== undefined) data.email = normalizeEmail(dto.email);
    await this.contactRepo.update(contactId, data);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async removeContact(user: UserDto, contactId: string): Promise<SuccessResponse> {
    const contact = await this.contactRepo.findOne({ where: { id: contactId, isDeleted: false } });
    if (!contact) throw new NotFoundException(this.i18n.commonTranslate('contact_not_found'));
    const used = await this.repo.manager.count(OpportunityEntity, {
      where: { contactId, status: In(['open']), isDeleted: false },
    });
    if (used) throw new BusinessException(this.i18n.commonTranslate('contact_in_open_opportunity'));
    await this.contactRepo.update(contactId, {
      isDeleted: true,
      deletedAt: new Date(),
      deletedBy: user.id,
      updatedBy: user.id,
      isPrimary: false,
    });
    return { message: this.i18n.commonTranslate('delete_success') };
  }
}
