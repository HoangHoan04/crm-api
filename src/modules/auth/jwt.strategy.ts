import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { BusinessException } from '~/common/systems/exceptions';
import { configEnv } from '~/config/env';
import { UserRepo, UserTokenRepo } from '~/repositories';
import { I18nCustomService } from '../i18n-custom-module/i18n.service';
const { JWT_EXPIRY, JWT_SECRET } = configEnv();
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly userRepo: UserRepo,
    private readonly i18n: I18nCustomService,
    private readonly userTokenRepo: UserTokenRepo,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: JWT_SECRET,
      passReqToCallback: true,
    });
  }

  async validate(req: Request, payload: { userId?: string; isRefreshToken?: boolean }) {
    if (payload.isRefreshToken)
      throw new BusinessException(this.i18n.authTranslate('dont_use_refresh_token'));

    if (!payload.userId)
      throw new UnauthorizedException(this.i18n.authTranslate('token_not_found'));

    const user: any = await this.userRepo.findOne({
      where: { id: payload.userId },
      relations: { employee: true },
    });

    if (!user) throw new UnauthorizedException(this.i18n.authTranslate('unauthorized'));
    if (user.isDeleted || !user.isActive || user.__employee__?.isDeleted) {
      throw new UnauthorizedException(this.i18n.authTranslate('accountInactive'));
    }

    const tokenId = req.headers['tokenid'] || req.headers['device_id'];
    if (!tokenId) {
      throw new UnauthorizedException(this.i18n.authTranslate('login_expired'));
    }

    const checkToken = await this.userTokenRepo.findOne({
      where: { userId: user.id, tokenId, isDeleted: false },
      select: { id: true },
    });

    if (!checkToken) {
      throw new UnauthorizedException(this.i18n.authTranslate('login_expired'));
    }

    await this.userTokenRepo.update(checkToken.id, { updatedDate: new Date() });

    const employee = (user.employee ?? user.__employee__) as
      { code: string; fullName: string } | undefined;
    return {
      id: user.id,
      isAdmin: user.isAdmin,
      username: user.username,
      employeeId: user.employeeId,
      customerId: user.customerId ?? undefined,
      employeeCode: employee?.code ?? null,
      employeeName: employee?.fullName ?? user.username,
      // Dùng làm người thao tác trong nhật ký
      code: employee?.code ?? user.username,
      name: employee?.fullName ?? user.username,
    };
  }
}
