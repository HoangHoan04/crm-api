import { Injectable } from '@nestjs/common';
import { normalizeEmail, normalizePhone } from '~/common/helpers/phone.helper';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import { DoNotContactRepo } from '~/repositories';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { AddDncDto, DncFilterDto, ImportDncDto } from '../dto';
import { addressKind } from '../privacy.rules';

/** Danh sách không quảng cáo. Số điện thoại lưu dạng chuẩn hóa để 0912… và +84912… là một (QT-84). */
@Injectable()
export class DncService {
  constructor(
    private readonly repo: DoNotContactRepo,
    private readonly i18n: I18nCustomService,
  ) {}

  normalize(channel: string, raw: string): string | null {
    const kind = channel === 'all' ? (raw.includes('@') ? 'email' : 'phone') : addressKind(channel);
    return kind === 'email' ? normalizeEmail(raw) : normalizePhone(raw);
  }

  async isListed(channel: string, address: string | null) {
    if (!address) return false;
    const n = await this.repo
      .createQueryBuilder('d')
      .where('d."isDeleted" = false AND d.address = :a AND d.channel IN (:...ch)', {
        a: address,
        ch: [channel, 'all'],
      })
      .getCount();
    return n > 0;
  }

  async add(user: UserDto, dto: AddDncDto) {
    const address = this.normalize(dto.channel, dto.address);
    if (!address) throw new BusinessException(this.i18n.commonTranslate('dnc_invalid_address'));
    const exists = await this.repo.findOne({
      where: { channel: dto.channel, address, isDeleted: false },
    });
    if (exists) throw new BusinessException(this.i18n.commonTranslate('dnc_exists'));
    const r = await this.repo.save(this.repo.create({ ...dto, address, createdBy: user.id }));
    return { message: this.i18n.commonTranslate('create_success'), data: { id: r.id } };
  }

  /** Nhập hàng loạt (VD danh sách từ cơ quan quản lý); bỏ qua dòng trùng hoặc sai. */
  async import(user: UserDto, dto: ImportDncDto) {
    const raw = dto.addresses
      .split(/[\n,;]+/)
      .map(s => s.trim())
      .filter(Boolean);
    let added = 0,
      skipped = 0;
    const seen = new Set<string>();
    for (const r of raw) {
      const a = this.normalize(dto.channel, r);
      if (!a || seen.has(a)) {
        skipped++;
        continue;
      }
      seen.add(a);
      const exists = await this.repo.findOne({
        where: { channel: dto.channel, address: a, isDeleted: false },
      });
      if (exists) {
        skipped++;
        continue;
      }
      await this.repo.insert({
        channel: dto.channel,
        address: a,
        source: dto.source,
        createdBy: user.id,
      } as any);
      added++;
    }
    return { message: this.i18n.commonTranslate('dnc_imported'), data: { added, skipped } };
  }

  async remove(user: UserDto, id: string) {
    await this.repo.update(id, { isDeleted: true, deletedAt: new Date(), deletedBy: user.id });
    return { message: this.i18n.commonTranslate('delete_success') };
  }

  async pagination(body: PaginationDto<DncFilterDto>) {
    const { skip = 0, take = 20, where = {} as DncFilterDto } = body;
    const qb = this.repo.createQueryBuilder('d').where('d."isDeleted" = false');
    if (where.channel) qb.andWhere('d.channel = :ch', { ch: where.channel });
    if (where.keyword)
      qb.andWhere('d.address ILIKE :kw', {
        kw: `%${normalizePhone(where.keyword) ?? where.keyword}%`,
      });
    const [data, total] = await qb
      .orderBy('d.createdDate', 'DESC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    return { data, total };
  }
}
