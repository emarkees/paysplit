import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { cleanupOpenApiDoc } from 'nestjs-zod';

async function exportOpenApi(): Promise<void> {
  process.env.NODE_ENV = process.env.NODE_ENV ?? 'test';
  process.env.CORS_ORIGINS =
    process.env.CORS_ORIGINS ?? 'http://localhost:5173';
  process.env.DATABASE_URL =
    process.env.DATABASE_URL ??
    'postgresql://postgres:postgres@localhost:5432/paysplit';
  process.env.JWT_ACCESS_SECRET =
    process.env.JWT_ACCESS_SECRET ?? 'openapi-export-customer-access-32-chars';
  process.env.JWT_REFRESH_SECRET =
    process.env.JWT_REFRESH_SECRET ?? 'openapi-export-customer-refresh-32-char';
  process.env.ADMIN_JWT_ACCESS_SECRET =
    process.env.ADMIN_JWT_ACCESS_SECRET ??
    'openapi-export-admin-access-32-chars';
  process.env.PII_ENCRYPTION_KEY =
    process.env.PII_ENCRYPTION_KEY ??
    '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  process.env.ENABLE_BACKGROUND_JOBS = 'false';

  const { AppModule } = await import('./app.module');

  const app = await NestFactory.create(AppModule, {
    abortOnError: false,
    logger: ['error', 'warn'],
  });
  app.setGlobalPrefix('api/v1');

  const config = new DocumentBuilder()
    .setTitle('PaySplit API')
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

  const rawDoc = SwaggerModule.createDocument(app, config);
  const cleanedDoc = cleanupOpenApiDoc(rawDoc);

  const outPath = resolve(__dirname, '../openapi.json');
  writeFileSync(outPath, JSON.stringify(cleanedDoc, null, 2), 'utf8');
  await app.close();
  console.log(`Exported OpenAPI spec to ${outPath}`);
}

exportOpenApi().catch((error: unknown) => {
  console.error('Failed to export OpenAPI specification:', error);
  process.exit(1);
});
