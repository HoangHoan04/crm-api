import { Injectable, NotFoundException } from '@nestjs/common';
import { WmsLinkService } from '../../wms/services/wms-link.service';
import { normalizeEmail, normalizePhone } from '~/common/helpers/phone.helper';
import { UserDto } from '~/dto';
import { ContactRepo, CustomerRepo, LeadRepo } from '~/repositories';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { addressKind } from '../privacy.rules';

export interface SubjectInfo {
  type: string;
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  /** Khách hàng liên quan, để kiểm tra khiếu nại đang mở (QT-49). */
  customerId: string | null;
  customerType?: string;
}

export const ANONYMIZED = 'Đã xóa theo yêu cầu';

/** Tra cứu và ẩn danh chủ thể dữ liệu (khách hàng, người liên hệ, tiềm năng). */
@Injectable()
export class SubjectService {
  constructor(
    private readonly customers: CustomerRepo,
    private readonly contacts: ContactRepo,
    private readonly leads: LeadRepo,
    private readonly i18n: I18nCustomService,
    private readonly wms: WmsLinkService,
  ) {}

  async find(type: string, id: string): Promise<SubjectInfo | null> {
    if (type === 'customer') {
      const c = await this.customers.findOne({ where: { id, isDeleted: false } });
      return c
        ? {
            type,
            id,
            name: c.name,
            phone: normalizePhone(c.phone),
            email: normalizeEmail(c.email),
            customerId: c.id,
            customerType: c.customerType,
          }
        : null;
    }
    if (type === 'contact') {
      const c = await this.contacts.findOne({ where: { id, isDeleted: false } });
      return c
        ? {
            type,
            id,
            name: c.fullName,
            phone: normalizePhone(c.phone),
            email: normalizeEmail(c.email),
            customerId: c.customerId ?? null,
          }
        : null;
    }
    if (type === 'lead') {
      const l = await this.leads.findOne({ where: { id, isDeleted: false } });
      return l
        ? {
            type,
            id,
            name: l.companyName ? `${l.fullName} (${l.companyName})` : l.fullName,
            phone: normalizePhone(l.phone),
            email: normalizeEmail(l.email),
            customerId: l.convertedCustomerId ?? null,
          }
        : null;
    }
    return null;
  }

  async get(type: string, id: string): Promise<SubjectInfo> {
    const s = await this.find(type, id);
    if (!s) throw new NotFoundException(this.i18n.commonTranslate('subject_not_found'));
    return s;
  }

  addressOf(s: SubjectInfo, channel: string): string | null {
    return addressKind(channel) === 'email' ? s.email : s.phone;
  }

  /** Dữ liệu gốc của chủ thể, dùng cho yêu cầu xem/nhận bản sao. */
  async raw(type: string, id: string) {
    if (type === 'customer')
      return this.customers.findOne({
        where: { id },
        relations: { customerGroup: true, territory: true },
      });
    if (type === 'contact') return this.contacts.findOne({ where: { id } });
    return this.leads.findOne({ where: { id } });
  }

  /** Ẩn danh và xóa nội dung tin đã gửi cho người đó. */
  async erase(user: UserDto, s: SubjectInfo): Promise<string[]> {
    const done = await this.anonymize(user, s);
    await this.leads.manager.query(
      `UPDATE message_logs SET address = NULL, body = '[đã xóa]' WHERE "subjectType" = $1 AND "subjectId" = $2`,
      [s.type, s.id],
    );
    return done;
  }

