import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { json, urlencoded } from 'express';
import helmet from 'helmet';
import { cleanupOpenApiDoc } from 'nestjs-zod';

export function parseAllowedOrigins(rawOrigins: string): string[] {
  return rawOrigins
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0 && origin !== '*');
}

/**
 * Applies the fintech HTTP security baseline, strict CORS allowlist,
 * global `/api/v1` prefix, shutdown hooks, and OpenAPI documentation.
 */
export function configureApp(app: INestApplication): void {
  const config = app.get(ConfigService);
  const nodeEnv = config.get<string>('NODE_ENV', 'development');
  const isProd = nodeEnv === 'production';
  const trustProxy = config.get<boolean>('TRUST_PROXY', false);
  const enableSwagger =
    config.get<boolean | undefined>('ENABLE_SWAGGER') ?? !isProd;

  if (trustProxy) {
    const httpAdapter = app.getHttpAdapter().getInstance() as {
      set?: (key: string, val: unknown) => void;
    };
    httpAdapter.set?.('trust proxy', 1);
  }

  // Disable X-Powered-By header
  const expressInstance = app.getHttpAdapter().getInstance() as {
    disable?: (setting: string) => void;
  };
  expressInstance.disable?.('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: enableSwagger ? false : undefined,
      crossOriginEmbedderPolicy: false,
      frameguard: { action: 'deny' },
      hsts: isProd
        ? { maxAge: 31536000, includeSubDomains: true, preload: true }
        : false,
      noSniff: true,
      referrerPolicy: { policy: 'no-referrer' },
    }),
  );

  app.use(cookieParser());
  app.use(json({ limit: '1mb' }));
  app.use(urlencoded({ extended: true, limit: '1mb' }));

  const allowedOrigins = parseAllowedOrigins(
    config.getOrThrow<string>('CORS_ORIGINS'),
  );

  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      // Allow requests without an Origin header (curl, server-to-server, mobile apps)
      if (!origin) {
        callback(null, true);
        return;
      }
      if (allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'x-request-id',
      'Idempotency-Key',
    ],
    exposedHeaders: ['x-request-id'],
    maxAge: 600,
  });

  app.setGlobalPrefix('api/v1');
  app.enableShutdownHooks();

  if (enableSwagger) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle(config.get<string>('APP_NAME', 'PaySplit API'))
      .setDescription(
        'Canonical OpenAPI specification for PaySplit (Customer & Admin APIs)',
      )
      .setVersion('1.0.0')
      .addBearerAuth(
        { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        'customer-jwt',
      )
      .addBearerAuth(
        { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        'admin-jwt',
      )
      .build();

    const rawDoc = SwaggerModule.createDocument(app, swaggerConfig);
    const cleanedDoc = cleanupOpenApiDoc(rawDoc);
    SwaggerModule.setup('docs', app, cleanedDoc, {
      jsonDocumentUrl: 'docs-json',
    });
  }
}
