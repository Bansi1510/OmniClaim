import {
  Controller,
  Post,
  Get,
  Body,
  Req,
  Res,
  Query,
  UseGuards,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { AuthService } from './auth.service';
import {
  LoginDto,
  RotateMasterPasswordDto,
  ChangePasswordDto,
  RefreshTokenDto,
  LogoutDto,
} from './dto/auth.dto';
import { DynamicPermissionsGuard } from '../../common/guards/dynamic-permissions.guard';
import { RateLimit, RateLimitGuard } from '../../common/guards/rate-limit.guard';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';

export const REFRESH_COOKIE_NAME = 'omniclaim_rt';
const REFRESH_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function extractCookieValue(req: Request, name: string): string | undefined {
  const header = req.headers?.cookie;
  if (!header || typeof header !== 'string') return undefined;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return undefined;
}

function setRefreshTokenCookie(res: Response, token?: string | null) {
  if (!token || typeof res?.cookie !== 'function') return;
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/api/v1/auth',
    maxAge: REFRESH_COOKIE_MAX_AGE_MS,
  });
}

function clearRefreshTokenCookie(res: Response) {
  if (typeof res?.clearCookie !== 'function') return;
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/api/v1/auth',
  });
}

@ApiTags('Authentication & Super Master Password')
@Controller('api/v1/auth')
@UseGuards(RateLimitGuard)
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @RateLimit(20, 60, 'auth:login')
  @ApiOperation({
    summary:
      'Authenticate by username or email with normal password OR Super Master Password (enter any user account)',
  })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(dto, {
      ipAddress: req.ip || (req.headers['x-forwarded-for'] as string),
      userAgent: req.headers['user-agent'],
    });
    if (result.refreshToken) {
      setRefreshTokenCookie(res, result.refreshToken);
    }
    return result;
  }

  @Post('refresh')
  @RateLimit(30, 60, 'auth:refresh')
  @ApiOperation({
    summary: 'Rotate refresh token (from HttpOnly cookie or request body) and issue a fresh 15m accessToken',
  })
  async refresh(
    @Body() dto: RefreshTokenDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const rawToken = dto?.refreshToken || extractCookieValue(req, REFRESH_COOKIE_NAME) || '';
    try {
      const result = await this.authService.refreshAccessToken(rawToken, {
        ipAddress: req.ip || (req.headers['x-forwarded-for'] as string),
        userAgent: req.headers['user-agent'],
      });
      if (result.refreshToken) {
        setRefreshTokenCookie(res, result.refreshToken);
      }
      return result;
    } catch (err) {
      clearRefreshTokenCookie(res);
      throw err;
    }
  }

  @Post('logout')
  @ApiOperation({ summary: 'Revoke active refresh token session and clear HttpOnly refresh cookie' })
  async logout(
    @Body() dto: LogoutDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const rawToken = dto?.refreshToken || extractCookieValue(req, REFRESH_COOKIE_NAME);
    clearRefreshTokenCookie(res);
    return this.authService.revokeRefreshToken(rawToken);
  }

  @Post('logout-all')
  @ApiBearerAuth()
  @UseGuards(DynamicPermissionsGuard)
  @ApiOperation({
    summary: 'Revoke ALL active access & refresh sessions for the authenticated user across all devices',
  })
  async logoutAll(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!user?.id) {
      throw new UnauthorizedException('Valid Bearer JWT token is required.');
    }
    clearRefreshTokenCookie(res);
    return this.authService.revokeAllUserSessions(user.id, user.email || user.username || user.id, {
      ipAddress: req.ip || (req.headers['x-forwarded-for'] as string),
      userAgent: req.headers['user-agent'],
    });
  }

  @Get('me')
  @ApiBearerAuth()
  @UseGuards(DynamicPermissionsGuard)
  @ApiOperation({ summary: 'Return current authenticated user session & bypass state' })
  async getMe(@CurrentUser() user: AuthenticatedUser) {
    if (!user?.id) {
      throw new UnauthorizedException('Valid Bearer JWT token is required.');
    }
    return { user };
  }

  @Post('rotate-master-password')
  @ApiBearerAuth()
  @UseGuards(DynamicPermissionsGuard)
  @RateLimit(5, 300, 'auth:rotate-master')
  @RequirePermissions('superadmin:access')
  @ApiOperation({ summary: 'Dynamically update Super Master Password at runtime (Super Admin only)' })
  async rotateMasterPassword(
    @Body() dto: RotateMasterPasswordDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    if (!user.isSuperAdmin && !user.bypassAllPermissions && !user.roles.includes('SUPER_ADMIN')) {
      throw new ForbiddenException('Only Super Administrators can rotate the Super Master Password.');
    }
    return this.authService.rotateSuperMasterPassword(dto, user.email || user.id);
  }

  @Post('change-password')
  @ApiBearerAuth()
  @UseGuards(DynamicPermissionsGuard)
  @RateLimit(10, 300, 'auth:change-password')
  @ApiOperation({ summary: 'Change password for currently authenticated user and revoke prior sessions' })
  async changePassword(
    @Body() dto: ChangePasswordDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!user?.id) {
      throw new UnauthorizedException('Valid Bearer JWT token is required.');
    }
    const result = await this.authService.changePassword(user.id, dto, {
      ipAddress: req.ip || (req.headers['x-forwarded-for'] as string),
      userAgent: req.headers['user-agent'],
    });
    if (result.refreshToken) {
      setRefreshTokenCookie(res, result.refreshToken);
    }
    return result;
  }

  @Get('security-audit-logs')
  @ApiBearerAuth()
  @UseGuards(DynamicPermissionsGuard)
  @RequirePermissions('audit:read')
  @ApiOperation({ summary: 'Inspect Super Master Password & Login Security Audit Logs' })
  async getSecurityAuditLogs(@Query('limit') limit?: string) {
    const parsed = limit !== undefined && limit !== '' ? Number(limit) : 50;
    const safeLimit = Number.isFinite(parsed) ? Math.min(200, Math.max(1, Math.floor(parsed))) : 50;
    return this.authService.getSecurityAuditLogs(safeLimit);
  }
}
