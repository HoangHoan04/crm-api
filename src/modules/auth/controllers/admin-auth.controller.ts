import { Body, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentUser, DefController, DefGet, DefPost } from '~/common/core/decorator';
import { JwtAuthGuard, PermissionGuard } from '~/common/guards';
import { IdDto, PaginationDto, UserDto } from '~/dto';
import { AdminLoginDto, RefreshTokenDto, UpdatePasswordDto } from '../dto';
import { AuthAdminService } from '../service/auth-admin.service';

@ApiBearerAuth()
@ApiSecurity('tokenid')
@ApiTags('Admin - Auth')
@DefController('auth')
export class AdminAuthController {
  constructor(private readonly service: AuthAdminService) {}

  @DefPost('login')
  async login(@Body() data: AdminLoginDto, @Req() req: any) {
    const userAgent = req.headers['user-agent'];
    const tokenId = req.headers['tokenid'];
    const clientType = req.headers['x-client'] === 'mobile' ? 'MOBILE' : 'WEB_ADMIN';
    return await this.service.login(data, { ip: req.ip, userAgent, tokenId, clientType });
  }

  @DefPost('refresh-token')
  async refreshToken(@Body() body: RefreshTokenDto, @Req() req: any) {
    const tokenId = req.headers['tokenid'];
    return await this.service.refreshToken(body.refreshToken, tokenId);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @DefPost('logout')
  async logout(@CurrentUser() user: UserDto, @Req() req: any) {
    const tokenId = req.headers['tokenid'];
    return await this.service.logout(user, tokenId);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @DefPost('get-info-user')
  async getInfoUser(@CurrentUser() user: UserDto, @Req() req: any) {
    return await this.service.getInfoUser(user, req.headers['tokenid']);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @DefPost('update-password')
  async updatePassword(
    @Body() info: UpdatePasswordDto,
    @CurrentUser() user: UserDto,
    @Req() req: any,
  ) {
    return await this.service.updatePassword(info, user, req.headers['tokenid']);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @DefPost('pagination-user-token')
  async paginationUserToken(@CurrentUser() user: UserDto, @Body() body: PaginationDto<any>) {
    return await this.service.paginationUserToken(user, body);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @DefPost('remove-user-token')
  async removeUserToken(@CurrentUser() user: UserDto, @Body() body: IdDto) {
    return await this.service.removeToken(user, body);
  }

  @DefGet('get-token-id')
  async getTokenId() {
    return this.service.getTokenId();
  }
}
