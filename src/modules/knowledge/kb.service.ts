import { Injectable, NotFoundException } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { Not } from 'typeorm';
import { plainLike, plainSql } from '~/common/helpers/plain-text';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import { KbArticleRepo } from '~/repositories';
import { I18nCustomService } from '../i18n-custom-module/i18n.service';
import { asPlainMessage, slugify } from './kb.rules';

export class SaveArticleDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) title: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[a-z0-9]+(-[a-z0-9]+)*$/, { message: 'Địa chỉ chỉ gồm chữ thường, số và gạch nối' })
  @MaxLength(150)
  slug?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) category?: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(50_000) content: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) keywords?: string;
  @ApiProperty({ enum: ['internal', 'public'] }) @IsIn(['internal', 'public']) visibility: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
export class ArticleFilterDto {
  @ApiPropertyOptional() keyword?: string;
  @ApiPropertyOptional() visibility?: string;
  @ApiPropertyOptional() category?: string;
}

export const helpUrl = (slug = '') =>
  `${(process.env.PUBLIC_BASE_URL || '').replace(/\/+$/, '')}/api/public/help${slug ? `/${slug}` : ''}`;

/** K-07: kho kiến thức cho nhân viên và trang khách tự tra cứu. */
@Injectable()
export class KnowledgeService {
  constructor(
    private readonly repo: KbArticleRepo,
    private readonly i18n: I18nCustomService,
  ) {}

  private query(keyword?: string) {
    const qb = this.repo.createQueryBuilder('a').where('a."isDeleted" = false');
    // Mỗi từ đều phải có trong bài, không cần đúng thứ tự.
    (keyword ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 8)
      .forEach((w, i) =>
        qb.andWhere(
          `(${plainSql(`a.title || ' ' || a.category || ' ' || COALESCE(a.keywords,'') || ' ' || a.content`)}) LIKE :w${i}`,
          { [`w${i}`]: plainLike(w) },
        ),
      );
    if (keyword?.trim())
      qb.addSelect(`CASE WHEN ${plainSql('a.title')} LIKE :full THEN 0 ELSE 1 END`, 'hit')
        .setParameter('full', plainLike(keyword))
        .orderBy('hit', 'ASC');
    return qb;
  }

  async list(body: PaginationDto<ArticleFilterDto>) {
    const { skip = 0, take = 20, where = {} as ArticleFilterDto } = body;
    const qb = this.query(where.keyword);
    if (where.visibility) qb.andWhere('a.visibility = :v', { v: where.visibility });
    if (where.category) qb.andWhere('a.category = :c', { c: where.category });
    const total = await qb.getCount();
    const data = await qb.addOrderBy('a.createdDate', 'DESC').offset(skip).limit(take).getMany();
    return { data: data.map(a => ({ ...a, url: helpUrl(a.slug) })), total };
  }

  async categories() {
    const r: { category: string }[] = await this.repo.query(
      `SELECT DISTINCT category FROM kb_articles WHERE "isDeleted" = false AND category <> '' ORDER BY 1`,
    );
    return { data: r.map(x => x.category) };
  }

  /** Nhân viên tìm câu mẫu khi đang trả lời khách. */
  async search(keyword?: string) {
    const rows = await this.query(keyword)
      .andWhere('a."isActive" = true')
      .addOrderBy('a.useCount', 'DESC')
      .limit(20)
      .getMany();
    return {
      data: rows.map(a => ({
        id: a.id,
        title: a.title,
        category: a.category,
        visibility: a.visibility,
        text: asPlainMessage(a.content),
        url: a.visibility === 'public' ? helpUrl(a.slug) : null,
      })),
    };
  }

  async used(id: string) {
    await this.repo.increment({ id }, 'useCount', 1);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async save(user: UserDto, dto: SaveArticleDto, id?: string) {
    if (id && !(await this.repo.exists({ where: { id, isDeleted: false } })))
      throw new NotFoundException(this.i18n.commonTranslate('kb_not_found'));
    const taken = (slug: string) =>
      this.repo.exists({ where: { slug, isDeleted: false, ...(id && { id: Not(id) }) } });
    let slug = dto.slug || slugify(dto.title) || 'bai-viet';
    if (dto.slug && (await taken(slug)))
      throw new BusinessException(this.i18n.commonTranslate('kb_slug_taken'));
    const base = slug;
    for (let i = 2; await taken(slug); i++) slug = `${base}-${i}`;
    const data = {
      title: dto.title.trim(),
      slug,
      category: dto.category?.trim() ?? '',
      content: dto.content,
      keywords: dto.keywords || null,
      visibility: dto.visibility,
      isActive: dto.isActive ?? true,
    };
    if (id) await this.repo.update(id, { ...data, updatedBy: user.id });
    else await this.repo.insert({ ...data, createdBy: user.id } as any);
    return { message: this.i18n.commonTranslate(id ? 'update_success' : 'create_success') };
  }

  async remove(user: UserDto, id: string) {
    await this.repo.update(
      { id, isDeleted: false },
      { isDeleted: true, deletedAt: new Date(), deletedBy: user.id },
    );
    return { message: this.i18n.commonTranslate('delete_success') };
  }

  // ---------- Trang khách ----------

  publicList(keyword?: string) {
    return this.query(keyword)
      .andWhere(`a.visibility = 'public' AND a."isActive" = true`)
      .addOrderBy('a.category', 'ASC')
      .addOrderBy('a.viewCount', 'DESC')
      .limit(200)
      .getMany();
  }

  private findPublic(slug: string) {
    return this.repo.findOne({
      where: { slug, visibility: 'public', isActive: true, isDeleted: false },
    });
  }

  async publicArticle(slug: string) {
    const a = await this.findPublic(slug);
    if (a) await this.repo.increment({ id: a.id }, 'viewCount', 1);
    return a;
  }

  async vote(slug: string, helpful: boolean) {
    const a = await this.findPublic(slug);
    if (a) await this.repo.increment({ id: a.id }, helpful ? 'helpfulYes' : 'helpfulNo', 1);
    return { ok: true };
  }
}
