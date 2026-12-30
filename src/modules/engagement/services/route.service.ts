import { Injectable, NotFoundException } from '@nestjs/common';
import { In, IsNull } from 'typeorm';
import { DefTransaction } from '~/common/core/decorator';
import { inScope, scopeOf } from '~/common/helpers/scope.helper';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import { CustomerEntity, EmployeeEntity } from '~/entities';
import { RouteRepo, RouteStopRepo, VisitRepo } from '~/repositories';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { NumberSeriesService } from '../../number-series/number-series.service';
import { CalendarService } from '../../support/services/calendar.service';
import { CheckInDto, CheckOutDto, PlanRouteDto, SaveRouteDto, VisitFilterDto } from '../dto';
import { planRoute, toMinutes } from '../route-plan';
import { distanceMeters, routeKpis, routeScheduled } from '../engagement.rules';

const vnDate = (d = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(d);

/** Tuyến, kế hoạch trong ngày, check-in / check-out, chỉ số đi tuyến (NV-08). */
@Injectable()
export class RouteService {
  constructor(
    private readonly routes: RouteRepo,
    private readonly stops: RouteStopRepo,
    private readonly visits: VisitRepo,
    private readonly numberSeries: NumberSeriesService,
    private readonly calendars: CalendarService,
    private readonly i18n: I18nCustomService,
  ) {}

  private err(key: string): never {
    throw new BusinessException(this.i18n.commonTranslate(key));
  }

  // ---------- Tuyến ----------
  @DefTransaction()
  async create(user: UserDto, dto: SaveRouteDto) {
    if (!dto.weekdays.length) this.err('route_weekdays_required');
    const code = await this.numberSeries.next('route');
    const { customerIds, ...rest } = dto;
    const r = await this.routes.save(this.routes.create({ ...rest, code, createdBy: user.id }));
    await this.saveStops(user, r.id, customerIds);
    return { message: this.i18n.commonTranslate('create_success'), data: { id: r.id, code } };
  }

  @DefTransaction()
  async update(user: UserDto, id: string, dto: SaveRouteDto) {
    await this.getOrFail(id);
    const { customerIds, ...rest } = dto;
    await this.routes.update(id, { ...rest, updatedBy: user.id });
    await this.saveStops(user, id, customerIds);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  private async saveStops(user: UserDto, routeId: string, customerIds: string[]) {
    if (new Set(customerIds).size !== customerIds.length) this.err('route_duplicate_stop');
    await this.stops.delete({ routeId });
    for (const [i, c] of customerIds.entries())
      await this.stops.insert({
        routeId,
        customerId: c,
        sequence: i + 1,
        createdBy: user.id,
      } as any);
  }

  async getOrFail(id: string) {
    const r = await this.routes.findOne({
      where: { id, isDeleted: false },
      relations: { employee: true, stops: { customer: true } },
    });
    if (!r) throw new NotFoundException(this.i18n.commonTranslate('route_not_found'));
    r.stops?.sort((a, b) => a.sequence - b.sequence);
    return r;
  }

  async findOne(id: string) {
    return { data: await this.getOrFail(id) };
  }

  async list(user: UserDto) {
    const scope = await scopeOf(this.routes.manager, user);
    const qb = this.routes
      .createQueryBuilder('r')
      .leftJoinAndSelect('r.employee', 'e')
      .where('r."isDeleted" = false');
    if (!scope.all) qb.andWhere('r."employeeId" IN (:...ids)', { ids: scope.employeeIds });
    const rows = await qb.orderBy('r.code').getMany();
    const counts: { routeId: string; n: number }[] = rows.length
      ? await this.stops.query(
          `SELECT "routeId", COUNT(*)::int AS n FROM route_stops WHERE "isDeleted" = false AND "routeId" = ANY($1) GROUP BY "routeId"`,
          [rows.map(r => r.id)],
        )
      : [];
    return {
      data: rows.map(r => ({ ...r, stopCount: counts.find(c => c.routeId === r.id)?.n ?? 0 })),
    };
  }

  /** K-17: gợi ý thứ tự ghé ngắn hơn, có tính giờ mở cửa. Chỉ gợi ý, người dùng tự lưu. */
  async plan(dto: PlanRouteDto) {
    const rows = await this.routes.manager.find(CustomerEntity, {
      where: { id: In(dto.customerIds), isDeleted: false },
      select: {
        id: true,
        name: true,
        latitude: true,
        longitude: true,
        openFrom: true,
        openTo: true,
      },
    });
    const known = dto.customerIds.flatMap(id => rows.find(c => c.id === id) ?? []);
    const placed = known.filter(c => c.latitude != null && c.longitude != null);
    const missing = known.filter(c => !placed.includes(c)).map(c => ({ id: c.id, name: c.name }));
    if (placed.length < 2) this.err('route_plan_needs_location');
    const start =
      dto.startLat != null && dto.startLng != null
        ? { lat: dto.startLat, lng: dto.startLng }
        : null;
    const r = planRoute(
      placed.map(c => ({
        id: c.id!,
        lat: Number(c.latitude),
        lng: Number(c.longitude),
        open: toMinutes(c.openFrom),
        close: toMinutes(c.openTo),
      })),
      {
        start,
        startAt: toMinutes(dto.startAt) ?? 480,
        speedKmh: dto.speedKmh ?? 25,
        stayMinutes: dto.stayMinutes ?? 15,
      },
    );
    return {
      data: {
        ...r,
        missing,
        customerIds: [...r.after.order, ...missing.map(m => m.id!)],
      },
    };
  }

  async setActive(user: UserDto, id: string, isActive: boolean) {
    await this.routes.update(id, { isActive, updatedBy: user.id });
    return { message: this.i18n.commonTranslate('update_success') };
  }

  // ---------- Kế hoạch ngày ----------
  /** Điểm cần ghé trong ngày theo tuyến, kèm lần ghé đã có. */
  async myDay(user: UserDto, date = vnDate(), employeeId?: string) {
    const emp = employeeId ?? user.employeeId;
    if (!emp) this.err('employee_required');
    const routes = await this.routes.find({
      where: { employeeId: emp, isActive: true, isDeleted: false },
      relations: { stops: { customer: true } },
    });
    const today = routes.filter(r => routeScheduled(r, date));
    const visits = await this.visits.find({
      where: { employeeId: emp, visitDate: date, isDeleted: false },
      order: { checkInAt: 'ASC' },
    });
    const stops = today.flatMap(r =>
      (r.stops ?? [])
        .sort((a, b) => a.sequence - b.sequence)
        .map(s => {
          const c = s.customer!;
          const v = visits.find(x => x.customerId === s.customerId);
          return {
            routeId: r.id,
            routeName: r.name,
            sequence: s.sequence,
            customerId: s.customerId,
            customerCode: c.code,
            customerName: c.name,
            address: c.address,
            phone: c.phone,
            latitude: c.latitude,
            longitude: c.longitude,
            openFrom: c.openFrom,
            openTo: c.openTo,
            radiusMeters: r.radiusMeters,
            visit: v ?? null,
          };
        }),
    );
    const extra = visits.filter(v => !stops.some(s => s.customerId === v.customerId));
    const openVisit = visits.find(v => !v.checkOutAt) ?? null;
    return {
      data: {
        date,
        stops,
        extraVisits: extra,
        openVisit,
        locationHours: await this.calendars.workdaySpan(new Date()),
        planned: stops.length,
        visited: stops.filter(s => s.visit).length,
      },
    };
  }

  // ---------- Check-in / out ----------
  /** Check-in: luôn ghi; xa quá bán kính thì đánh dấu bất thường, không chặn (QT-41). Gửi lại cùng clientRef không tạo trùng (QT-42). */
  @DefTransaction()
  async checkIn(user: UserDto, dto: CheckInDto) {
    if (!user.employeeId) this.err('employee_required');
    if (dto.clientRef) {
      const dup = await this.visits.findOne({ where: { clientRef: dto.clientRef } });
      if (dup)
        return {
          message: this.i18n.commonTranslate('visit_duplicate'),
          data: {
            id: dup.id,
            duplicate: true,
            abnormal: dup.abnormal,
            distanceMeters: dup.distanceMeters,
          },
        };
    }
    const open = await this.visits.findOne({
      where: { employeeId: user.employeeId, isDeleted: false, checkOutAt: IsNull() },
      order: { checkInAt: 'DESC' },
    });
    if (open && !open.checkOutAt) this.err('visit_open_exists');
    const customer = await this.visits.manager.findOne(CustomerEntity, {
      where: { id: dto.customerId, isDeleted: false },
    });
    if (!customer) throw new NotFoundException(this.i18n.commonTranslate('customer_not_found'));
    const deviceAt = new Date(dto.deviceAt);
    const date = vnDate(deviceAt);
    // QT-44: ngoài giờ làm thì không lưu vị trí, dù ứng dụng có gửi lên.
    const span = await this.calendars.workdaySpan(deviceAt);
    const offHours =
      span !== undefined && !(span && deviceAt >= span.start && deviceAt <= span.end);
    const { lat, lng } = offHours ? ({} as CheckInDto) : dto;
    const routes = await this.routes.find({
      where: { employeeId: user.employeeId, isActive: true, isDeleted: false },
      relations: { stops: true },
    });
    const route = routes.find(
      r =>
        (!dto.routeId || r.id === dto.routeId) &&
        routeScheduled(r, date) &&
        r.stops?.some(s => s.customerId === dto.customerId),
    );
    const radius = route?.radiusMeters ?? routes[0]?.radiusMeters ?? 200;
    let distance: number | null = null;
    let setLocation = false;
    if (lat != null && lng != null) {
      if (customer.latitude != null && customer.longitude != null)
        distance = distanceMeters(lat, lng, Number(customer.latitude), Number(customer.longitude));
      else if (dto.setCustomerLocation) setLocation = true;
    }
    const abnormal = (!offHours && lat == null) || (distance != null && distance > radius);
    const v = await this.visits.save(
      this.visits.create({
        employeeId: user.employeeId,
        customerId: dto.customerId,
        routeId: route?.id ?? dto.routeId,
        visitDate: date,
        planned: !!route,
        checkInAt: new Date(),
        checkInDeviceAt: deviceAt,
        checkInLat: lat,
        checkInLng: lng,
        distanceMeters: distance ?? undefined,
        abnormal,
        clientRef: dto.clientRef,
        createdBy: user.id,
      }),
    );
    if (setLocation)
      await this.visits.manager.update(CustomerEntity, customer.id, {
        latitude: lat,
        longitude: lng,
        updatedBy: user.id,
      });
    return {
      message: this.i18n.commonTranslate(
        offHours
          ? 'visit_checked_in_off_hours'
          : abnormal
            ? 'visit_checked_in_abnormal'
            : 'visit_checked_in',
      ),
      data: {
        id: v.id,
        abnormal,
        distanceMeters: distance,
        radiusMeters: radius,
        planned: !!route,
        locationSaved: setLocation,
      },
    };
  }

  /** Check-out bắt buộc ghi chú; kèm ảnh, tồn, đối thủ. */
  async checkOut(user: UserDto, id: string, dto: CheckOutDto) {
    const v = await this.visits.findOne({ where: { id, isDeleted: false } });
    if (!v || v.employeeId !== user.employeeId)
      throw new NotFoundException(this.i18n.commonTranslate('visit_not_found'));
    if (v.checkOutAt)
      return { message: this.i18n.commonTranslate('visit_duplicate'), data: { id } };
    await this.visits.update(id, {
      checkOutAt: new Date(),
      checkOutDeviceAt: new Date(dto.deviceAt),
      note: dto.note,
      stockNote: dto.stockNote,
      competitorNote: dto.competitorNote,
      photos: dto.photos ?? [],
      updatedBy: user.id,
    });
    return { message: this.i18n.commonTranslate('visit_checked_out') };
  }

  async visitDetail(user: UserDto, id: string) {
    const v = await this.visits.findOne({
      where: { id, isDeleted: false },
      relations: { customer: true, employee: true },
    });
    if (!v || !(await inScope(this.visits.manager, user, v.employeeId)))
      throw new NotFoundException(this.i18n.commonTranslate('visit_not_found'));
    return { data: { ...v, orders: await this.ordersDuring([v]) } };
  }

  /** Đơn lập trong lúc ghé (đơn công ty hoặc đơn điểm bán của nhà phân phối). */
  private async ordersDuring(vs: { id?: string }[]) {
    if (!vs.length) return [];
    const rows: any[] = await this.visits.manager.query(
      `SELECT v.id AS "visitId", x.kind, x.id, x.code, x.amount
         FROM unnest($1::uuid[]) AS vid(id)
         JOIN visits v ON v.id = vid.id
         JOIN LATERAL (
           SELECT 'sales_order' AS kind, o.id, o.code, o."grandTotal" AS amount, o."createdDate" AS at, o."customerId" AS cust, o."createdBy" AS by FROM sales_orders o WHERE o."isDeleted" = false
           UNION ALL
           SELECT 'distributor_order', d.id, d.code, d."totalAmount", d."createdDate", d."outletId", d."createdBy" FROM distributor_orders d WHERE d."isDeleted" = false
         ) x ON x.cust = v."customerId" AND x.by = (SELECT u.id FROM users u WHERE u."employeeId" = v."employeeId" LIMIT 1)
              AND x.at >= v."checkInAt" AND x.at <= COALESCE(v."checkOutAt", v."checkInAt" + interval '4 hours')`,
      [vs.map(v => v.id)],
    );
    return rows;
  }

  async visitPagination(user: UserDto, body: PaginationDto<VisitFilterDto>) {
    const { skip = 0, take = 20, where = {} as VisitFilterDto } = body;
    const qb = this.visits
      .createQueryBuilder('v')
      .leftJoinAndSelect('v.customer', 'c')
      .leftJoinAndSelect('v.employee', 'e')
      .where('v."isDeleted" = false');
    const scope = await scopeOf(this.visits.manager, user);
    if (!scope.all) qb.andWhere('v."employeeId" IN (:...ids)', { ids: scope.employeeIds });
    if (where.employeeId) qb.andWhere('v."employeeId" = :e', { e: where.employeeId });
    if (where.customerId) qb.andWhere('v."customerId" = :c', { c: where.customerId });
    if (where.from) qb.andWhere('v."visitDate" >= :f', { f: where.from });
    if (where.to) qb.andWhere('v."visitDate" <= :t', { t: where.to });
    if (where.abnormal) qb.andWhere('v.abnormal = true');
    const [data, total] = await qb
      .orderBy('v.checkInAt', 'DESC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    return { data, total };
  }

  /** Chỉ số đi tuyến theo nhân viên trong khoảng ngày. */
  async kpis(user: UserDto, from: string, to: string, employeeId?: string) {
    const scope = await scopeOf(this.visits.manager, user);
    let emps: string[];
    if (employeeId) emps = [employeeId];
    else if (scope.all)
      emps = (
        await this.routes.find({ where: { isDeleted: false }, select: { employeeId: true } })
      ).map(r => r.employeeId);
    else emps = scope.employeeIds;
    emps = [...new Set(emps)].filter(e => scope.all || scope.employeeIds.includes(e));
    const out: any[] = [];
    for (const emp of emps) {
      const routes = await this.routes.find({
        where: { employeeId: emp, isDeleted: false },
        relations: { stops: true, employee: true },
      });
      const visits = await this.visits
        .createQueryBuilder('v')
        .where(
          'v."employeeId" = :e AND v."visitDate" BETWEEN :f AND :t AND v."isDeleted" = false',
          { e: emp, f: from, t: to },
        )
        .getMany();
      let plannedStops = 0,
        plannedVisited = 0;
      for (
        let d = new Date(`${from}T00:00:00Z`);
        d <= new Date(`${to}T00:00:00Z`);
        d = new Date(d.getTime() + 86_400_000)
      ) {
        const day = d.toISOString().slice(0, 10);
        for (const r of routes.filter(x => x.isActive && routeScheduled(x, day))) {
          for (const s of r.stops ?? []) {
            plannedStops++;
            if (visits.some(v => v.visitDate === day && v.customerId === s.customerId))
              plannedVisited++;
          }
        }
      }
      const orders = await this.ordersDuring(visits);
      const withOrder = new Set(orders.map(o => o.visitId)).size;
      const value = orders.reduce((s, o) => s + Number(o.amount), 0);
      out.push({
        employeeId: emp,
        employeeName:
          routes[0]?.employee?.fullName ??
          (await this.visits.manager.findOne(EmployeeEntity, { where: { id: emp } }))?.fullName,
        plannedStops,
        plannedVisited,
        visits: visits.length,
        abnormal: visits.filter(v => v.abnormal).length,
        visitsWithOrder: withOrder,
        orderCount: orders.length,
        orderValue: value,
        ...routeKpis(plannedStops, plannedVisited, visits.length, withOrder, value, orders.length),
      });
    }
    return { data: out };
  }
}
