import { Injectable, NotFoundException } from '@nestjs/common';
import { DefTransaction } from '~/common/core/decorator';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import { BusinessCalendarEntity, SlaPolicyEntity } from '~/entities';
import { BusinessCalendarRepo, BusinessHolidayRepo } from '~/repositories';
import { ActionLogService } from '../../action-log/action-log.service';
import { BaseCatalogService } from '../../catalog/base-catalog.service';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import {
  type BusinessCalendar,
  hasWorkingTime,
  validateWeeklyHours,
  workdaySpan,
} from '../business-time';
import { SaveHolidaysDto } from '../dto';

@Injectable()
export class CalendarService extends BaseCatalogService<BusinessCalendarEntity> {
  protected readonly entityType = 'BusinessCalendarEntity';
  protected readonly label = 'lịch làm việc';
  protected readonly extraFields = ['timezone', 'weeklyHours'];
  private cache = new Map<string, { at: number; cal: BusinessCalendar }>();

  constructor(
    repo: BusinessCalendarRepo,
    private readonly holidayRepo: BusinessHolidayRepo,
    i18n: I18nCustomService,
    actionLog: ActionLogService,
  ) {
    super(repo, i18n, actionLog);
  }

  protected async validate(data: Partial<BusinessCalendarEntity>) {
    if (data.weeklyHours) {
      const err = validateWeeklyHours(data.weeklyHours);
      if (err) throw new BusinessException(this.i18n.commonTranslate(err));
      if (!hasWorkingTime({ timezone: 'UTC', weeklyHours: data.weeklyHours, holidays: [] }))
        throw new BusinessException(this.i18n.commonTranslate('weekly_hours_empty'));
    }
    if (data.timezone) {
      try {
        new Intl.DateTimeFormat('en-US', { timeZone: data.timezone });
      } catch {
        throw new BusinessException(this.i18n.commonTranslate('timezone_invalid'));
      }
    }
    this.cache.clear();
  }

  protected async assertDeletable(id: string) {
    const used = await this.repo.manager.count(SlaPolicyEntity, {
      where: { businessCalendarId: id, isDeleted: false },
    });
    if (used) throw new BusinessException(this.i18n.commonTranslate('catalog_in_use'));
  }

  async findOne(id: string) {
    const cal = await this.getOrFail(id);
    const holidays = await this.holidayRepo.find({
      where: { businessCalendarId: id, isDeleted: false },
      order: { holidayDate: 'ASC' },
    });
    return { message: this.i18n.commonTranslate('find_success'), data: { ...cal, holidays } };
  }

  /** Ghi đè danh sách ngày nghỉ của lịch. */
  @DefTransaction()
  async saveHolidays(user: UserDto, id: string, dto: SaveHolidaysDto) {
    await this.getOrFail(id);
    const dates = dto.holidays.map(h => h.holidayDate);
    if (new Set(dates).size !== dates.length)
      throw new BusinessException(this.i18n.commonTranslate('holiday_duplicate'));
    await this.holidayRepo.update(
      { businessCalendarId: id, isDeleted: false },
      { isDeleted: true, deletedAt: new Date(), deletedBy: user.id },
    );
    if (dto.holidays.length)
      await this.holidayRepo.insert(
        dto.holidays.map(h =>
          this.holidayRepo.create({ ...h, businessCalendarId: id, createdBy: user.id }),
        ),
      );
    this.cache.clear();
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Khung giờ làm của ngày theo lịch chung (lịch tạo sớm nhất còn dùng); chưa có lịch thì undefined. */
  async workdaySpan(at: Date) {
    const c = await this.repo.findOne({
      where: { isDeleted: false, isActive: true },
      order: { createdDate: 'ASC' },
    });
    return c ? workdaySpan(at, await this.load(c.id!)) : undefined;
  }

  /** Lịch dùng cho tính toán, có bộ nhớ đệm ngắn. */
  async load(id: string): Promise<BusinessCalendar> {
    const hit = this.cache.get(id);
    if (hit && Date.now() - hit.at < 60_000) return hit.cal;
    const c = await this.repo.findOne({ where: { id, isDeleted: false } });
    if (!c) throw new NotFoundException(this.i18n.commonTranslate('calendar_not_found'));
    const hs = await this.holidayRepo.find({ where: { businessCalendarId: id, isDeleted: false } });
    const cal: BusinessCalendar = {
      timezone: c.timezone,
      weeklyHours: c.weeklyHours,
      holidays: hs.map(h => String(h.holidayDate)),
    };
    this.cache.set(id, { at: Date.now(), cal });
    return cal;
  }
}
