import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class UserLoginDto {
  @IsOptional()
  email: string;
  @IsOptional()
  name: string;

  @IsOptional()
  googleAccountId: string;

  @IsOptional()
  phoneNumber: string;

  @IsOptional()
  avatar: string;
  @IsOptional()
  @IsString()
  username: string;
  @IsOptional()
  @IsString()
  password: string;

  @IsOptional()
  @IsString()
  ssoKey: string;

  @IsString()
  @IsOptional()
  recaptchaToken?: string;
}

export class MobileLoginDto extends UserLoginDto {
  @IsOptional()
  @IsString()
  fcmToken: string;
}

export class MobileCheckExistDTO {
  @IsNotEmpty()
  @IsString()
  username: string;

  @IsOptional()
  @IsString()
  methodSendOtp?: string;
}

export class MobileOTPDTO extends MobileCheckExistDTO {
  @IsNotEmpty()
  @IsString()
  code: string;
}

export class AdminLoginDto {
  @IsNotEmpty()
  @IsString()
  username: string;

  @IsNotEmpty()
  @IsString()
  password: string;

  @IsString()
  @IsOptional()
  recaptchaToken: string;
}

export class MobileRegisterDto extends AdminLoginDto {}
export class MobileLoginGoogleDto {
  @IsNotEmpty()
  @IsString()
  email: string;

  @IsNotEmpty()
  @IsString()
  googleAccountId: string;

  @IsOptional()
  @IsString()
  avatar: string;

  @IsOptional()
  @IsString()
  fullname: string;
}

export class MobileLoginAppleDto {
  @IsNotEmpty()
  @IsString()
  email: string;

  @IsNotEmpty()
  @IsString()
  appleUserId: string;

  @IsOptional()
  @IsString()
  fullname: string;
}

export class MobileTeammateRegister {
  @IsNotEmpty()
  @IsString()
  email: string;

  @IsNotEmpty()
  @IsString()
  phoneNumber: string;

  @IsNotEmpty()
  @IsString()
  code: string;

  @IsOptional()
  @IsString()
  gender: string;

  @IsOptional()
  @IsString()
  fullname: string;

  @IsOptional()
  @IsString()
  birthday: string;

  @IsOptional()
  @IsString()
  sendMethod: 'PHONE' | 'EMAIl';
}

export class RefereeLoginDto {
  @IsNotEmpty()
  @IsString()
  username: string;

  @IsNotEmpty()
  @IsString()
  password: string;

  @IsOptional()
  @IsString()
  fcmToken: string;
}

export class UpdateFcmTokenDto {
  @IsNotEmpty()
  @IsString()
  fcmToken: string;
}
