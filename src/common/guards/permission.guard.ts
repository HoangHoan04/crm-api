import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import {
  canAccessApiPath,
  canPortalUserAccess,
  isDistributorPortalPath,
  mergeRolePermissions,
} from '~/common/helpers/permission.helper';
import { inScope } from '~/common/helpers/scope.helper';
import { writeScopeTarget } from '~/common/helpers/write-scope.helper';
import { RoleEntity } from '~/entities/auth/role.entity';
import { UserRoleEntity } from '~/entities/auth/user-roles.entity';

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(@Inject(DATA_SOURCE) private readonly dataSource: DataSource) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) return false;
    if (user.isAdmin) return true;

    const requestPath = request.originalUrl || request.url;
    if (user.customerId) {
      if (
        canPortalUserAccess(requestPath) &&
        (!isDistributorPortalPath(requestPath) || (await this.isDistributor(user.customerId)))
      )
        return true;
      throw new ForbiddenException('Bạn không có quyền truy cập chức năng này');
    }
    const profile = await this.loadUserPermissionProfile(user.id);

    if (canAccessApiPath(requestPath, profile, false)) {
      const target = writeScopeTarget(request.method, requestPath);
      if (target) {
        const [row] = await this.dataSource.query(target.sql, [target.id]);
        if (row && !(await inScope(this.dataSource.manager, user, row.owner)))
          throw new NotFoundException('Không tìm thấy hồ sơ trong phạm vi của bạn');
      }
      return true;
    }

    throw new ForbiddenException('Bạn không có quyền truy cập chức năng này');
  }

  /** Khách thường không được vào phần dành cho nhà phân phối. */
  private async isDistributor(customerId: string) {
    const [r] = await this.dataSource.query(
      `SELECT 1 FROM distributor_profiles WHERE "customerId" = $1 AND "isDeleted" = false`,
      [customerId],
    );
    return !!r;
  }

  private async loadUserPermissionProfile(userId: string) {
    const userRoleRepo = this.dataSource.getRepository(UserRoleEntity);
    const roleRepo = this.dataSource.getRepository(RoleEntity);

    const userRoles = await userRoleRepo.find({
      where: { userId, isActive: true, isDeleted: false },
      select: { roleId: true },
    });

    if (!userRoles.length) {
      return mergeRolePermissions([]);
    }

    const roles = await roleRepo.find({
      where: { id: In(userRoles.map(item => item.roleId)), isDeleted: false },
      select: {
        id: true,
        code: true,
        name: true,
        permissionKeys: true,
        apiAllowPaths: true,
        apiDenyPaths: true,
      },
    });

    return mergeRolePermissions(roles);
  }
}
