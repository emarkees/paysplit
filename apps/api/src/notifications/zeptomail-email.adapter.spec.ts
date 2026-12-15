import { ConfigService } from '@nestjs/config';
import {
  parseZeptoSender,
  ZeptoMailEmailAdapter,
} from './zeptomail-email.adapter';

describe('ZeptoMailEmailAdapter', () => {
  const originalFetch = global.fetch;

  const createAdapter = (overrides: Record<string, unknown> = {}) => {
    const values: Record<string, unknown> = {
      ZEPTOMAIL_TOKEN: 'Zoho-enczapikey sample-send-mail-token',
      ZEPTOMAIL_API_URL: 'https://api.zeptomail.com/v1.1/email',
      EMAIL_FROM: 'PaySplit <no-reply@paysplit.example>',
      ...overrides,
    };

    const config = {
      get: <T>(key: string): T | undefined => values[key] as T | undefined,
      getOrThrow: <T>(key: string): T => {
        if (!(key in values) || values[key] === undefined) {
          throw new Error(`Missing ${key}`);
        }
        return values[key] as T;
      },
    } as unknown as ConfigService;

    return new ZeptoMailEmailAdapter(config);
  };

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('parses display-name and plain email sender headers', () => {
    expect(parseZeptoSender('PaySplit <no-reply@paysplit.example>')).toEqual({
      name: 'PaySplit',
      address: 'no-reply@paysplit.example',
    });
    expect(parseZeptoSender('no-reply@paysplit.example')).toEqual({
      address: 'no-reply@paysplit.example',
    });
  });

  it('throws when ZEPTOMAIL_TOKEN is missing', async () => {
    const adapter = createAdapter({ ZEPTOMAIL_TOKEN: undefined });
    await expect(
      adapter.sendEmail({
        to: 'user@example.com',
        subject: 'Verify your email',
        html: '<p>Code: 123456</p>',
        text: 'Code: 123456',
      }),
    ).rejects.toThrow(
      'ZEPTOMAIL_TOKEN must be configured when EMAIL_PROVIDER=zeptomail.',
    );
  });

  it('posts expected JSON payload and Zoho-enczapikey authorization header', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({
        request_id: '2518.12345.req',
        data: [{ message: 'Email request received' }],
      }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const adapter = createAdapter();
    const result = await adapter.sendEmail({
      to: 'ada@example.com',
      subject: 'Your PaySplit Verification Code',
      html: '<p>123456</p>',
      text: '123456',
      idempotencyKey: 'verify-1',
    });

    expect(result).toEqual({
      provider: 'zeptomail',
      messageId: '2518.12345.req',
    });

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.zeptomail.com/v1.1/email',
      expect.objectContaining({
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: 'Zoho-enczapikey sample-send-mail-token',
        },
        body: JSON.stringify({
          from: { address: 'no-reply@paysplit.example', name: 'PaySplit' },
          to: [{ email_address: { address: 'ada@example.com' } }],
          subject: 'Your PaySplit Verification Code',
          htmlbody: '<p>123456</p>',
          textbody: '123456',
          client_reference: 'verify-1',
        }),
      }),
    );
  });

  it('surfaces ZeptoMail API errors cleanly', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({
        error: {
          message: 'Invalid Input',
          details: [{ message: 'Sender address is not verified.' }],
        },
      }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const adapter = createAdapter();
    await expect(
      adapter.sendEmail({
        to: 'ada@example.com',
        subject: 'Hello',
        html: '<p>Hi</p>',
        text: 'Hi',
      }),
    ).rejects.toThrow(
      'ZeptoMail email delivery failed (400): Sender address is not verified.',
    );
  });
});
