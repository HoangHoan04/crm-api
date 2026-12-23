import { BusinessException } from '~/common/systems/exceptions';
import { BaseEnum } from '~/common/enums';
import { UserDto } from '~/dto';
import { ActionLogService } from '../../action-log/action-log.service';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';

export const vnDate = (d = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(d);
export const SYSTEM_ID = '00000000-0000-0000-0000-000000000000';

export abstract class FinanceBase {
  constructor(
    protected readonly i18n: I18nCustomService,
    protected readonly actionLog: ActionLogService,
  ) {}
  protected err(key: string, args?: Record<string, any>): never {
    throw new BusinessException(this.i18n.commonTranslate(key, args));
  }
  protected async log(user: UserDto, entityType: string, id: string, description: string) {
    await this.actionLog.create({
      entityId: id,
      entityType,
      actionType: BaseEnum.ACTION_LOG.UPDATE.code,
      createdBy: user.id,
      actorCode: user.code,
      actorName: user.name,
      description,
      dataBefore: '{}',
      dataAfter: '{}',
    } as any);
  }
}
