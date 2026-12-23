import {
  EmployeeEntity,
  RoleEntity,
  UserEntity,
  UserTokenEntity,
  VerifyOtpEntity,
} from '~/entities';
import { UserRoleEntity } from '~/entities/auth/user-roles.entity';
import { CustomRepository } from '~/typeorm';
import { PrimaryRepo } from './primary.repo';

@CustomRepository(UserEntity)
export class UserRepo extends PrimaryRepo<UserEntity> {}

@CustomRepository(EmployeeEntity)
export class EmployeeRepo extends PrimaryRepo<EmployeeEntity> {}

@CustomRepository(RoleEntity)
export class RoleRepo extends PrimaryRepo<RoleEntity> {}

@CustomRepository(UserRoleEntity)
export class UserRoleRepo extends PrimaryRepo<UserRoleEntity> {}

@CustomRepository(UserTokenEntity)
export class UserTokenRepo extends PrimaryRepo<UserTokenEntity> {}

@CustomRepository(VerifyOtpEntity)
export class VerifyOtpRepo extends PrimaryRepo<VerifyOtpEntity> {}
