import { IsNotEmpty, IsString, Matches, MinLength } from 'class-validator';

export class UpdatePasswordDto {
  @IsNotEmpty()
  @IsString()
  currentPassword: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(8, { message: 'Mật khẩu mới tối thiểu 8 ký tự' })
  @Matches(/^(?=.*[A-Za-z])(?=.*\d).+$/, { message: 'Mật khẩu mới phải có cả chữ và số' })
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
