import { Injectable } from '@nestjs/common';
import { I18nContext, I18nService as NestI18nService } from 'nestjs-i18n';

@Injectable()
export class I18nCustomService {
  constructor(private readonly i18n: NestI18nService) {}

  getCurrentLang(): string {
    return I18nContext.current()?.lang || 'vi';
  }

  getKeyName(val = 'name'): string {
    const lang = this.getCurrentLang();
    return val + lang?.charAt(0).toUpperCase() + lang?.slice(1)?.toLowerCase();
  }

  translate(key: string, args?: Record<string, any>): string {
    return this.i18n.translate(key, {
      args,
      lang: I18nContext.current()?.lang,
    });
  }

  commonTranslate(key: string, args?: Record<string, any>): string {
    return this.i18n.translate(`common.${key}`, {
      args,
      lang: I18nContext.current()?.lang,
    });
  }

  // Module Action Log
  actionLogTranslate(key: string, args?: Record<string, any>): string {
    return this.i18n.translate(`action-log.${key}`, {
      args,
      lang: I18nContext.current()?.lang,
    });
  }

  // Module App Setting
  appSettingTranslate(key: string, args?: Record<string, any>): string {
    return this.i18n.translate(`app-setting.${key}`, {
      args,
      lang: I18nContext.current()?.lang,
    });
  }

  // Module Auth
  authTranslate(key: string, args?: Record<string, any>): string {
    return this.i18n.translate(`auth.${key}`, {
      args,
      lang: I18nContext.current()?.lang,
    });
  }

  // Module Customer
  customerTranslate(key: string, args?: Record<string, any>): string {
    return this.i18n.translate(`customer.${key}`, {
      args,
      lang: I18nContext.current()?.lang,
    });
  }

  // Module Employee
  employeeTranslate(key: string, args?: Record<string, any>): string {
    return this.i18n.translate(`employee.${key}`, {
      args,
      lang: I18nContext.current()?.lang,
    });
  }

  // Module Enum
  enumTranslate(key: string, args?: Record<string, any>): string {
    return this.i18n.translate(`enum.${key}`, {
      args,
      lang: I18nContext.current()?.lang,
    });
  }

  // Helper to translate BaseEnum object directly (e.g. translateEnum(BaseEnum.GENDER.MALE))
  translateEnum(enumItem: { labelKey?: string; name?: string }): string {
    if (enumItem?.labelKey) {
      return this.translate(enumItem.labelKey);
    }
    return enumItem?.name || '';
  }
}
