import { Injectable, NotFoundException } from '@nestjs/common';
import { In } from 'typeorm';
import { DefTransaction } from '~/common/core/decorator';
import { vnDate } from '~/common/helpers';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import { CustomerEntity, ProductEntity, SalesOrderEntity, TicketEntity } from '~/entities';
import { WarrantyClaimRepo, WarrantyRepo } from '~/repositories';
import { I18nCustomService } from '../i18n-custom-module/i18n.service';
import { NumberSeriesService } from '../number-series/number-series.service';
import {
  ClaimFilterDto,
  CreateClaimDto,
  RegisterWarrantyDto,
  UpdateClaimDto,
  WarrantyFilterDto,
} from './dto';
import { CLAIM_FLOW, warrantyExpiry } from './warranty.rules';

/** Quyền bảo hành theo số sê-ri và phiếu sửa chữa (NV-09). */
@Injectable()
export class WarrantyService {
  constructor(
    private readonly repo: WarrantyRepo,
    private readonly claims: WarrantyClaimRepo,
    private readonly numberSeries: NumberSeriesService,
    private readonly i18n: I18nCustomService,
  ) {}

  private err(key: string, args?: Record<string, any>): never {
    throw new BusinessException(this.i18n.commonTranslate(key, args as any));
  }

  /** Kích hoạt bảo hành tính từ ngày giao. */
  @DefTransaction()
  async register(user: UserDto, dto: RegisterWarrantyDto) {
    const m = this.repo.manager;
    const product = await m.findOne(ProductEntity, {
      where: { id: dto.productId, isDeleted: false },
    });
    if (!product) throw new NotFoundException(this.i18n.commonTranslate('product_not_found'));
    const customer = await m.findOne(CustomerEntity, {
      where: { id: dto.customerId, isDeleted: false },
    });
    if (!customer) throw new NotFoundException(this.i18n.commonTranslate('customer_not_found'));
    if (dto.salesOrderId) {
      const ok = await m.count(SalesOrderEntity, {
        where: { id: dto.salesOrderId, customerId: dto.customerId, isDeleted: false },
      });
      if (!ok) this.err('order_not_of_customer');
    }
    const months = dto.warrantyMonths ?? product.warrantyMonths;
    if (!months) this.err('warranty_months_required');
    const serials = [...new Set(dto.serialNos.map(s => s.trim().toUpperCase()).filter(Boolean))];
    const dup = await this.repo.findOne({
      where: { productId: dto.productId, serialNo: In(serials), isDeleted: false },
    });
    if (dup) this.err('warranty_serial_exists', { serial: dup.serialNo });
    const deliveredDate = dto.deliveredDate.slice(0, 10);
    await this.repo.insert(
      serials.map(serialNo => ({
        serialNo,
        productId: dto.productId,
        customerId: dto.customerId,
        salesOrderId: dto.salesOrderId,
        deliveredDate,
        warrantyMonths: months,
        expiresAt: warrantyExpiry(deliveredDate, months!),
        note: dto.note,
        createdBy: user.id,
      })) as any,
    );
    return {
      message: this.i18n.commonTranslate('create_success'),
      data: { count: serials.length },
    };
  }

