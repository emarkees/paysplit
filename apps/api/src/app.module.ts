import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import { ZodSerializerInterceptor, ZodValidationPipe } from 'nestjs-zod';
import { AdminAuthModule } from './admin-auth/admin-auth.module';
import { AdminDashboardModule } from './admin/admin.module';
import { AppController } from './app.controller';
import { AuthModule } from './auth/auth.module';
import { BeneficiariesModule } from './beneficiaries/beneficiaries.module';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import {
  REQUEST_ID_HEADER,
  RequestIdMiddleware,
  RequestWithContext,
} from './common/middleware/request-id.middleware';
import { LOG_REDACTION_PATHS } from './common/security/pii-masker';
import { SecurityModule } from './common/security/security.module';
import { validateEnv } from './config/env.schema';
import { DatabaseModule } from './db/database.module';
import { HealthModule } from './health/health.module';
import { JobsModule } from './jobs/jobs.module';
import { KycModule } from './kyc/kyc.module';
import { LedgerModule } from './ledger/ledger.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PaymentProcessingModule } from './payments/payment-processing.module';
import { PaymentsModule } from './payments/payments.module';
import { ReportingModule } from './reporting/reporting.module';
import { SalaryAccountsModule } from './salary-accounts/salary-accounts.module';
import { SplitsModule } from './splits/splits.module';
import { WalletsModule } from './wallets/wallets.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnv,
    }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const isProd = config.get<string>('NODE_ENV') === 'production';
        const isTest = config.get<string>('NODE_ENV') === 'test';
        return {
          pinoHttp: {
            level: isTest ? 'silent' : config.get<string>('LOG_LEVEL', 'info'),
            redact: {
              paths: LOG_REDACTION_PATHS,
              censor: '[REDACTED]',
            },
            genReqId: (req) =>
              (req as RequestWithContext).requestId ??
              req.headers[REQUEST_ID_HEADER] ??
              'unknown',
            customProps: (req) => ({
              requestId: (req as RequestWithContext).requestId ?? null,
            }),
            transport:
              !isProd && !isTest
                ? {
                    target: 'pino-pretty',
                    options: {
                      singleLine: true,
                      colorize: true,
                    },
                  }
                : undefined,
          },
        };
      },
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          name: 'default',
          ttl: config.get<number>('THROTTLE_TTL_MS', 60000),
          limit: config.get<number>('THROTTLE_LIMIT', 100),
        },
      ],
    }),
    DatabaseModule,
    SecurityModule,
    NotificationsModule,
    PaymentsModule,
    LedgerModule,
    HealthModule,
    AuthModule,
    AdminAuthModule,
    KycModule,
    SalaryAccountsModule,
    WalletsModule,
    BeneficiariesModule,
    SplitsModule,
    PaymentProcessingModule,
    JobsModule,
    ReportingModule,
    AdminDashboardModule,
  ],
  controllers: [AppController],
  providers: [
    {
      provide: APP_PIPE,
      useClass: ZodValidationPipe,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: ZodSerializerInterceptor,
    },
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware).forRoutes('*');
  }
}
