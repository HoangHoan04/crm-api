import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { SYSTEM_USER_ID } from '~/common/constants';
import { DefTransaction } from '~/common/core/decorator';
import { normalizeEmail, normalizePhone } from '~/common/helpers/phone.helper';
import { isUuid } from '~/common/helpers/validate.helper';
import { UserDto } from '~/dto';
import { ActionLogService } from '~/modules/action-log/action-log.service';
import { ConsentService } from '~/modules/privacy/services/consent.service';
import { ANONYMIZED, SubjectService } from '~/modules/privacy/services/subject.service';
import { LeadRepo } from '~/repositories';
import { PrivacyExecuteDto, PrivacyFindDto, PrivacyRecordDto } from '../dto';

const CORE_USER = { id: SYSTEM_USER_ID, username: 'core', name: 'Core Platform' } as UserDto;
const TYPES: Record<string, string> = { CUSTOMER: 'customer', CONTACT: 'contact', LEAD: 'lead' };
const OPEN_KEEP = 'Khách còn đơn chưa xong hoặc còn công nợ, phải giữ để thực hiện hợp đồng';
const STAFF_KEEP =
  'Hồ sơ nhân viên do phân hệ nhân sự quản lý, CRM giữ để ghi người thực hiện chứng từ';

/** Tìm và xử lý dữ liệu cá nhân theo yêu cầu do Core tiếp nhận (Nghị định 356/2025). */
@Injectable()
export class CorePrivacyService {
  constructor(
    private readonly leads: LeadRepo,
    private readonly subjects: SubjectService,
    private readonly consents: ConsentService,
    private readonly actionLog: ActionLogService,
  ) {}

  private get em(): EntityManager {
    return this.leads.manager;
  }

  /** Đơn chưa xong hoặc còn nợ thì chưa được xóa thông tin liên hệ. */
  private async busy(customerId: string) {
    const [r] = await this.em.query(
      `SELECT EXISTS (SELECT 1 FROM sales_orders WHERE "customerId" = $1 AND "isDeleted" = false
                AND status IN ('confirmed','in_progress','on_hold'))
           OR EXISTS (SELECT 1 FROM invoices WHERE "customerId" = $1 AND "isDeleted" = false AND kind = 'invoice'
                AND status IN ('requested','issued','partially_paid')) AS busy`,
      [customerId],
    );
    return !!r?.busy;
  }

  async find(d: PrivacyFindDto) {
    const email = normalizeEmail(d.email);
    const phone = normalizePhone(d.phone);
    const idNumber = d.idNumber?.replace(/\s/g, '') || null;
    if (!email && !phone && !idNumber) return { items: [] };
    const items: any[] = [];
    // Gồm cả bản ghi đã xóa mềm, vì dữ liệu vẫn còn trong CSDL.
    const customers = await this.em.query(
      `SELECT id, code, name, phone, email, address, "taxCode" FROM customers
        WHERE "customerType" = 'individual'
          AND (($1::text IS NOT NULL AND lower(email) = $1) OR ($2::text IS NOT NULL AND "phoneNormalized" = $2)
            OR ($3::text IS NOT NULL AND "taxCode" = $3)) LIMIT 200`,
      [email, phone, idNumber],
    );
    for (const c of customers) {
      const busy = await this.busy(c.id);
      items.push({
        category: 'CUSTOMER',
        categoryName: 'Khách hàng cá nhân',
        recordId: c.id,
        label: `${c.code} ${c.name}`,
        data: {
          'Họ tên': c.name,
          'Điện thoại': c.phone,
          Email: c.email,
          'Địa chỉ': c.address,
          'Mã số thuế': c.taxCode,
        },
        canErase: !busy,
        keepReason: busy ? OPEN_KEEP : null,
      });
    }
    if (email || phone) {
      const contacts = await this.em.query(
        `SELECT c.id, c."fullName", c.phone, c.email, c."jobTitle", k.name AS customer
           FROM contacts c LEFT JOIN customers k ON k.id = c."customerId"
          WHERE ($1::text IS NOT NULL AND lower(c.email) = $1) OR ($2::text IS NOT NULL AND c."phoneNormalized" = $2) LIMIT 200`,
        [email, phone],
      );
      for (const c of contacts)
        items.push({
          category: 'CONTACT',
          categoryName: 'Người liên hệ',
          recordId: c.id,
          label: c.customer ? `${c.fullName} (${c.customer})` : c.fullName,
          data: {
            'Họ tên': c.fullName,
            'Điện thoại': c.phone,
            Email: c.email,
            'Chức vụ': c.jobTitle,
          },
          canErase: true,
          keepReason: null,
        });
      const leads = await this.em.query(
        `SELECT id, code, "fullName", phone, email, "companyName", need FROM leads
          WHERE ($1::text IS NOT NULL AND lower(email) = $1) OR ($2::text IS NOT NULL AND "phoneNormalized" = $2) LIMIT 200`,
        [email, phone],
      );
      for (const l of leads)
        items.push({
          category: 'LEAD',
          categoryName: 'Khách tiềm năng',
          recordId: l.id,
          label: `${l.code} ${l.fullName}`,
          data: {
            'Họ tên': l.fullName,
            'Điện thoại': l.phone,
            Email: l.email,
            'Công ty': l.companyName,
            'Nhu cầu': l.need,
          },
          canErase: true,
          keepReason: null,
        });
      const staff = await this.em.query(
        `SELECT id, code, "fullName", phone, email FROM employees
          WHERE ($1::text IS NOT NULL AND lower(email) = $1) OR ($2::text IS NOT NULL AND regexp_replace(phone, '\\D', '', 'g') = $2) LIMIT 50`,
        [email, phone],
      );
      for (const e of staff)
        items.push({
          category: 'EMPLOYEE',
          categoryName: 'Nhân viên',
          recordId: e.id,
          label: `${e.code} ${e.fullName}`,
          data: { 'Họ tên': e.fullName, 'Điện thoại': e.phone, Email: e.email },
          canErase: false,
          keepReason: STAFF_KEEP,
        });
    }
    return { items };
  }

