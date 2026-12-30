import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { FindOptionsWhere, ILike, In, IsNull, Not } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { ERROR_NOT_FOUND_DATA, UPDATE_SUCCESS } from '~/common/constants';
import { BaseEnum } from '~/common/enums';
import { transformKeys } from '~/common/helpers';
import { mergeRolePermissions } from '~/common/helpers/permission.helper';
import { BusinessException } from '~/common/systems/exceptions';
import { configEnv } from '~/config/env';
import { PaginationDto } from '~/dto';
import { UserEntity, UserTokenEntity } from '~/entities';
import { I18nCustomService } from '~/modules/i18n-custom-module/i18n.service';
import { RecaptchaService } from '~/modules/recaptcha/service/recaptcha.service';
import { EmployeeRepo, RoleRepo, UserRepo, UserRoleRepo, UserTokenRepo } from '~/repositories';
import { UserDto } from '../../../dto/user.dto';
import { AdminLoginDto, UpdatePasswordDto } from '../dto';
const { JWT_EXPIRY, JWT_SECRET, JWT_REFRESH_TOKEN_EXPIRY, JWT_REFRESH_TOKEN_SECRET } = configEnv();

/** Xóa mềm một phiên đăng nhập. */
const revoked = (by: string) => ({ isDeleted: true, deletedAt: new Date(), deletedBy: by });

