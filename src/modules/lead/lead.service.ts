import { inScope, scopeOf } from '~/common/helpers/scope.helper';
import { Injectable, NotFoundException } from '@nestjs/common';
import { IsNull, LessThan, In } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { DefTransaction } from '~/common/core/decorator';
import { BaseEnum } from '~/common/enums';
import { normalizeEmail, normalizePhone, SuccessResponse } from '~/common/helpers';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import { LeadEntity } from '~/entities';
import { LeadRepo, ReasonCodeRepo } from '~/repositories';
import { UnaccentILike } from '~/typeorm/custom-operator';
import { ActionLogService } from '../action-log/action-log.service';
import { CustomerService } from '../customer/customer.service';
import { I18nCustomService } from '../i18n-custom-module/i18n.service';
import { NumberSeriesService } from '../number-series/number-series.service';
import { OpportunityService } from '../opportunity/opportunity.service';
import {
  AssignLeadDto,
  ConvertLeadDto,
  CreateLeadDto,
  DisqualifyLeadDto,
  LeadFilterDto,
  NurtureLeadDto,
  UpdateLeadDto,
} from './dto';
import { canTransition, firstContactDue } from './lead.rules';

@Injectable()
export class LeadService {
  private readonly firstContactHours = Number(process.env.LEAD_FIRST_CONTACT_HOURS || 24);

  constructor(
    private readonly repo: LeadRepo,
    private readonly reasonRepo: ReasonCodeRepo,
    private readonly customerService: CustomerService,
    private readonly opportunityService: OpportunityService,
    private readonly numberSeries: NumberSeriesService,
    private readonly i18n: I18nCustomService,
    private readonly actionLogService: ActionLogService,
  ) {}

  private async log(
    user: UserDto,
    lead: LeadEntity,
    action: string,
    description: string,
    before: unknown,
    after: unknown,
  ) {
    await this.actionLogService.create({
      entityId: lead.id,
      entityType: 'LeadEntity',
      actionType: BaseEnum.ACTION_LOG[action].code,
      createdBy: user.id,
      actorCode: user.code,
      actorName: user.name,
      description: `${description}: ${lead.code} - ${lead.fullName}`,
      dataBefore: JSON.stringify(before ?? {}),
      dataAfter: JSON.stringify(after ?? {}),
    } as any);
  }

  async getOrFail(id: string): Promise<LeadEntity> {
    const lead = await this.repo.findOne({ where: { id, isDeleted: false } });
    if (!lead) throw new NotFoundException(this.i18n.commonTranslate('lead_not_found'));
    return lead;
  }

  private assertTransition(lead: LeadEntity, to: string) {
    if (lead.status === 'converted') {
      throw new BusinessException(this.i18n.commonTranslate('lead_already_converted'));
    }
    if (!canTransition(lead.status, to)) {
      throw new BusinessException(this.i18n.commonTranslate('lead_invalid_transition'));
    }
  }

  @DefTransaction()
  async create(dto: CreateLeadDto, user: UserDto) {
    const duplicates = await this.customerService.findDuplicates(dto);
    const ownerEmployeeId = dto.ownerEmployeeId || user.employeeId || null;
    const now = new Date();
    const lead = this.repo.create({
      ...dto,
      id: uuidv4(),
      code: await this.numberSeries.next('lead'),
      ownerEmployeeId,
      phoneNormalized: normalizePhone(dto.phone),
      email: normalizeEmail(dto.email),
      taxCode: dto.taxCode?.trim() || null,
      status: 'new',
      firstContactDueAt: ownerEmployeeId ? firstContactDue(now, this.firstContactHours) : null,
      createdBy: user.id,
    });
    await this.repo.insert(lead);
    await this.log(user, lead, 'CREATE', 'Tạo tiềm năng', {}, lead);
    return {
      message: this.i18n.commonTranslate('create_success'),
      data: { id: lead.id, code: lead.code, duplicates },
    };
  }