  async pagination(body: PaginationDto<WarrantyFilterDto>) {
    const { skip = 0, take = 20, where = {} as WarrantyFilterDto } = body;
    const qb = this.repo
      .createQueryBuilder('w')
      .leftJoinAndSelect('w.product', 'p')
      .leftJoinAndSelect('w.customer', 'c')
      .where('w."isDeleted" = false');
    if (where.keyword)
      qb.andWhere('(w."serialNo" ILIKE :k OR c.name ILIKE :k OR c.code ILIKE :k)', {
        k: `%${where.keyword.trim()}%`,
      });
    if (where.customerId) qb.andWhere('w."customerId" = :c', { c: where.customerId });
    if (where.productId) qb.andWhere('w."productId" = :p', { p: where.productId });
    if (where.expiringDays)
      qb.andWhere('w."expiresAt" BETWEEN :d::date AND :d::date + :n::int', {
        d: vnDate(),
        n: Number(where.expiringDays),
      });
    const [rows, total] = await qb
      .orderBy('w.expiresAt', 'ASC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    const today = vnDate();
    return { data: rows.map(w => ({ ...w, inWarranty: String(w.expiresAt) >= today })), total };
  }

  /** Tra theo số sê-ri: còn hạn hay không và lịch sử sửa. */
  async lookup(serialNo: string) {
    const rows = await this.repo.find({
      where: { serialNo: serialNo.trim().toUpperCase(), isDeleted: false },
      relations: { product: true, customer: true },
    });
    if (!rows.length) throw new NotFoundException(this.i18n.commonTranslate('warranty_not_found'));
    const claims = await this.claims.find({
      where: { warrantyId: In(rows.map(r => r.id)), isDeleted: false },
      order: { receivedAt: 'DESC' },
    });
    const today = vnDate();
    return {
      data: rows.map(w => ({
        ...w,
        inWarranty: String(w.expiresAt) >= today,
        claims: claims.filter(c => c.warrantyId === w.id),
      })),
    };
  }

  @DefTransaction()
  async createClaim(user: UserDto, dto: CreateClaimDto) {
    const w = await this.repo.findOne({ where: { id: dto.warrantyId, isDeleted: false } });
    if (!w) throw new NotFoundException(this.i18n.commonTranslate('warranty_not_found'));
    const open = await this.claims.count({
      where: {
        warrantyId: w.id,
        status: In(['received', 'in_repair', 'ready']),
        isDeleted: false,
      },
    });
    if (open) this.err('warranty_claim_open');
    if (dto.ticketId) {
      const t = await this.repo.manager.findOne(TicketEntity, {
        where: { id: dto.ticketId, isDeleted: false },
      });
      if (!t || t.customerId !== w.customerId) this.err('ticket_not_of_customer');
    }
    const code = await this.numberSeries.next('warrantyClaim');
    const inWarranty = String(w.expiresAt) >= vnDate();
    const res = await this.claims.insert({
      ...dto,
      code,
      receivedAt: new Date(),
      inWarranty,
      status: 'received',
      createdBy: user.id,
    } as any);
    return {
      message: this.i18n.commonTranslate('create_success'),
      data: { id: res.identifiers[0].id, code, inWarranty },
    };
  }

  /** Hết hạn bảo hành thì phải có phí khách đã đồng ý trước khi sửa. */
  @DefTransaction()
  async updateClaim(user: UserDto, id: string, dto: UpdateClaimDto) {
    const c = await this.claims.findOne({ where: { id, isDeleted: false } });
    if (!c) throw new NotFoundException(this.i18n.commonTranslate('warranty_claim_not_found'));
    if (c.status === 'returned') this.err('warranty_claim_closed');
    const data: any = { ...dto, updatedBy: user.id };
    const next = dto.status ?? c.status;
    if (next !== c.status) {
      if (!CLAIM_FLOW[c.status].includes(next)) this.err('warranty_claim_bad_step');
      const fee = dto.repairFee ?? c.repairFee;
      if (next === 'in_repair' && !c.inWarranty && fee == null) this.err('repair_fee_required');
      const resolution = dto.resolution ?? c.resolution;
      if (next === 'ready' && !resolution) this.err('claim_resolution_required');
      if (next === 'returned') {
        data.returnedAt = new Date();
        const serial = (dto.replacementSerialNo ?? c.replacementSerialNo)?.trim().toUpperCase();
        if (c.status === 'ready' && resolution === 'replace')
          await this.replace(user, c.warrantyId, serial);
      }
    }
    await this.claims.update(id, data);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Đổi máy mới: máy mới hưởng phần thời hạn còn lại của máy cũ. */
  private async replace(user: UserDto, warrantyId: string, serial?: string) {
    if (!serial) this.err('replacement_serial_required');
    const w = (await this.repo.findOne({ where: { id: warrantyId } }))!;
    const dup = await this.repo.count({
      where: { productId: w.productId, serialNo: serial, isDeleted: false },
    });
    if (dup) this.err('warranty_serial_exists', { serial });
    await this.repo.insert({
      serialNo: serial,
      productId: w.productId,
      customerId: w.customerId,
      salesOrderId: w.salesOrderId,
      deliveredDate: vnDate(),
      warrantyMonths: w.warrantyMonths,
      expiresAt: w.expiresAt,
      note: `Đổi cho sê-ri ${w.serialNo}`,
      createdBy: user.id,
    } as any);
    await this.repo.update(w.id!, { isActive: false, updatedBy: user.id });
  }

  async claimPagination(body: PaginationDto<ClaimFilterDto>) {
    const { skip = 0, take = 20, where = {} as ClaimFilterDto } = body;
    const qb = this.claims
      .createQueryBuilder('x')
      .innerJoinAndSelect('x.warranty', 'w')
      .leftJoinAndSelect('w.product', 'p')
      .leftJoinAndSelect('w.customer', 'c')
      .where('x."isDeleted" = false');
    if (where.status) qb.andWhere('x.status = :s', { s: where.status });
    if (where.warrantyId) qb.andWhere('x."warrantyId" = :w', { w: where.warrantyId });
    if (where.keyword)
      qb.andWhere('(x.code ILIKE :k OR w."serialNo" ILIKE :k OR c.name ILIKE :k)', {
        k: `%${where.keyword.trim()}%`,
      });
    const [data, total] = await qb
      .orderBy('x.receivedAt', 'DESC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    return { data, total };
  }
}