@Injectable()
export class AuthAdminService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly repo: UserRepo,
    private readonly i18n: I18nCustomService,
    private userTokenRepo: UserTokenRepo,
    private employeeRepo: EmployeeRepo,
    private readonly recaptchaService: RecaptchaService,
    private readonly userRoleRepo: UserRoleRepo,
    private readonly roleRepo: RoleRepo,
  ) {}

  async login(
    data: AdminLoginDto,
    clientInfo: { userAgent: string; ip: string; tokenId: string; clientType?: string },
  ) {
    if (!clientInfo.tokenId) {
      throw new BusinessException(this.i18n.authTranslate('not_token_in_header'));
    }

    await this.recaptchaService.verify(data.recaptchaToken || '', clientInfo.ip);

    const user: any = await this.getUserByUsername(data.username);

    if (!user) {
      throw new NotFoundException(this.i18n.authTranslate('userNotFound'));
    }
    if (user.isDeleted || !user.isActive) {
      throw new UnauthorizedException(this.i18n.authTranslate('accountInactive'));
    }
    const isPasswordValid = await user.comparePassword(data.password);
    if (!isPasswordValid) {
      throw new BusinessException(this.i18n.authTranslate('invalidPassword'));
    }
    return this.loginInfo(transformKeys(user), clientInfo);
  }

  async refreshToken(refreshToken: string, deviceTokenId: string) {
    if (!deviceTokenId) {
      throw new BusinessException(this.i18n.authTranslate('not_token_in_header'));
    }

    let payload: { userId: string; tokenId: string; isRefreshToken?: boolean };
    try {
      payload = await this.jwtService.verifyAsync(refreshToken, {
        secret: JWT_REFRESH_TOKEN_SECRET,
      });
    } catch {
      throw new UnauthorizedException(this.i18n.authTranslate('refresh_token_invalid_or_expired'));
    }

    if (!payload.isRefreshToken) {
      throw new UnauthorizedException(this.i18n.authTranslate('refresh_token_invalid'));
    }

    const tokenRecord = await this.userTokenRepo.findOne({
      where: {
        id: payload.tokenId,
        userId: payload.userId,
        tokenId: deviceTokenId,
        refreshToken,
        isDeleted: false,
        clientType: In([BaseEnum.CLIENT_TYPE.WEB_ADMIN.code, BaseEnum.CLIENT_TYPE.MOBILE.code]),
      },
    });

    if (!tokenRecord) {
      throw new UnauthorizedException(this.i18n.authTranslate('login_expired'));
    }

    const user = await this.repo.findOne({
      where: { id: payload.userId, isDeleted: false },
      relations: { employee: true },
    });

    if (!user || !user.isActive || (user.employee as any)?.isDeleted) {
      throw new UnauthorizedException(this.i18n.authTranslate('unauthorized'));
    }

    const jwtPayload = { userId: user.id, tokenId: tokenRecord.id };
    const accessToken = await this.jwtService.signAsync(jwtPayload, {
      secret: JWT_SECRET,
      expiresIn: JWT_EXPIRY || '10h',
    });
    const nextRefreshToken = await this.jwtService.signAsync(
      { ...jwtPayload, isRefreshToken: true },
      {
        secret: JWT_REFRESH_TOKEN_SECRET,
        expiresIn: JWT_REFRESH_TOKEN_EXPIRY || '30d',
      },
    );

    tokenRecord.accessToken = accessToken;
    tokenRecord.refreshToken = nextRefreshToken;
    tokenRecord.createdBy = user.id;
    tokenRecord.isDeleted = false;
    await this.userTokenRepo.save(tokenRecord);

    return { accessToken, refreshToken: nextRefreshToken };
  }

  async logout(user: UserDto, deviceTokenId: string) {
    if (!deviceTokenId) {
      throw new BusinessException(this.i18n.authTranslate('not_token_in_header'));
    }

    await this.userTokenRepo.update(
      {
        userId: user.id,
        tokenId: deviceTokenId,
        clientType: In([BaseEnum.CLIENT_TYPE.WEB_ADMIN.code, BaseEnum.CLIENT_TYPE.MOBILE.code]),
        isDeleted: false,
      },
      revoked(user.id),
    );

    return { message: this.i18n.authTranslate('logoutSuccess') };
  }

  private async getUserByUsername(username) {
    const checkUser = await this.repo.findOne({
      where: { username },
      relations: {
        employee: {},
      },
    });
    if (checkUser) {
      if (!checkUser.isAdmin && !checkUser.employeeId && !checkUser.customerId)
        throw new BusinessException('Tài khoản không phải nhân viên');
      const employee = checkUser.employee as any;
      if (employee?.isDeleted)
        throw new BusinessException(this.i18n.authTranslate('accountInactive'));
      return checkUser;
    }

    const checkEmp = await this.employeeRepo.findOne({
      where: [
        {
          code: username,
        },
        {
          phone: username,
        },
      ],
      select: { id: true, isDeleted: true },
    });
    if (!checkEmp) throw new BusinessException(this.i18n.authTranslate('userNotFound'));
    if (checkEmp.isDeleted) throw new BusinessException(this.i18n.authTranslate('accountInactive'));

    const foundUser = await this.repo.findOne({
      where: { employeeId: checkEmp.id },
      relations: {
        employee: {},
      },
    });
    const employee = foundUser?.employee as any;
    if (employee?.isDeleted)
      throw new BusinessException(this.i18n.authTranslate('accountInactive'));
    return foundUser;
  }

  private async getUserPermissionProfile(userId: string) {
    const userRoles = await this.userRoleRepo.find({
      where: { userId, isActive: true, isDeleted: false },
      select: { roleId: true },
    });

    if (!userRoles.length) {
      return mergeRolePermissions([]);
    }

    const roles = await this.roleRepo.find({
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

  private buildUserResponse(
    user: UserEntity,
    employee: any,
    permissionProfile: ReturnType<typeof mergeRolePermissions>,
    viaCore = false,
  ) {
    return {
      id: user.id,
      username: user.username,
      isAdmin: user.isAdmin,
      employeeId: user.employeeId ?? null,
      /** Có giá trị là tài khoản cổng nhà phân phối */
      customerId: user.customerId ?? null,
      employeeCode: employee?.code ?? null,
      /** Vào qua Core thì không dùng mật khẩu CRM nên không bắt đổi. */
      mustChangePassword: !!user.mustChangePassword && !viaCore,
      viaCore,
      gender: employee?.gender,
      avatar: employee?.avatar?.[0]?.fileUrl || employee?.__avatar__?.[0]?.fileUrl || '',
      fullName: employee?.fullName || user.username,
      roles: permissionProfile.roles,
      permissions: permissionProfile.permissions,
      pathWebs: permissionProfile.pathWebs,
    };
  }

  /** Mở phiên CRM cho người đã đăng nhập ở Core. Core đã xác thực nên không hỏi lại mật khẩu. */
  async loginByCore(
    userId: string,
    coreSid: string | null,
    clientInfo: { userAgent: string; ip: string; tokenId: string; clientType?: string },
  ) {
    if (!clientInfo.tokenId)
      throw new BusinessException(this.i18n.authTranslate('not_token_in_header'));
    const user: any = await this.repo.findOne({
      where: { id: userId },
      relations: { employee: true },
    });
    if (!user || user.isDeleted || !user.isActive || user.employee?.isDeleted)
      throw new UnauthorizedException(this.i18n.authTranslate('accountInactive'));
    return this.loginInfo(transformKeys(user), { ...clientInfo, coreSid });
  }

  private async loginInfo(
    user: UserEntity,
    clientInfo: {
      userAgent: string;
      ip: string;
      tokenId: string;
      clientType?: string;
      coreSid?: string | null;
    },
  ) {
    const clientType = clientInfo.clientType || BaseEnum.CLIENT_TYPE.WEB_ADMIN.code;
    let checkToken = await this.userTokenRepo.findOne({
      where: {
        userId: user.id,
        tokenId: clientInfo.tokenId,
        clientType,
      },
    });
    if (!checkToken) {
      checkToken = new UserTokenEntity();
      checkToken.userId = user.id;
      checkToken.id = uuidv4();
      checkToken.ipAddress = clientInfo.ip;
      checkToken.userAgent = clientInfo.userAgent;
      checkToken.tokenId = clientInfo.tokenId;
      checkToken.clientType = clientType;
    }

    const payload = { userId: user.id, tokenId: checkToken.id };

    const accessToken = await this.jwtService.signAsync(payload, {
      secret: JWT_SECRET,
      expiresIn: JWT_EXPIRY || '10h',
    });
    const refreshToken = await this.jwtService.signAsync(
      { ...payload, isRefreshToken: true },
      {
        secret: JWT_REFRESH_TOKEN_SECRET,
        expiresIn: JWT_REFRESH_TOKEN_EXPIRY || '30d',
      },
    );

    checkToken.accessToken = accessToken;
    checkToken.coreSid = clientInfo.coreSid ?? null;
    checkToken.refreshToken = refreshToken;
    checkToken.createdBy = user.id;
    checkToken.isDeleted = false;
    checkToken.deletedAt = null;
    checkToken.deletedBy = null;
    await this.userTokenRepo.save(checkToken);

    const employee: any = user?.employee;
    const permissionProfile = await this.getUserPermissionProfile(user.id);

    return {
      user: this.buildUserResponse(user, employee, permissionProfile, !!clientInfo.coreSid),
      accessToken,
      refreshToken,
    };
  }

  async updatePassword(
    { currentPassword, newPassword }: UpdatePasswordDto,
    user: UserDto,
    deviceTokenId?: string,
  ) {
    if (newPassword === currentPassword) {
      throw new BusinessException(this.i18n.authTranslate('samePassword'));
    }

    const userEntity = await this.repo.findOne({ where: { id: user.id } });
    if (!userEntity) {
      throw new NotFoundException(this.i18n.authTranslate('userNotFound'));
    }

    const isCurrentPasswordMatch = await userEntity.comparePassword(currentPassword);
    if (!isCurrentPasswordMatch) {
      throw new BusinessException(this.i18n.authTranslate('invalidPassword'));
    }

    userEntity.password = newPassword;
    userEntity.mustChangePassword = false;
    await this.repo.save(userEntity);
    // Đổi mật khẩu thì các thiết bị khác phải đăng nhập lại.
    if (deviceTokenId)
      await this.userTokenRepo.update(
        { userId: user.id, tokenId: Not(deviceTokenId), isDeleted: false },
        revoked(user.id),
      );

    return { message: this.i18n.authTranslate('passwordChanged') };
  }

  async getInfoUser(user: UserDto, deviceTokenId?: string) {
    const foundUser: any = await this.repo.findOne({
      where: { id: user.id },
      relations: {
        employee: {},
      },
      select: {
        id: true,
        username: true,
        isAdmin: true,
        employeeId: true,
        customerId: true,
        mustChangePassword: true,
        employee: {
          id: true,
          code: true,
          gender: true,
          fullName: true,
        },
      },
    });
    if (!foundUser) throw new BusinessException(ERROR_NOT_FOUND_DATA);
    const employee = foundUser.employee ?? foundUser.__employee__;
    if (employee?.isDeleted)
      throw new BusinessException(this.i18n.authTranslate('accountInactive'));

    const permissionProfile = await this.getUserPermissionProfile(user.id);

    const session = deviceTokenId
      ? await this.userTokenRepo.findOne({
          where: { userId: user.id, tokenId: deviceTokenId, isDeleted: false },
          select: { id: true, coreSid: true },
        })
      : null;

    return {
      user: this.buildUserResponse(foundUser, employee, permissionProfile, !!session?.coreSid),
    };
  }

  getTokenId() {
    return { tokenId: uuidv4() };
  }

  /** Phiên đăng nhập. Người dùng thường chỉ thấy phiên của mình; không bao giờ trả token ra ngoài. */
  async paginationUserToken(user: UserDto, body: PaginationDto<any>) {
    const { skip = 0, take = 10, where = {} } = body;
    const whereCon: FindOptionsWhere<UserTokenEntity> = {
      isDeleted: false,
      tokenId: Not(IsNull()),
    };
    if (!user.isAdmin) whereCon.userId = user.id;
    else if (where.userId) whereCon.userId = where.userId;
    if (where.clientType) whereCon.clientType = where.clientType;

    const whereUser: FindOptionsWhere<UserEntity> = {};
    if (where.username) whereUser.username = ILike(`%${where.username}%`);
    if (where.employeeId) whereUser.employeeId = where.employeeId;
    if (Object.keys(whereUser).length) {
      whereCon.user = whereUser;
    }

    const res: any[] = await this.userTokenRepo.findAndCount({
      where: whereCon,
      skip,
      take,
      order: { updatedDate: 'DESC' },
      relations: {
        user: { employee: true },
      },
    });

    for (const item of res[0]) {
      const owner = item.user ?? item.__user__;
      const employee = owner?.employee ?? owner?.__employee__;
      item.employeeName = employee?.fullName || null;
      if (item.employeeName) {
        item.name = item.employeeName;
        item.typeName = 'Nhân viên';
      }

      item.clientTypeName = BaseEnum.CLIENT_TYPE[item.clientType]?.name || 'N/A';

      if (owner?.isAdmin) {
        item.name = owner.username;
      }

      item.isShowLogOut = true;
      if (item.clientType != BaseEnum.CLIENT_TYPE.MOBILE.code) {
        item.osName = this.getOsByUserAgent(item.note);
        item.browserName = this.getBrowserByUserAgent(item.note);
        item.deviceInfo = `${item.osName} - ${item.browserName}`;
      } else {
        item.deviceInfo = 'Application';
        if (item.note != 'mobile') {
          item.deviceInfo = `Application - ${item.note}`;
        }
      }

      delete item.user;
      delete item.__user__;
      delete item.accessToken;
      delete item.refreshToken;
    }

    return res;
  }

  async removeToken(user: UserDto, body: { id: string }) {
    const token = await this.userTokenRepo.findOne({ where: { id: body.id, isDeleted: false } });
    if (!token || (!user.isAdmin && token.userId !== user.id))
      throw new NotFoundException(this.i18n.authTranslate('token_not_found'));

    await this.userTokenRepo.update(token.id, revoked(user.id));
    return { message: UPDATE_SUCCESS };
  }

  private getOsByUserAgent(userAgent: string) {
    if (/Windows NT 10.0/i.test(userAgent)) return 'Windows 10';
    if (/Windows NT 11.0/i.test(userAgent)) return 'Windows 11';
    if (/Windows NT 6.3/i.test(userAgent)) return 'Windows 8.1';
    if (/Windows NT 6.2/i.test(userAgent)) return 'Windows 8';
    if (/Windows NT 6.1/i.test(userAgent)) return 'Windows 7';

    if (/Mac OS X/i.test(userAgent) && !/iPhone|iPad/i.test(userAgent)) return 'macOS';

    if (/Android/i.test(userAgent)) return 'Android';

    if (/iPhone/i.test(userAgent)) return 'iOS (iPhone)';
    if (/iPad/i.test(userAgent)) return 'iOS (iPad)';
    if (/iPod/i.test(userAgent)) return 'iOS (iPod)';

    if (/Linux/i.test(userAgent)) return 'Linux';

    return 'Unknown';
  }

  private getBrowserByUserAgent(userAgent: string) {
    if (/Edg\/\d+/i.test(userAgent)) return 'Edge';

    if (/Chrome\/\d+/i.test(userAgent) && !/Edg\/\d+/i.test(userAgent)) return 'Chrome';

    if (/Firefox\/\d+/i.test(userAgent)) return 'Firefox';

    if (/Safari\/\d+/i.test(userAgent) && /Version\/\d+/i.test(userAgent)) return 'Safari';

    if (/OPR\/\d+/i.test(userAgent)) return 'Opera';

    if (/MSIE\s\d+|Trident\/\d+/i.test(userAgent)) return 'Internet Explorer';

    return 'Unknown';
  }
}