  async execute(d: PrivacyExecuteDto) {
    const results = [];
    for (const r of d.records) {
      try {
        results.push({ recordId: r.recordId, ...(await this.one(d, r)) });
      } catch (e: any) {
        results.push({
          recordId: r.recordId,
          ok: false,
          message: e?.driverError ? 'CRM chưa xử lý được bản ghi này' : e?.message,
        });
      }
    }
    return { results };
  }

  @DefTransaction()
  async one(d: PrivacyExecuteDto, r: PrivacyRecordDto) {
    if (r.category === 'EMPLOYEE') return { ok: false, message: STAFF_KEEP };
    const type = TYPES[r.category];
    if (!type || !isUuid(r.recordId)) return { ok: false, message: 'Không có bản ghi này' };
    const raw: any = await this.subjects.raw(type, r.recordId);
    if (!raw) return { ok: false, message: 'Không có bản ghi này' };
    const name = raw.name ?? raw.fullName;
    if (d.action === 'RESTRICT') {
      await this.consents.revokeAll(CORE_USER, type, raw.id, 'core_request', d.requestId);
      await this.log(raw.id, type, `Dừng dùng dữ liệu để quảng cáo theo yêu cầu ${d.requestId}`);
      return { ok: true, message: 'Đã rút mọi đồng ý quảng cáo' };
    }
    if (name === ANONYMIZED) return { ok: true, message: 'Đã ẩn danh từ trước' };
    if (type === 'customer') {
      if (raw.customerType !== 'individual')
        return { ok: false, message: 'Khách doanh nghiệp không phải dữ liệu cá nhân' };
      if (await this.busy(raw.id)) return { ok: false, message: OPEN_KEEP };
    }
    await this.consents.revokeAll(CORE_USER, type, raw.id, 'core_request', d.requestId);
    await this.subjects.erase(CORE_USER, {
      type,
      id: raw.id,
      name,
      phone: null,
      email: null,
      customerId: null,
      customerType: raw.customerType,
    });
    await this.log(raw.id, type, `Ẩn danh dữ liệu cá nhân theo yêu cầu ${d.requestId}`);
    return { ok: true, message: 'Đã ẩn danh' };
  }

  private log(id: string, type: string, description: string) {
    return this.actionLog.create({
      entityId: id,
      entityType: `${type[0].toUpperCase()}${type.slice(1)}Entity`,
      actionType: 'UPDATE',
      createdBy: SYSTEM_USER_ID,
      actorCode: 'CORE',
      actorName: 'Core Platform',
      description,
      dataBefore: '{}',
      dataAfter: '{}',
    } as any);
  }
}
