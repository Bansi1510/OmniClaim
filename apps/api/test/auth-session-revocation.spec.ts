import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from '../src/modules/auth/auth.service';
import { DynamicPermissionsGuard } from '../src/common/guards/dynamic-permissions.guard';

describe('Phase 0 — Short-Lived Access Tokens & Immediate Session Revocation (F-08)', () => {
  it('issues 15-minute (900s) access tokens with jti and tokenVersion by default', () => {
    const authService = new AuthService({} as any);
    const token = authService.signAccessToken({
      sub: 'u-1',
      tokenVersion: 3,
      username: 'sarah.jenkins',
      email: 'sarah@omniclaim.internal',
      fullName: 'Sarah Jenkins',
      roles: ['CLAIMS_ADJUSTER'],
      isSuperAdmin: false,
      isMasterLogin: false,
      bypassAllPermissions: false,
    });

    const decoded = authService.verifyAccessToken(token);
    expect(decoded).not.toBeNull();
    expect(decoded!.exp - decoded!.iat).toBe(900);
    expect(decoded!.jti).toBeTruthy();
    expect(decoded!.tokenVersion).toBe(3);
  });

  it('invalidates prior sessions immediately when changePassword bumps tokenVersion', async () => {
    let currentTokenVersion = 1;
    const mockPrisma: any = {
      user: {
        findUnique: jest.fn(() =>
          Promise.resolve({
            id: 'u-1',
            username: 'sarah.jenkins',
            email: 'sarah@omniclaim.internal',
            fullName: 'Sarah Jenkins',
            passwordHash: new AuthService({} as any).hashUserPassword('OldPass#123'),
            isActive: true,
            isSuperAdmin: false,
            tokenVersion: currentTokenVersion,
            roles: [{ role: { slug: 'CLAIMS_ADJUSTER', permissions: [{ moduleMaster: { slug: 'claims:read' } }] } }],
          }),
        ),
        update: jest.fn(({ data }) => {
          currentTokenVersion = data.tokenVersion;
          return Promise.resolve({ id: 'u-1', tokenVersion: currentTokenVersion });
        }),
      },
      refreshToken: {
        updateMany: jest.fn().mockResolvedValue({ count: 2 }),
        create: jest.fn().mockResolvedValue({ id: 'rt-new' }),
      },
      securityAuditLog: {
        create: jest.fn().mockResolvedValue({ id: 'sec-1' }),
      },
    };
    const mockRedis: any = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue(undefined),
      del: jest.fn().mockResolvedValue(undefined),
    };

    const authService = new AuthService(mockPrisma, mockRedis);

    // Issue token while tokenVersion === 1
    const oldToken = authService.signAccessToken({
      sub: 'u-1',
      tokenVersion: 1,
      username: 'sarah.jenkins',
      email: 'sarah@omniclaim.internal',
      fullName: 'Sarah Jenkins',
      roles: ['CLAIMS_ADJUSTER'],
      isSuperAdmin: false,
      isMasterLogin: false,
      bypassAllPermissions: false,
    });

    // Change password -> bumps tokenVersion to 2 & revokes refresh tokens
    const changeRes = await authService.changePassword('u-1', {
      currentPassword: 'OldPass#123',
      newPassword: 'NewStrongPass#2026',
    });

    expect(changeRes.success).toBe(true);
    expect(changeRes.accessToken).toBeTruthy();
    expect(mockPrisma.refreshToken.updateMany).toHaveBeenCalled();
    expect(mockRedis.del).toHaveBeenCalledWith('user_session_state:u-1');

    const newDecoded = authService.verifyAccessToken(changeRes.accessToken);
    expect(newDecoded?.tokenVersion).toBe(2);

    // Old token (tokenVersion=1) MUST be rejected immediately by DynamicPermissionsGuard!
    const mockReflector: any = { getAllAndOverride: jest.fn().mockReturnValue(['claims:read']) };
    const guard = new DynamicPermissionsGuard(mockReflector, mockRedis, mockPrisma);

    const oldReqCtx: any = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ headers: { authorization: `Bearer ${oldToken}` } }),
      }),
    };
    await expect(guard.canActivate(oldReqCtx)).rejects.toThrow(UnauthorizedException);

    // Fresh token (tokenVersion=2) MUST be accepted cleanly!
    const newReqCtx: any = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ headers: { authorization: `Bearer ${changeRes.accessToken}` } }),
      }),
    };
    await expect(guard.canActivate(newReqCtx)).resolves.toBe(true);
  });

  it('rejects requests immediately when a user is deactivated in DB', async () => {
    const mockPrisma: any = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'u-deact',
          isActive: false,
          tokenVersion: 1,
        }),
      },
    };
    const mockRedis: any = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue(undefined),
    };
    const authService = new AuthService(mockPrisma, mockRedis);
    const token = authService.signAccessToken({
      sub: 'u-deact',
      tokenVersion: 1,
      username: 'former.user',
      email: 'former@omniclaim.internal',
      fullName: 'Former User',
      roles: ['POLICYHOLDER'],
      isSuperAdmin: false,
      isMasterLogin: false,
      bypassAllPermissions: false,
    });

    const guard = new DynamicPermissionsGuard(
      { getAllAndOverride: jest.fn().mockReturnValue([]) } as any,
      mockRedis,
      mockPrisma,
    );

    const ctx: any = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ headers: { authorization: `Bearer ${token}` } }),
      }),
    };

    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });
});
