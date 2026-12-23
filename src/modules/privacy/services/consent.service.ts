import { Injectable } from '@nestjs/common';
import { In } from 'typeorm';
import { DefTransaction } from '~/common/core/decorator';
import { PaginationDto, UserDto } from '~/dto';
import { CampaignMemberRepo, ConsentEventRepo, ConsentRepo } from '~/repositories';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { ConsentFilterDto, GrantConsentDto, RevokeConsentDto } from '../dto';
import { SubjectService } from './subject.service';

@Injectable()
export class ConsentService {
  constructor(
    private readonly repo: ConsentRepo,
    private readonly events: ConsentEventRepo,
    private readonly members: CampaignMemberRepo,
    private readonly subjects: SubjectService,
    private readonly i18n: I18nCustomService,
  ) {}

  /** Ghi nhận đồng ý. Phải có nguồn và nội dung; không có ô đánh dấu sẵn (Luật 91/2025, Điều 9). */
  @DefTransaction()
  async grant(user: UserDto, dto: GrantConsentDto) {
    await this.subjects.get(dto.subjectType, dto.subjectId);
    const at = dto.occurredAt ? new Date(dto.occurredAt) : new Date();
    const key = {
      subjectType: dto.subjectType,
      subjectId: dto.subjectId,
      channel: dto.channel,
      purpose: dto.purpose,
      isDeleted: false,
    };
    let c = await this.repo.findOne({ where: key });
    const data = {
      status: 'granted',
      grantedAt: at,
      revokedAt: null as any,
      source: dto.source,
      consentText: dto.consentText,
      evidence: dto.evidence ?? (null as any),
    };
    if (c) await this.repo.update(c.id, { ...data, updatedBy: user.id });
    else c = await this.repo.save(this.repo.create({ ...key, ...data, createdBy: user.id }));
    await this.events.insert({
      consentId: c.id,
      action: 'grant',
      occurredAt: at,
      source: dto.source,
      consentText: dto.consentText,
      evidence: dto.evidence,
      actorName: user.name,
      createdBy: user.id,
    } as any);
    return { message: this.i18n.commonTranslate('consent_granted'), data: { id: c.id } };
  }

  /** Rút đồng ý: dừng ngay và gỡ khỏi các chiến dịch đang chờ gửi (QT-10). */
  @DefTransaction()
  async revoke(user: UserDto, dto: RevokeConsentDto) {
    await this.subjects.get(dto.subjectType, dto.subjectId);
    const n = await this.revokeAll(
      user,
      dto.subjectType,
      dto.subjectId,
      dto.source,
      dto.evidence,
      dto.channel,
      dto.purpose ?? 'marketing',
    );
    return { message: this.i18n.commonTranslate('consent_revoked'), data: { revoked: n } };
  }

  /** Dùng chung cho rút đồng ý và yêu cầu dữ liệu. Ghi dòng "đã rút" cả khi trước đó chưa có đồng ý, để lần sau không thêm vào danh sách. */
  async revokeAll(
    user: UserDto,
    subjectType: string,
    subjectId: string,
    source: string,
    evidence?: string,
    channel?: string,
    purpose = 'marketing',
  ) {
    const channels = channel ? [channel] : ['sms', 'call', 'email', 'zalo'];
    const now = new Date();
    for (const ch of channels) {
      const key = { subjectType, subjectId, channel: ch, purpose, isDeleted: false };
      let c = await this.repo.findOne({ where: key });
      if (c?.status === 'revoked') continue;
      if (c)
        await this.repo.update(c.id, { status: 'revoked', revokedAt: now, updatedBy: user.id });
      else
        c = await this.repo.save(
          this.repo.create({
            ...key,
            status: 'revoked',
            revokedAt: now,
            source,
            createdBy: user.id,
          }),
        );
      await this.events.insert({
        consentId: c.id,
        action: 'revoke',
        occurredAt: now,
        source,
        evidence,
        actorName: user.name,
        createdBy: user.id,
      } as any);
    }
    if (purpose === 'marketing') {
      const pending = await this.members
        .createQueryBuilder('m')
        .innerJoin('campaigns', 'cp', 'cp.id = m."campaignId"')
        .where(
          'm."subjectType" = :t AND m."subjectId" = :id AND m.status = :st AND m."isDeleted" = false',
          { t: subjectType, id: subjectId, st: 'pending' },
        )
        .andWhere(channel ? 'cp.channel = :ch' : '1=1', { ch: channel })
        .select('m.id', 'id')
        .getRawMany();
      if (pending.length)
        await this.members.update(
          { id: In(pending.map(p => p.id)) },
          { status: 'opted_out', blockReason: 'revoked', updatedBy: user.id },
        );
    }
    return channels.length;
  }

  async status(subjectType: string, subjectId: string, channel: string, purpose: string) {
    const c = await this.repo.findOne({
      where: { subjectType, subjectId, channel, purpose, isDeleted: false },
    });
    return c?.status ?? null;
  }

  async forSubject(subjectType: string, subjectId: string) {
    const rows = await this.repo.find({
      where: { subjectType, subjectId, isDeleted: false },
      order: { channel: 'ASC', purpose: 'ASC' },
    });
    return { data: rows };
  }

  async history(id: string) {
    return {
      data: await this.events.find({
        where: { consentId: id, isDeleted: false },
        order: { occurredAt: 'ASC' },
      }),
    };
  }

  async pagination(body: PaginationDto<ConsentFilterDto>) {
    const { skip = 0, take = 20, where = {} as ConsentFilterDto } = body;
    const qb = this.repo.createQueryBuilder('c').where('c."isDeleted" = false');
    if (where.channel) qb.andWhere('c.channel = :ch', { ch: where.channel });
    if (where.purpose) qb.andWhere('c.purpose = :p', { p: where.purpose });
    if (where.status) qb.andWhere('c.status = :s', { s: where.status });
    if (where.subjectType) qb.andWhere('c."subjectType" = :t', { t: where.subjectType });
    const [rows, total] = await qb
      .orderBy('c.updatedDate', 'DESC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    const data = await Promise.all(
      rows.map(async r => ({
        ...r,
        subjectName: (await this.subjects.find(r.subjectType, r.subjectId))?.name ?? '—',
      })),
    );
    return { data, total };
  }

  /** Số người đã đồng ý / đã rút theo kênh. */
  async summary() {
    const rows = await this.repo.query(
      `SELECT channel, purpose, status, COUNT(*)::int AS n FROM consents WHERE "isDeleted" = false GROUP BY channel, purpose, status`,
    );
    return { data: rows };
  }
}
