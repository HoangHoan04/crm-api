import { Injectable } from '@nestjs/common';
import { BusinessException } from '~/common/systems/exceptions';
import { DefTransaction } from '~/common/core/decorator';
import { UserDto } from '~/dto';
import { SendingRuleRepo } from '~/repositories';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { SaveSendingRuleDto } from '../dto';

const vnToday = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
const dayBefore = (ymd: string) =>
  new Date(new Date(`${ymd}T00:00:00Z`).getTime() - 86_400_000).toISOString().slice(0, 10);

/** Giới hạn gửi có ngày hiệu lực (QT-61). Đổi giới hạn = thêm bản mới, bản cũ tự hết hiệu lực hôm trước. */
@Injectable()
export class SendingRuleService {
  constructor(
    private readonly repo: SendingRuleRepo,
    private readonly i18n: I18nCustomService,
  ) {}

  async active(channel: string, day = vnToday()) {
    return this.repo
      .createQueryBuilder('r')
      .where('r."isDeleted" = false AND r.channel = :ch AND r."effectiveFrom" <= :d', {
        ch: channel,
        d: day,
      })
      .andWhere('(r."effectiveTo" IS NULL OR r."effectiveTo" >= :d)', { d: day })
      .orderBy('r.effectiveFrom', 'DESC')
      .getOne();
  }

  async list() {
    return {
      data: await this.repo.find({
        where: { isDeleted: false },
        order: { channel: 'ASC', effectiveFrom: 'DESC' },
      }),
    };
  }

  @DefTransaction()
  async save(user: UserDto, dto: SaveSendingRuleDto) {
    if (
      (dto.allowedFrom && !dto.allowedTo) ||
      (!dto.allowedFrom && dto.allowedTo) ||
      (dto.allowedFrom && dto.allowedTo && dto.allowedFrom >= dto.allowedTo)
    )
      throw new BusinessException(this.i18n.commonTranslate('sending_rule_bad_window'));
    const same = await this.repo.findOne({
      where: { channel: dto.channel, effectiveFrom: dto.effectiveFrom, isDeleted: false },
    });
    if (same) {
      await this.repo.update(same.id, { ...dto, updatedBy: user.id });
      return { message: this.i18n.commonTranslate('update_success') };
    }
    const prev = await this.repo
      .createQueryBuilder('r')
      .where('r."isDeleted" = false AND r.channel = :ch AND r."effectiveFrom" < :d', {
        ch: dto.channel,
        d: dto.effectiveFrom,
      })
      .andWhere('(r."effectiveTo" IS NULL OR r."effectiveTo" >= :d)', { d: dto.effectiveFrom })
      .getMany();
    for (const p of prev)
      await this.repo.update(p.id, {
        effectiveTo: dayBefore(dto.effectiveFrom),
        updatedBy: user.id,
      });
    await this.repo.insert({ ...dto, createdBy: user.id } as any);
    return { message: this.i18n.commonTranslate('create_success') };
  }
}
