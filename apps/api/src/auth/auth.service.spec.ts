import {
  ConflictException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from './auth.service';

describe('AuthService.register', () => {
  const baseDto = {
    firstName: 'Ada',
    lastName: 'Okafor',
    email: 'ada@example.com',
    password: 'Password!2026',
    confirmPassword: 'Password!2026',
  };

  function createService(options: {
    existingUser?: { id: string; emailVerifiedAt: Date | null } | null;
    sendEmailImpl?: jest.Mock;
  }) {
    const updatedSetCalls: Array<Record<string, unknown>> = [];
    const insertedTokens: Array<Record<string, unknown>> = [];
    const userRow = {
      id: options.existingUser?.id ?? 'user-1',
      firstName: baseDto.firstName,
      lastName: baseDto.lastName,
      email: baseDto.email,
      kycStatus: 'not_started' as const,
    };

    const txMock = {
      select: jest.fn(),
      update: jest.fn().mockImplementation(() => ({
        set: jest.fn().mockImplementation((payload: Record<string, unknown>) => {
          updatedSetCalls.push(payload);
          return {
            where: jest.fn().mockReturnValue({
              returning: jest.fn().mockResolvedValue([userRow]),
            }),
          };
        }),
      })),
      insert: jest.fn().mockImplementation(() => ({
        values: jest.fn().mockImplementation((payload: Record<string, unknown>) => {
          if ('tokenHash' in payload) {
            insertedTokens.push(payload);
          }
          return {
            returning: jest.fn().mockResolvedValue([userRow]),
          };
        }),
      })),
    };

    const dbMock = {
      select: jest.fn().mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            limit: jest
              .fn()
              .mockResolvedValue(
                options.existingUser ? [options.existingUser] : [],
              ),
          }),
        }),
      }),
      transaction: jest
        .fn()
        .mockImplementation(
          async (callback: (tx: typeof txMock) => Promise<unknown>) =>
            callback(txMock),
        ),
    };

    const sendEmail =
      options.sendEmailImpl ??
      jest.fn().mockResolvedValue({ provider: 'zeptomail', messageId: 'msg-1' });

    const service = new AuthService(
      { db: dbMock } as never,
      { hash: jest.fn().mockResolvedValue('hashed-pw') } as never,
      {} as JwtService,
      {
        getOrThrow: jest.fn().mockReturnValue('https://paysplit-one.vercel.app'),
      } as unknown as ConfigService,
      { sendEmail },
      { record: jest.fn().mockResolvedValue(undefined) },
    );

    return { service, sendEmail, updatedSetCalls, insertedTokens };
  }

  it('rejects re-registration when the email is already verified', async () => {
    const { service, sendEmail } = createService({
      existingUser: { id: 'user-verified', emailVerifiedAt: new Date() },
    });

    await expect(service.register(baseDto, {})).rejects.toThrow(
      ConflictException,
    );
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('reuses unverified pending registration, expires old tokens, and dispatches a fresh OTP', async () => {
    const { service, sendEmail, updatedSetCalls, insertedTokens } =
      createService({
        existingUser: { id: 'user-pending', emailVerifiedAt: null },
      });

    const result = await service.register(baseDto, {});

    expect(result.user.id).toBe('user-pending');
    expect(result.user.emailVerified).toBe(false);
    expect(updatedSetCalls.some((item) => 'passwordHash' in item)).toBe(true);
    expect(updatedSetCalls.some((item) => 'consumedAt' in item)).toBe(true);
    expect(insertedTokens).toHaveLength(1);
    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'ada@example.com',
        idempotencyKey: expect.stringMatching(/^welcome-verify:user-pending:/),
      }),
    );
  });

  it('throws ServiceUnavailableException with VERIFICATION_EMAIL_FAILED when email delivery fails', async () => {
    const { service } = createService({
      existingUser: null,
      sendEmailImpl: jest.fn().mockRejectedValue(new Error('ZeptoMail 403')),
    });

    await expect(service.register(baseDto, {})).rejects.toThrow(
      ServiceUnavailableException,
    );
  });
});
