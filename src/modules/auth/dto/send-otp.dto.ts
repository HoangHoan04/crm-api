import { IsNotEmpty, IsString } from 'class-validator';

export class SendOtpParams {
  @IsString()
  @IsNotEmpty()
  usernameType: string;

  @IsString()
  @IsNotEmpty()
  username: string;
}

export interface SendOtpResult {
  data: SendOtpParams;
  message: string;
}