  @DefTransaction()
  async update(user: UserDto, id: string, dto: UpdateLeadDto): Promise<SuccessResponse> {
    const lead = await this.getOrFail(id);
    if (lead.status === 'converted') {
      throw new BusinessException(this.i18n.commonTranslate('lead_already_converted'));
    }
    const data: Partial<LeadEntity> = { ...dto, updatedBy: user.id };
    if (dto.phone !== undefined) data.phoneNormalized = normalizePhone(dto.phone);
    if (dto.email !== undefined) data.email = normalizeEmail(dto.email);
    if (dto.taxCode !== undefined) data.taxCode = dto.taxCode?.trim() || null;
    await this.repo.update(id, data);
    await this.log(user, lead, 'UPDATE', 'Cập nhật tiềm năng', lead, data);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** QT-15: giao lại thì tính lại hạn liên hệ lần đầu nếu chưa liên hệ. */
  @DefTransaction()
  async assign(user: UserDto, id: string, dto: AssignLeadDto): Promise<SuccessResponse> {
    const lead = await this.getOrFail(id);
    if (lead.status === 'converted') {
      throw new BusinessException(this.i18n.commonTranslate('lead_already_converted'));
    }
    const data: Partial<LeadEntity> = { ownerEmployeeId: dto.ownerEmployeeId, updatedBy: user.id };
    if (!lead.firstContactedAt)
      data.firstContactDueAt = firstContactDue(new Date(), this.firstContactHours);
    await this.repo.update(id, data);
    await this.log(
      user,
      lead,
      'UPDATE',
      'Giao tiềm năng',
      { ownerEmployeeId: lead.ownerEmployeeId },
      data,
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  @DefTransaction()
  async markContacted(user: UserDto, id: string): Promise<SuccessResponse> {
    const lead = await this.getOrFail(id);
    this.assertTransition(lead, 'contacted');
    const data: Partial<LeadEntity> = {
      status: 'contacted',
      firstContactedAt: lead.firstContactedAt ?? new Date(),
      disqualifyReasonId: null,
      nurtureUntil: null,
      updatedBy: user.id,
    };
    await this.repo.update(id, data);
    await this.log(user, lead, 'UPDATE', 'Đã liên hệ tiềm năng', { status: lead.status }, data);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  @DefTransaction()
  async qualify(user: UserDto, id: string): Promise<SuccessResponse> {
    const lead = await this.getOrFail(id);
    this.assertTransition(lead, 'qualified');
    const data: Partial<LeadEntity> = {
      status: 'qualified',
      firstContactedAt: lead.firstContactedAt ?? new Date(),
      nurtureUntil: null,
      updatedBy: user.id,
    };
    await this.repo.update(id, data);
    await this.log(
      user,
      lead,
      'UPDATE',
      'Xác nhận tiềm năng đủ điều kiện',
      { status: lead.status },
      data,
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** QT-14: nuôi dưỡng phải có ngày hẹn lại trong tương lai. */
  @DefTransaction()
  async nurture(user: UserDto, id: string, dto: NurtureLeadDto): Promise<SuccessResponse> {
    const lead = await this.getOrFail(id);
    this.assertTransition(lead, 'nurturing');
    const today = new Date().toISOString().slice(0, 10);
    if (dto.nurtureUntil <= today) {
      throw new BusinessException(this.i18n.commonTranslate('nurture_date_must_be_future'));
    }
    const data: Partial<LeadEntity> = {
      status: 'nurturing',
      nurtureUntil: dto.nurtureUntil,
      updatedBy: user.id,
    };
    await this.repo.update(id, data);
    await this.log(
      user,
      lead,
      'UPDATE',
      'Chuyển nuôi dưỡng tiềm năng',
      { status: lead.status },
      data,
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** QT-14: loại bỏ phải có lý do thuộc nhóm lead_disqualify. */
  @DefTransaction()
  async disqualify(user: UserDto, id: string, dto: DisqualifyLeadDto): Promise<SuccessResponse> {
    const lead = await this.getOrFail(id);
    this.assertTransition(lead, 'disqualified');
    const reason = await this.reasonRepo.findOne({
      where: { id: dto.reasonId, appliesTo: 'lead_disqualify', isDeleted: false, isActive: true },
    });
    if (!reason) throw new BusinessException(this.i18n.commonTranslate('reason_invalid'));
    const data: Partial<LeadEntity> = {
      status: 'disqualified',
      disqualifyReasonId: reason.id,
      nurtureUntil: null,
      updatedBy: user.id,
    };
    await this.repo.update(id, data);
    await this.log(
      user,
      lead,
      'UPDATE',
      `Loại bỏ tiềm năng (${reason.name})`,
      { status: lead.status },
      data,
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /**
   * QT-12/13/16: chuyển đổi trong một giao dịch.
   * Khóa dòng tiềm năng (FOR UPDATE) để hai người bấm cùng lúc không tạo hai khách.
   */
  @DefTransaction()
  async convert(user: UserDto, id: string, dto: ConvertLeadDto) {
    const lead = await this.repo
      .createQueryBuilder('l')
      .setLock('pessimistic_write')
      .where('l.id = :id AND l.isDeleted = false', { id })
      .getOne();
    if (!lead) throw new NotFoundException(this.i18n.commonTranslate('lead_not_found'));
    this.assertTransition(lead, 'converted');
    if (lead.status === 'disqualified') {
      throw new BusinessException(this.i18n.commonTranslate('lead_invalid_transition'));
    }

    // 1. Khách hàng
    let customerId: string;
    if (dto.existingCustomerId) {
      customerId = (await this.customerService.getOrFail(dto.existingCustomerId)).id;
    } else {
      const base = dto.newCustomer ?? ({} as any);
      const customer = await this.customerService.createEntity(
        {
          customerType: lead.companyName ? 'company' : 'individual',
          name: lead.companyName || lead.fullName,
          taxCode: lead.taxCode,
          phone: lead.companyName ? undefined : lead.phone,
          email: lead.companyName ? undefined : lead.email,
          leadSourceId: lead.leadSourceId,
          ownerEmployeeId: lead.ownerEmployeeId || undefined,
          ...base,
        },
        user,
      );
      customerId = customer.id;
    }

    // 2. Liên hệ
    let contactId: string;
    if (dto.existingContactId) {
      const contact = await this.repo.manager.findOne('ContactEntity', {
        where: { id: dto.existingContactId, customerId, isDeleted: false },
      });
      if (!contact)
        throw new BusinessException(this.i18n.commonTranslate('contact_not_of_customer'));
      contactId = dto.existingContactId;
    } else {
      const contact = await this.customerService.createContactEntity(
        customerId,
        {
          fullName: lead.fullName,
          jobTitle: lead.jobTitle,
          phone: lead.phone,
          email: lead.email,
          isPrimary: !dto.existingCustomerId,
          ...(dto.newContact ?? {}),
        },
        user,
      );
      contactId = contact.id;
    }

    // 3. Cơ hội (tùy chọn)
    let opportunityId: string = null;
    if (dto.opportunity) {
      const opp = await this.opportunityService.createEntity(
        {
          name: dto.opportunity.name || lead.need?.slice(0, 200) || lead.fullName,
          customerId,
          contactId,
          salesStageId: dto.opportunity.salesStageId,
          amount: dto.opportunity.amount ?? Number(lead.expectedAmount ?? 0),
          expectedCloseDate: dto.opportunity.expectedCloseDate,
          ownerEmployeeId: lead.ownerEmployeeId || undefined,
          leadSourceId: lead.leadSourceId,
          campaignId: lead.campaignId,
        },
        user,
      );
      opportunityId = opp.id;
    }

    const data: Partial<LeadEntity> = {
      status: 'converted',
      convertedAt: new Date(),
      convertedCustomerId: customerId,
      convertedContactId: contactId,
      convertedOpportunityId: opportunityId,
      firstContactedAt: lead.firstContactedAt ?? new Date(),
      nurtureUntil: null,
      updatedBy: user.id,
    };
    await this.repo.update(id, data);
    await this.log(user, lead, 'UPDATE', 'Chuyển đổi tiềm năng', { status: lead.status }, data);
    return {
      message: this.i18n.commonTranslate('lead_convert_success'),
      data: { customerId, contactId, opportunityId },
    };
  }

  async softDelete(user: UserDto, id: string): Promise<SuccessResponse> {
    const lead = await this.getOrFail(id);
    if (lead.status === 'converted') {
      throw new BusinessException(this.i18n.commonTranslate('lead_already_converted'));
    }
    await this.repo.update(id, {
      isDeleted: true,
      deletedAt: new Date(),
      deletedBy: user.id,
      updatedBy: user.id,
    });
    await this.log(user, lead, 'DELETE', 'Xóa tiềm năng', lead, { isDeleted: true });
    return { message: this.i18n.commonTranslate('delete_success') };
  }

  async findOne(id: string, user?: UserDto) {
    const lead = await this.repo.findOne({
      where: { id, isDeleted: false },
      relations: { leadSource: true, ownerEmployee: true, disqualifyReason: true },
    });
    if (!lead) throw new NotFoundException(this.i18n.commonTranslate('lead_not_found'));
    if (user && !(await inScope(this.repo.manager, user, (lead as any).ownerEmployeeId)))
      throw new NotFoundException();
    const duplicates =
      lead.status === 'converted' ? [] : await this.customerService.findDuplicates(lead, lead.id);
    return { message: this.i18n.commonTranslate('find_success'), data: { ...lead, duplicates } };
  }

  async pagination(body: PaginationDto<LeadFilterDto>, user?: UserDto) {
    const { skip = 0, take = 20, where = {} as LeadFilterDto } = body;
    const base: any = { isDeleted: false };
    for (const f of ['status', 'leadSourceId', 'ownerEmployeeId', 'rating'])
      if (where[f]) base[f] = where[f];
    if (where.overdueFirstContact) {
      base.firstContactedAt = IsNull();
      base.firstContactDueAt = LessThan(new Date());
    }
    let w: any = base;
    if (where.keyword) {
      const k = `%${where.keyword}%`;
      w = [
        { ...base, fullName: UnaccentILike(k) },
        { ...base, companyName: UnaccentILike(k) },
        { ...base, code: UnaccentILike(k) },
        {
          ...base,
          phoneNormalized: UnaccentILike(`%${normalizePhone(where.keyword) ?? where.keyword}%`),
        },
      ];
    }
    const scope = user ? await scopeOf(this.repo.manager, user) : null;
    const scoped = (x: any) =>
      scope && !scope.all ? { ...x, ownerEmployeeId: In(scope.employeeIds) } : x;
    const [data, total] = await this.repo.findAndCount({
      where: Array.isArray(w) ? w.map(scoped) : scoped(w),
      skip,
      take,
      order: { createdDate: 'DESC' },
      relations: { leadSource: true, ownerEmployee: true },
    });
    return { data, total };
  }
}
