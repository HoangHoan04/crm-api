import { inScope, scopeOf } from '~/common/helpers/scope.helper';
import { Injectable, NotFoundException } from '@nestjs/common';
import { Between, In } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { DefTransaction } from '~/common/core/decorator';
import { BaseEnum } from '~/common/enums';
import { SuccessResponse } from '~/common/helpers';
import { CRM_ROLES, getRoleCodes } from '~/common/helpers/role.helper';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import {
  ContactEntity,
  CustomerEntity,
  OpportunityEntity,
  QuotationEntity,
  SalesStageEntity,
} from '~/entities';
import {
  OpportunityRepo,
  OpportunityStageLogRepo,
  ReasonCodeRepo,
  SalesStageRepo,
} from '~/repositories';
import { UnaccentILike } from '~/typeorm/custom-operator';
import { ActionLogService } from '../action-log/action-log.service';
import { I18nCustomService } from '../i18n-custom-module/i18n.service';
import { NumberSeriesService } from '../number-series/number-series.service';
import {
  ChangeCloseDateDto,
  ChangeStageDto,
  CloseLostDto,
  CloseWonDto,
  CreateOpportunityDto,
  ForecastQueryDto,
  OpportunityFilterDto,
  ReopenDto,
  UpdateOpportunityDto,
} from './dto';
import { buildForecast, defaultForecastCategory, weightedAmount } from './opportunity.rules';

@Injectable()
export class OpportunityService {
  constructor(
    private readonly repo: OpportunityRepo,
    private readonly stageRepo: SalesStageRepo,
    private readonly stageLogRepo: OpportunityStageLogRepo,
    private readonly reasonRepo: ReasonCodeRepo,
    private readonly numberSeries: NumberSeriesService,
    private readonly i18n: I18nCustomService,
    private readonly actionLogService: ActionLogService,
  ) {}

  private async log(
    user: UserDto,
    opp: OpportunityEntity,
    action: string,
    description: string,
    before: unknown,
    after: unknown,
  ) {
    await this.actionLogService.create({
      entityId: opp.id,
      entityType: 'OpportunityEntity',
      actionType: BaseEnum.ACTION_LOG[action].code,
      createdBy: user.id,
      actorCode: user.code,
      actorName: user.name,
      description: `${description}: ${opp.code} - ${opp.name}`,
      dataBefore: JSON.stringify(before ?? {}),
      dataAfter: JSON.stringify(after ?? {}),
    } as any);
  }

  private async writeStageLog(
    user: UserDto,
    opp: OpportunityEntity,
    fromStageId: string | null,
    toStage: SalesStageEntity,
    amount: number,
    note?: string,
  ) {
    await this.stageLogRepo.insert(
      this.stageLogRepo.create({
        id: uuidv4(),
        opportunityId: opp.id,
        fromStageId,
        toStageId: toStage.id,
        changedAt: new Date(),
        changedBy: user.id,
        amount,
        probability: toStage.probability,
        note,
        createdBy: user.id,
      }),
    );
  }

  async getOrFail(id: string): Promise<OpportunityEntity> {
    const opp = await this.repo.findOne({ where: { id, isDeleted: false } });
    if (!opp) throw new NotFoundException(this.i18n.commonTranslate('opportunity_not_found'));
    return opp;
  }

  private async getStage(id: string): Promise<SalesStageEntity> {
    const stage = await this.stageRepo.findOne({ where: { id, isDeleted: false, isActive: true } });
    if (!stage) throw new NotFoundException(this.i18n.commonTranslate('sales_stage_not_found'));
    return stage;
  }

  private async firstOpenStage(): Promise<SalesStageEntity> {
    const stage = await this.stageRepo.findOne({
      where: { stageType: 'open', isDeleted: false, isActive: true },
      order: { stageOrder: 'ASC' },
    });
    if (!stage) throw new BusinessException(this.i18n.commonTranslate('no_open_stage'));
    return stage;
  }

  private assertOpen(opp: OpportunityEntity) {
    if (opp.status !== 'open')
      throw new BusinessException(this.i18n.commonTranslate('opportunity_closed'));
  }