  /**
   * Ẩn danh dữ liệu cá nhân. Không xóa dòng vì còn chứng từ bán hàng liên quan;
   * chỉ thay tên, bỏ số điện thoại, email, địa chỉ. Khách doanh nghiệp không phải dữ liệu cá nhân:
   * chỉ ẩn danh người liên hệ của họ.
   */
  async anonymize(user: UserDto, s: SubjectInfo): Promise<string[]> {
    const done: string[] = [];
    const wipe = { phone: null, phoneNormalized: null, email: null, updatedBy: user.id } as any;
    if (s.type === 'lead') {
      await this.leads.update(s.id, {
        ...wipe,
        customData: null,
        fullName: ANONYMIZED,
        companyName: null,
        taxCode: null,
        need: null,
      });
      done.push('lead');
    } else if (s.type === 'contact') {
      await this.contacts.update(s.id, { ...wipe, fullName: ANONYMIZED, jobTitle: null });
      done.push('contact');
    } else {
      if (s.customerType === 'individual') {
        await this.customers.update(s.id, {
          ...wipe,
          customData: null,
          name: ANONYMIZED,
          address: null,
          taxCode: null,
        });
        // Kho vận giữ bản sao tên, điện thoại, địa chỉ: phải xóa theo.
        await this.wms.customerSaved([s.id]);
        done.push('customer');
      }
      const cs = await this.contacts.find({ where: { customerId: s.id, isDeleted: false } });
      for (const c of cs)
        await this.contacts.update(c.id, { ...wipe, fullName: ANONYMIZED, jobTitle: null });
      if (cs.length) done.push(`${cs.length} contacts`);
      const ls = await this.leads.find({ where: { convertedCustomerId: s.id, isDeleted: false } });
      for (const l of ls)
        await this.leads.update(l.id, {
          ...wipe,
          customData: null,
          fullName: ANONYMIZED,
          companyName: null,
          need: null,
        });
      if (ls.length) done.push(`${ls.length} leads`);
    }
    // Bản sao tên, số điện thoại ở tổng đài và tiếp thị tự động.
    const q = this.leads.manager;
    await q.query(
      `UPDATE calls SET "subjectName" = $3, phone = '***', "phoneNormalized" = NULL, "recordingUrl" = NULL, "hasRecording" = false
        WHERE "subjectType" = $1 AND "subjectId" = $2`,
      [s.type, s.id, ANONYMIZED],
    );
    await q.query(
      `UPDATE call_scores x SET transcript = NULL, summary = NULL, criteria = NULL, advice = NULL FROM calls c
        WHERE c.id = x."callId" AND c."subjectType" = $1 AND c."subjectId" = $2`,
      [s.type, s.id],
    );
    await q.query(
      `UPDATE call_list_items SET "displayName" = $3, phone = '***', status = 'blocked', "blockReason" = 'revoked'
        WHERE "subjectType" = $1 AND "subjectId" = $2`,
      [s.type, s.id, ANONYMIZED],
    );
    await q.query(
      `UPDATE automation_enrollments SET "displayName" = $3 WHERE "subjectType" = $1 AND "subjectId" = $2`,
      [s.type, s.id, ANONYMIZED],
    );
    if (s.type === 'customer') {
      // Tài khoản cổng của khách: khóa và đăng xuất mọi thiết bị.
      await q.query(`UPDATE users SET "isActive" = false WHERE "customerId" = $1`, [s.id]);
      await q.query(
        `UPDATE user_tokens SET "isDeleted" = true, "deletedAt" = now()
          WHERE "isDeleted" = false AND "userId" IN (SELECT id FROM users WHERE "customerId" = $1)`,
        [s.id],
      );
      await q.query(`UPDATE nps_invites SET comment = NULL WHERE "customerId" = $1`, [s.id]);
      await q.query(
        `UPDATE quotation_links SET "decidedName" = $2, "decidedFrom" = NULL
          WHERE "decidedAt" IS NOT NULL AND "quotationId" IN (SELECT id FROM quotations WHERE "customerId" = $1)`,
        [s.id, ANONYMIZED],
      );
      await q.query(
        `UPDATE quotation_comments SET "authorName" = $2, text = '[đã xóa]'
          WHERE side = 'customer' AND "quotationId" IN (SELECT id FROM quotations WHERE "customerId" = $1)`,
        [s.id, ANONYMIZED],
      );
    }
    // Hội thoại Facebook, Zalo, chat website: xóa tên, mã người dùng và toàn bộ nội dung.
    if (s.type !== 'contact') {
      const convs: { id: string }[] = await q.query(
        s.type === 'lead'
          ? `SELECT id FROM inbox_conversations WHERE "leadId" = $1`
          : `SELECT id FROM inbox_conversations WHERE "customerId" = $1 OR "leadId" IN (SELECT id FROM leads WHERE "convertedCustomerId" = $1)`,
        [s.id],
      );
      if (convs.length) {
        const ids = convs.map(c => c.id);
        await q.query(
          `UPDATE inbox_conversations SET "displayName" = $2, phone = NULL, "avatarUrl" = NULL, "lastMessageText" = NULL,
              "externalUserId" = 'erased:' || id, status = 'closed', "unreadCount" = 0 WHERE id = ANY($1::uuid[])`,
          [ids, ANONYMIZED],
        );
        await q.query(
          `UPDATE inbox_messages SET text = '[đã xóa]', attachments = '[]' WHERE "conversationId" = ANY($1::uuid[])`,
          [ids],
        );
        done.push(`${convs.length} conversations`);
      }
    }
    return done;
  }
}
