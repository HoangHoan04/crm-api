import { Injectable } from '@nestjs/common';
import { In } from 'typeorm';
import { canAccessApiPath, mergeRolePermissions } from '~/common/helpers/permission.helper';
import { UserDto } from '~/dto';
import { RoleEntity, UserRoleEntity } from '~/entities';
import { UserRepo } from '~/repositories';

/** Hỏi trước "người này có vào được đường dẫn kia không", cùng quy tắc với PermissionGuard. */
@Injectable()
export class CoreAccessService {
  constructor(private readonly users: UserRepo) {}

  async checker(user: UserDto): Promise<(path: string) => boolean> {
    if (user.isAdmin) return () => true;
    if (user.customerId) return () => false;
    const links = await this.users.manager.find(UserRoleEntity, {
      where: { userId: user.id, isActive: true, isDeleted: false },
      select: { roleId: true },
    });
    const roles = links.length
      ? await this.users.manager.find(RoleEntity, {
          where: { id: In(links.map(l => l.roleId)), isDeleted: false },
        })
      : [];
    const profile = mergeRolePermissions(roles as any);
    return path => canAccessApiPath(path, profile, false);
  }
}