  /** Tạo cơ hội; dùng chung cho API và cho chuyển đổi tiềm năng. */
  async createEntity(dto: CreateOpportunityDto, user: UserDto): Promise<OpportunityEntity> {
    const customer = await this.repo.manager.findOne(CustomerEntity, {
      where: { id: dto.customerId, isDeleted: false },
    });
    if (!customer) throw new NotFoundException(this.i18n.commonTranslate('customer_not_found'));
    if (dto.contactId) {
      const contact = await this.repo.manager.findOne(ContactEntity, {
        where: { id: dto.contactId, customerId: dto.customerId, isDeleted: false },
      });
      if (!contact)
        throw new BusinessException(this.i18n.commonTranslate('contact_not_of_customer'));
    }
    const stage = dto.salesStageId
      ? await this.getStage(dto.salesStageId)
      : await this.firstOpenStage();
    if (stage.stageType !== 'open')
      throw new BusinessException(this.i18n.commonTranslate('stage_must_be_open'));
    const ownerEmployeeId = dto.ownerEmployeeId || customer.ownerEmployeeId || user.employeeId;
    const opp = this.repo.create({
      ...dto,
      id: uuidv4(),
      code: await this.numberSeries.next('opportunity'),
      salesStageId: stage.id,
      probability: stage.probability,
      forecastCategory: defaultForecastCategory(stage.probability),
      opportunityType: dto.opportunityType || 'new',
      ownerEmployeeId,
      status: 'open',
      createdBy: user.id,
    });
    await this.repo.insert(opp);
    await this.writeStageLog(user, opp, null, stage, dto.amount, 'Tạo cơ hội');
    await this.log(user, opp, 'CREATE', 'Tạo cơ hội', {}, opp);
    return opp;
  }

  @DefTransaction()
  async create(dto: CreateOpportunityDto, user: UserDto) {
    const opp = await this.createEntity(dto, user);
    return {
      message: this.i18n.commonTranslate('create_success'),
      data: { id: opp.id, code: opp.code },
    };
  }

