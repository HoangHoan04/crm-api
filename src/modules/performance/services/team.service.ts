import { Injectable, NotFoundException } from '@nestjs/common';
import { DefTransaction } from '~/common/core/decorator';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import { SalesTeamMemberRepo, SalesTeamRepo } from '~/repositories';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { SaveTeamDto } from '../dto';

/** Nhóm bán hàng: dùng cho phạm vi dữ liệu của trưởng nhóm, mục tiêu nhóm, chuyển nhắc nợ. */
@Injectable()
export class TeamService {
  constructor(
    private readonly teams: SalesTeamRepo,
    private readonly members: SalesTeamMemberRepo,
    private readonly i18n: I18nCustomService,
  ) {}

  async list() {
    return {
      data: await this.teams
        .find({
          where: { isDeleted: false },
          relations: { leader: true, members: { employee: true } },
          order: { code: 'ASC' },
        })
        .then(ts => ts.map(t => ({ ...t, members: (t.members ?? []).filter(m => !m.isDeleted) }))),
    };
  }

  @DefTransaction()
  async save(user: UserDto, dto: SaveTeamDto, id?: string) {
    const dup = await this.teams.findOne({ where: { code: dto.code, isDeleted: false } });
    if (dup && dup.id !== id)
      throw new BusinessException(this.i18n.commonTranslate('team_code_exists'));
    const { memberIds, ...rest } = dto;
    let teamId = id;
    if (id) {
      if (!(await this.teams.findOne({ where: { id } }))) throw new NotFoundException();
      await this.teams.update(id, { ...rest, updatedBy: user.id });
    } else teamId = (await this.teams.save(this.teams.create({ ...rest, createdBy: user.id }))).id;
    const ids = [
      ...new Set([...(dto.leaderEmployeeId ? [dto.leaderEmployeeId] : []), ...memberIds]),
    ];
    // Mỗi nhân viên chỉ thuộc một nhóm: chuyển nhóm thì rời nhóm cũ.
    await this.members
      .createQueryBuilder()
      .delete()
      .where('"teamId" = :t OR "employeeId" IN (:...ids)', {
        t: teamId,
        ids: ids.length ? ids : ['00000000-0000-0000-0000-000000000000'],
      })
      .execute();
    for (const e of ids)
      await this.members.insert({ teamId, employeeId: e, createdBy: user.id } as any);
    return {
      message: this.i18n.commonTranslate(id ? 'update_success' : 'create_success'),
      data: { id: teamId },
    };
  }

  async remove(user: UserDto, id: string) {
    await this.members.delete({ teamId: id });
    await this.teams.update(id, { isDeleted: true, deletedAt: new Date(), deletedBy: user.id });
    return { message: this.i18n.commonTranslate('delete_success') };
  }
}
