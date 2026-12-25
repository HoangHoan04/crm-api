import { Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { DefTransaction } from '~/common/core/decorator';
import { SYSTEM_USER } from '~/common/helpers/system-user';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import { WebFormRepo } from '~/repositories';
import { I18nCustomService } from '../i18n-custom-module/i18n.service';
import { ConsentService } from '../privacy/services/consent.service';
import { SaveWebFormDto, SubmitWebFormDto } from './dto';
import { LeadService } from './lead.service';

/** Biểu mẫu web nhận tiềm năng: gắn nguồn, mã chiến dịch và bằng chứng đồng ý (QT-09, QT-11). */
@Injectable()
export class WebFormService {
  constructor(
    private readonly repo: WebFormRepo,
    private readonly leads: LeadService,
    private readonly consents: ConsentService,
    private readonly i18n: I18nCustomService,
  ) {}

  async list() {
    return {
      data: await this.repo.find({ where: { isDeleted: false }, order: { createdDate: 'DESC' } }),
    };
  }

  async save(user: UserDto, dto: SaveWebFormDto, id?: string) {
    const data = { ...dto, consentChannels: dto.consentChannels ?? [] };
    if (data.consentChannels.length && !dto.consentText?.trim())
      throw new BusinessException(this.i18n.commonTranslate('consent_text_required'));
    if (id) {
      await this.repo.update({ id, isDeleted: false }, { ...data, updatedBy: user.id });
      return { message: this.i18n.commonTranslate('update_success') };
    }
    const formKey = randomBytes(9).toString('base64url');
    await this.repo.insert({ ...data, formKey, createdBy: user.id } as any);
    return { message: this.i18n.commonTranslate('create_success'), data: { formKey } };
  }

  private async active(formKey: string) {
    const f = await this.repo.findOne({ where: { formKey, isActive: true, isDeleted: false } });
    if (!f) throw new NotFoundException(this.i18n.commonTranslate('web_form_not_found'));
    return f;
  }

  /** Thông tin công khai để dựng biểu mẫu. */
  async publicInfo(formKey: string) {
    const f = await this.active(formKey);
    return {
      data: { name: f.name, consentText: f.consentText, asksConsent: !!f.consentChannels.length },
    };
  }

  /** Nhận một lượt gửi. Ô bẫy có giá trị thì coi là máy gửi: trả lời như thường nhưng không lưu. */
  @DefTransaction()
  async submit(formKey: string, dto: SubmitWebFormDto) {
    const f = await this.active(formKey);
    const ok = { message: this.i18n.commonTranslate('web_form_received') };
    if (dto.website) return ok;
    if (!dto.phone && !dto.email)
      throw new BusinessException(this.i18n.commonTranslate('phone_or_email_required'));
    const { website: _w, consent, ...rest } = dto;
    const r = await this.leads.create(
      { ...rest, leadSourceId: f.leadSourceId, campaignId: f.campaignId, autoAssign: true },
      SYSTEM_USER,
    );
    // Chỉ ghi đồng ý khi khách tự tích ô; im lặng không phải đồng ý.
    if (consent && f.consentText)
      for (const channel of f.consentChannels)
        await this.consents.grant(SYSTEM_USER, {
          subjectType: 'lead',
          subjectId: r.data.id,
          channel,
          purpose: 'marketing',
          source: 'web_form',
          consentText: f.consentText,
          evidence: `Biểu mẫu "${f.name}", tiềm năng ${r.data.code}`,
        } as any);
    await this.repo.increment({ id: f.id }, 'submissionCount', 1);
    return ok;
  }
}