  @DefTransaction()
  async update(user: UserDto, id: string, dto: UpdateOpportunityDto): Promise<SuccessResponse> {
    const opp = await this.getOrFail(id);
    this.assertOpen(opp);
    if (dto.contactId) {
      const contact = await this.repo.manager.findOne(ContactEntity, {
        where: { id: dto.contactId, customerId: opp.customerId, isDeleted: false },
      });
      if (!contact)
        throw new BusinessException(this.i18n.commonTranslate('contact_not_of_customer'));
    }
    const data: Partial<OpportunityEntity> = { ...dto, updatedBy: user.id };
    await this.repo.update(id, data);
    await this.log(user, opp, 'UPDATE', 'Cập nhật cơ hội', opp, data);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** QT-08: đổi giai đoạn thì xác suất lấy theo giai đoạn và ghi lịch sử. */
  @DefTransaction()
  async changeStage(user: UserDto, id: string, dto: ChangeStageDto): Promise<SuccessResponse> {
    const opp = await this.getOrFail(id);
    this.assertOpen(opp);
    const stage = await this.getStage(dto.salesStageId);
    if (stage.stageType !== 'open') {
      throw new BusinessException(this.i18n.commonTranslate('use_close_api'));
    }
    if (stage.id === opp.salesStageId)
      return { message: this.i18n.commonTranslate('update_success') };
    const data: Partial<OpportunityEntity> = {
      salesStageId: stage.id,
      probability: stage.probability,
      forecastCategory: defaultForecastCategory(stage.probability),
      updatedBy: user.id,
    };
    await this.repo.update(id, data);
    await this.writeStageLog(user, opp, opp.salesStageId, stage, Number(opp.amount), dto.note);
    await this.log(
      user,
      opp,
      'UPDATE',
      `Chuyển giai đoạn sang ${stage.name}`,
      { salesStageId: opp.salesStageId },
      data,
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  private async closingStage(type: 'won' | 'lost'): Promise<SalesStageEntity> {
    const stage = await this.stageRepo.findOne({
      where: { stageType: type, isDeleted: false, isActive: true },
      order: { stageOrder: 'ASC' },
    });
    if (!stage) throw new BusinessException(this.i18n.commonTranslate(`no_${type}_stage`));
    return stage;
  }

  @DefTransaction()
  async closeWon(user: UserDto, id: string, dto: CloseWonDto): Promise<SuccessResponse> {
    const opp = await this.getOrFail(id);
    this.assertOpen(opp);
    const stage = await this.closingStage('won');
    const amount = dto.amount ?? Number(opp.amount);
    const data: Partial<OpportunityEntity> = {
      status: 'won',
      salesStageId: stage.id,
      probability: 100,
      amount,
      forecastCategory: 'commit',
      closedAt: new Date(),
      updatedBy: user.id,
    };
    await this.repo.update(id, data);
    await this.writeStageLog(user, opp, opp.salesStageId, stage, amount, dto.note);
    await this.log(user, opp, 'UPDATE', 'Chốt thắng cơ hội', { status: opp.status }, data);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** QT-23: thua phải có lý do. QT-24: còn báo giá hiệu lực thì phải đóng báo giá trước. */
  @DefTransaction()
  async closeLost(user: UserDto, id: string, dto: CloseLostDto): Promise<SuccessResponse> {
    const opp = await this.getOrFail(id);
    this.assertOpen(opp);
    const liveQuotes = await this.repo.manager.count(QuotationEntity, {
      where: {
        opportunityId: id,
        status: In(['draft', 'pending', 'approved', 'sent']),
        isDeleted: false,
      },
    });
    if (liveQuotes)
      throw new BusinessException(this.i18n.commonTranslate('opportunity_has_live_quotation'));
    const reason = await this.reasonRepo.findOne({
      where: { id: dto.reasonId, appliesTo: 'opportunity_lost', isDeleted: false, isActive: true },
    });
    if (!reason) throw new BusinessException(this.i18n.commonTranslate('reason_invalid'));
    const stage = await this.closingStage('lost');
    const data: Partial<OpportunityEntity> = {
      status: 'lost',
      salesStageId: stage.id,
      probability: 0,
      forecastCategory: 'omitted',
      lostReasonId: reason.id,
      competitor: dto.competitor ?? opp.competitor,
      closedAt: new Date(),
      updatedBy: user.id,
    };
    await this.repo.update(id, data);
    await this.writeStageLog(
      user,
      opp,
      opp.salesStageId,
      stage,
      Number(opp.amount),
      dto.note ?? reason.name,
    );
    await this.log(
      user,
      opp,
      'UPDATE',
      `Chốt thua cơ hội (${reason.name})`,
      { status: opp.status },
      data,
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** QT-25: lùi ngày chốt phải ghi lý do và đếm số lần đổi. */
  @DefTransaction()
  async changeCloseDate(
    user: UserDto,
    id: string,
    dto: ChangeCloseDateDto,
  ): Promise<SuccessResponse> {
    const opp = await this.getOrFail(id);
    this.assertOpen(opp);
    if (dto.expectedCloseDate === String(opp.expectedCloseDate)) {
      return { message: this.i18n.commonTranslate('update_success') };
    }
    const data: Partial<OpportunityEntity> = {
      expectedCloseDate: dto.expectedCloseDate,
      closeDateChangeCount: opp.closeDateChangeCount + 1,
      updatedBy: user.id,
    };
    await this.repo.update(id, data);
    await this.log(
      user,
      opp,
      'UPDATE',
      `Đổi ngày dự kiến chốt (${dto.reason})`,
      { expectedCloseDate: opp.expectedCloseDate },
      data,
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  @DefTransaction()
  async reopen(user: UserDto, id: string, dto: ReopenDto): Promise<SuccessResponse> {
    const opp = await this.getOrFail(id);
    if (opp.status === 'open')
      throw new BusinessException(this.i18n.commonTranslate('opportunity_not_closed'));
    // QT-27: đã đóng thì chỉ quản lý được mở lại.
    if (!user.isAdmin) {
      const roles = await getRoleCodes(this.repo.manager, user.id);
      if (
        ![CRM_ROLES.TEAM_LEAD, CRM_ROLES.SALES_DIRECTOR, CRM_ROLES.DIRECTOR].some(r => roles.has(r))
      )
        throw new BusinessException(this.i18n.commonTranslate('opportunity_reopen_manager_only'));
    }
    const stage = await this.getStage(dto.salesStageId);
    if (stage.stageType !== 'open')
      throw new BusinessException(this.i18n.commonTranslate('stage_must_be_open'));
    const data: Partial<OpportunityEntity> = {
      status: 'open',
      salesStageId: stage.id,
      probability: stage.probability,
      forecastCategory: defaultForecastCategory(stage.probability),
      closedAt: null,
      lostReasonId: null,
      updatedBy: user.id,
    };
    await this.repo.update(id, data);
    await this.writeStageLog(
      user,
      opp,
      opp.salesStageId,
      stage,
      Number(opp.amount),
      `Mở lại: ${dto.reason}`,
    );
    await this.log(
      user,
      opp,
      'UPDATE',
      `Mở lại cơ hội (${dto.reason})`,
      { status: opp.status },
      data,
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async softDelete(user: UserDto, id: string): Promise<SuccessResponse> {
    const opp = await this.getOrFail(id);
    if (opp.status === 'won')
      throw new BusinessException(this.i18n.commonTranslate('opportunity_won_cannot_delete'));
    await this.repo.update(id, {
      isDeleted: true,
      deletedAt: new Date(),
      deletedBy: user.id,
      updatedBy: user.id,
    });
    await this.log(user, opp, 'DELETE', 'Xóa cơ hội', opp, { isDeleted: true });
    return { message: this.i18n.commonTranslate('delete_success') };
  }

  async findOne(id: string, user?: UserDto) {
    const opp = await this.repo.findOne({
      where: { id, isDeleted: false },
      relations: {
        customer: true,
        contact: true,
        salesStage: true,
        ownerEmployee: true,
        lostReason: true,
      },
    });
    if (!opp) throw new NotFoundException(this.i18n.commonTranslate('opportunity_not_found'));
    if (user && !(await inScope(this.repo.manager, user, (opp as any).ownerEmployeeId)))
      throw new NotFoundException();
    const stageLogs = await this.stageLogRepo.find({
      where: { opportunityId: id, isDeleted: false },
      order: { changedAt: 'ASC' },
    });
    return {
      message: this.i18n.commonTranslate('find_success'),
      data: { ...opp, weightedAmount: weightedAmount(opp.amount, opp.probability), stageLogs },
    };
  }

  async pagination(body: PaginationDto<OpportunityFilterDto>, user?: UserDto) {
    const { skip = 0, take = 20, where = {} as OpportunityFilterDto } = body;
    const base: any = { isDeleted: false };
    for (const f of ['customerId', 'salesStageId', 'ownerEmployeeId', 'status'])
      if (where[f]) base[f] = where[f];
    if (where.closeFrom && where.closeTo)
      base.expectedCloseDate = Between(where.closeFrom, where.closeTo);
    const w = where.keyword
      ? [
          { ...base, name: UnaccentILike(`%${where.keyword}%`) },
          { ...base, code: UnaccentILike(`%${where.keyword}%`) },
        ]
      : base;
    const scope = user ? await scopeOf(this.repo.manager, user) : null;
    const scoped = (x: any) =>
      scope && !scope.all ? { ...x, ownerEmployeeId: In(scope.employeeIds) } : x;
    const [rows, total] = await this.repo.findAndCount({
      where: Array.isArray(w) ? w.map(scoped) : scoped(w),
      skip,
      take,
      order: { expectedCloseDate: 'ASC' },
      relations: { customer: true, salesStage: true, ownerEmployee: true },
    });
    const data = rows.map(r => ({ ...r, weightedAmount: weightedAmount(r.amount, r.probability) }));
    return { data, total };
  }

  /** Dự báo doanh số theo tháng dự kiến chốt (NV-04). */
  async forecast(q: ForecastQueryDto) {
    const where: any = { isDeleted: false, expectedCloseDate: Between(q.from, q.to) };
    if (q.ownerEmployeeId) where.ownerEmployeeId = q.ownerEmployeeId;
    const rows = await this.repo.find({
      where,
      select: {
        amount: true,
        probability: true,
        forecastCategory: true,
        status: true,
        expectedCloseDate: true,
      },
    });
    return buildForecast(rows as any);
  }
}
