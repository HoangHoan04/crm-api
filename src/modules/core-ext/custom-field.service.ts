import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { inScope } from '~/common/helpers/scope.helper';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import { CustomerRepo } from '~/repositories';
import { CoreClientService } from '../core-link/core-client.service';
import { CustomField, mergeCustomData } from './custom-field.rules';

const CACHE_MS = 5 * 60_000;
export const CUSTOM_ENTITIES = {
  customer: { name: 'Khách hàng', table: 'customers' },
  lead: { name: 'Khách tiềm năng', table: 'leads' },
  opportunity: { name: 'Cơ hội', table: 'opportunities' },
} as const;
export type CustomEntity = keyof typeof CUSTOM_ENTITIES;

@Injectable()
export class CustomFieldService {
  private readonly logger = new Logger(CustomFieldService.name);
  private cache = new Map<string, { at: number; fields: CustomField[] }>();
  constructor(
    private readonly customers: CustomerRepo,
    private readonly core: CoreClientService,
  ) {}

  /** Core không trả lời thì dùng bản đã đọc trước đó. */
  async fields(entity: CustomEntity): Promise<CustomField[]> {
    if (!this.core.enabled) return [];
    const hit = this.cache.get(entity);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.fields;
    try {
      const r = await this.core.call('GET', `/module/custom-fields?entity=${entity}`);
      const fields = ((r?.fields ?? []) as CustomField[]).sort(
        (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0),
      );
      this.cache.set(entity, { at: Date.now(), fields });
      return fields;
    } catch (e: any) {
      this.logger.warn(`Đọc trường tùy chỉnh từ Core: ${e?.message}`);
      return hit?.fields ?? [];
    }
  }

  private async row(user: UserDto, entity: CustomEntity, id: string) {
    const [r] = await this.customers.query(
      `SELECT "customData", "ownerEmployeeId" FROM ${CUSTOM_ENTITIES[entity].table} WHERE id = $1 AND "isDeleted" = false`,
      [id],
    );
    if (!r || !(await inScope(this.customers.manager, user, r.ownerEmployeeId)))
      throw new NotFoundException('Không tìm thấy dữ liệu');
    return r;
  }

  async get(user: UserDto, entity: CustomEntity, id: string) {
    const [r, fields] = await Promise.all([this.row(user, entity, id), this.fields(entity)]);
    const data = r.customData ?? {};
    // Trường đã ngừng chỉ hiện khi còn giá trị.
    return {
      data: { fields: fields.filter(f => f.isActive !== false || f.code in data), values: data },
    };
  }

  async save(user: UserDto, entity: CustomEntity, id: string, input: Record<string, unknown>) {
    const r = await this.row(user, entity, id);
    const { data, errors } = mergeCustomData(
      await this.fields(entity),
      r.customData,
      input && typeof input === 'object' ? input : {},
    );
    if (errors.length) throw new BusinessException(errors.join('. '));
    await this.customers.query(
      `UPDATE ${CUSTOM_ENTITIES[entity].table} SET "customData" = $2, "updatedBy" = $3, "updatedDate" = now() WHERE id = $1`,
      [id, JSON.stringify(data), user.id],
    );
    return { message: 'Đã lưu' };
  }
}
