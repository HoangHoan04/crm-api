import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ChildModule } from '~/common/core/decorator';
import { configEnv } from '~/config/env';
import { EmployeeRepo, RoleRepo, UserRepo, UserRoleRepo, UserTokenRepo } from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { ActionLogModule } from '../action-log';
import { EmailModule } from '../email';
import { RecaptchaModule } from '../recaptcha';
import { JwtStrategy } from './jwt.strategy';
import { AuthAdminService } from './service/auth-admin.service';

const { JWT_EXPIRY, JWT_SECRET } = configEnv();

@ChildModule({
  providers: [AuthAdminService, JwtStrategy, JwtService],
  controllers: [],
  exports: [AuthAdminService],
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.register({
      secret: JWT_SECRET,
      signOptions: { expiresIn: JWT_EXPIRY },
    }),
    TypeOrmExModule.forCustomRepository([
      UserRepo,
      UserTokenRepo,
      EmployeeRepo,
      RoleRepo,
      UserRoleRepo,
    ]),
    EmailModule,
    ActionLogModule,
    RecaptchaModule,
  ],
})
export class AuthModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {}
}
