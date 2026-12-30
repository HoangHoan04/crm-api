import { HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { DefTransaction } from '~/common/core/decorator';
import { inScope } from '~/common/helpers/scope.helper';
import { SYSTEM_USER } from '~/common/helpers/system-user';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import { QuotationEntity, QuotationLinkEntity } from '~/entities';
import { QuotationCommentRepo, QuotationLinkRepo } from '~/repositories';
import { CompanyProfileService } from '../../app-setting/company-profile.service';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { NotificationService } from '../../notification/services/notification.service';
import { QuotationService } from './quotation.service';

const PER_HOUR = 20;
const SHARED = ['approved', 'sent', 'accepted', 'rejected', 'expired'];

export const quoteUrl = (token: string) =>
  `${(process.env.PUBLIC_BASE_URL || '').replace(/\/+$/, '')}/api/public/quote/${token}`;

/** K-06: báo giá trực tuyến. Khách mở đường dẫn, hỏi lại, chấp nhận hoặc từ chối; người bán biết khi khách xem. */
@Injectable()
export class QuoteLinkService {
  constructor(
    private readonly links: QuotationLinkRepo,
    private readonly comments: QuotationCommentRepo,
    private readonly quotations: QuotationService,
    private readonly notices: NotificationService,
    private readonly company: CompanyProfileService,
    private readonly i18n: I18nCustomService,
  ) {}

  private err(key: string): never {
    throw new BusinessException(this.i18n.commonTranslate(key));
  }

  // ---------- Nhân viên ----------

  private async mine(user: UserDto, id: string) {
    const q = await this.quotations.getOrFail(id);
    if (!(await inScope(this.links.manager, user, q.ownerEmployeeId)))
      throw new NotFoundException(this.i18n.commonTranslate('quotation_not_found'));
    return q;
  }

  /** Lấy đường dẫn, chưa có thì tạo. Báo giá đã duyệt thì tính là đã gửi khách. */
  @DefTransaction()
  async share(user: UserDto, id: string) {
    const q = await this.mine(user, id);
    if (!SHARED.includes(q.status)) this.err('quotation_not_approved');
    let link = await this.links.findOne({ where: { quotationId: id, isDeleted: false } });
    if (!link) {
      const token = randomBytes(24).toString('base64url');
      await this.links.insert({ quotationId: id, token, createdBy: user.id } as any);
      link = { token } as QuotationLinkEntity;
    }
    if (q.status === 'approved') await this.quotations.markSent(user, id);
    return {
      message: this.i18n.commonTranslate('quote_link_ready'),
      data: { url: quoteUrl(link.token) },
    };
  }

  /** Thu hồi đường dẫn đã lộ; lần chia sẻ sau có đường dẫn mới. */
  @DefTransaction()
  async revoke(user: UserDto, id: string) {
    await this.mine(user, id);
    await this.links.update(
      { quotationId: id, isDeleted: false },
      { isDeleted: true, deletedAt: new Date(), deletedBy: user.id },
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async activity(user: UserDto, id: string) {
    await this.mine(user, id);
    const link = await this.links.findOne({ where: { quotationId: id, isDeleted: false } });
    const comments = await this.comments.find({
      where: { quotationId: id, isDeleted: false },
      order: { createdDate: 'ASC' },
    });
    if (!link) return { data: { link: null, comments } };
    const { token, ...rest } = link;
    return { data: { link: { ...rest, url: quoteUrl(token) }, comments } };
  }

  async reply(user: UserDto, id: string, text: string) {
    await this.mine(user, id);
    await this.comments.insert({
      quotationId: id,
      side: 'staff',
      authorName: user.name || user.username,
      text: text.trim(),
      createdBy: user.id,
    } as any);
    return { message: this.i18n.commonTranslate('create_success') };
  }

  // ---------- Khách ----------

  private async open(token: string) {
    const link =
      token.length <= 64
        ? await this.links.findOne({
            where: { token, isDeleted: false },
            relations: { quotation: true },
          })
        : null;
    if (!link || link.quotation!.isDeleted)
      throw new NotFoundException(this.i18n.commonTranslate('quote_link_gone'));
    return { link, q: link.quotation! };
  }

  /** Chỉ lấy đúng các cột khách được xem, không có giá vốn, giá sàn, mức duyệt. */
  async publicData(token: string) {
    const { link, q } = await this.open(token);
    const m = this.links.manager;
    const [[p], lines, comments, company] = await Promise.all([
      m.query(
        `SELECT c.name AS "customerName", c."taxCode", c.address, k."fullName" AS "contactName",
                e."fullName" AS "sellerName", e.phone AS "sellerPhone", e.email AS "sellerEmail"
           FROM quotations q JOIN customers c ON c.id = q."customerId" LEFT JOIN contacts k ON k.id = q."contactId"
           LEFT JOIN employees e ON e.id = q."ownerEmployeeId" WHERE q.id = $1`,
        [q.id],
      ),
      m.query(
        `SELECT description, "uomCode", qty::float, "listPrice"::float, "lineDiscountPercent"::float,
                "lineAmount"::float, "taxRate"::float FROM quotation_lines
          WHERE "quotationId" = $1 AND "isDeleted" = false ORDER BY "lineNo"`,
        [q.id],
      ),
      this.comments.find({
        where: { quotationId: q.id, isDeleted: false },
        order: { createdDate: 'ASC' },
      }),
      this.company.get(),
    ]);
    const expired = q.status === 'expired' || (q.status === 'sent' && this.quotations.isPastDue(q));
    return {
      company,
      code: q.code,
      revision: q.revision,
      quoteDate: q.quoteDate,
      validUntil: q.validUntil,
      status: expired ? 'expired' : q.status,
      decidedName: link.decidedName ?? null,
      party: p,
      lines,
      totals: {
        orderDiscount: Number(q.orderDiscountAmount),
        redeem: Number(q.redeemAmount),
        net: Number(q.netAmount),
        tax: Number(q.taxAmount),
        grand: Number(q.grandTotal),
      },
      terms: q.terms ?? '',
      comments: comments.map(c => ({
        side: c.side,
        name: c.authorName,
        text: c.text,
        at: c.createdDate,
      })),
    };
  }

  private notify(q: QuotationEntity, title: string, body?: string) {
    return this.notices.toEmployees([q.ownerEmployeeId], {
      kind: 'order',
      title,
      body,
      refType: 'quotation',
      refId: q.id,
    });
  }

  /** Trang gọi khi đã mở thật trên trình duyệt; máy quét đường dẫn của Zalo, Facebook không chạy tới đây. */
  @DefTransaction()
  async viewed(token: string) {
    const { link, q } = await this.open(token);
    const [rows]: [{ viewCount: number }[], number] = await this.links.query(
      `UPDATE quotation_links SET "viewCount" = "viewCount" + 1, "lastViewedAt" = now(),
              "firstViewedAt" = COALESCE("firstViewedAt", now()) WHERE id = $1 RETURNING "viewCount"`,
      [link.id],
    );
    if (rows[0]?.viewCount === 1) await this.notify(q, `Khách vừa mở báo giá ${q.code}`);
    return { ok: true };
  }

  @DefTransaction()
  async ask(token: string, name: string, text: string) {
    const { q } = await this.open(token);
    const [{ n }] = await this.comments.query(
      `SELECT COUNT(*)::int AS n FROM quotation_comments
        WHERE "quotationId" = $1 AND side = 'customer' AND "createdDate" > now() - interval '1 hour'`,
      [q.id],
    );
    if (n >= PER_HOUR) throw new HttpException(this.i18n.commonTranslate('quote_too_many'), 429);
    await this.comments.insert({
      quotationId: q.id,
      side: 'customer',
      authorName: name.trim(),
      text: text.trim(),
      createdBy: SYSTEM_USER.id,
    } as any);
    await this.notify(q, `Khách hỏi về báo giá ${q.code}`, text.trim());
    return { ok: true };
  }

  @DefTransaction()
  async decide(token: string, d: { decision: string; name: string; text?: string }, from: string) {
    const { link, q } = await this.open(token);
    if (q.status === 'superseded') this.err('quote_superseded');
    if (q.status !== 'sent') this.err('quote_already_decided');
    const name = d.name.trim();
    const who = { ...SYSTEM_USER, name: `Khách: ${name}` };
    if (d.decision === 'accepted') await this.quotations.accept(who, q.id);
    else await this.quotations.reject(who, q.id, undefined, d.text?.trim());
    await this.links.update(link.id!, {
      decision: d.decision,
      decidedAt: new Date(),
      decidedName: name,
      decidedFrom: from.slice(0, 500),
    });
    const ok = d.decision === 'accepted';
    await this.notify(
      q,
      `Khách ${ok ? 'chấp nhận' : 'từ chối'} báo giá ${q.code}`,
      ok ? `Người xác nhận: ${name}` : d.text?.trim(),
    );
    return { ok: true };
  }
}
