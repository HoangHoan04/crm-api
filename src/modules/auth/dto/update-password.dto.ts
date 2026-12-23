import { IsNotEmpty, IsString } from 'class-validator';

export class UpdatePasswordDto {
  @IsNotEmpty()
  @IsString()
  currentPassword: string;

  @IsString()
  @IsNotEmpty()
  newPassword: string;
}

export class UpdatePasswordForForgetDto {
  @IsString()
  login: string;

  @IsNotEmpty()
  @IsString()
  newPassword: string;
}

export class LockAccountDto {
  @IsNotEmpty()
  @IsString()
  password: string;
}
