import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DojahNigeriaAdapter } from './adapters/dojah-nigeria.adapter';
import { SandboxInternationalAdapter } from './adapters/sandbox-international.adapter';
import { SandboxNigeriaAdapter } from './adapters/sandbox-nigeria.adapter';
import {
  KycRegion,
  VerificationProvider,
} from './ports/verification-provider.port';

/**
 * Selects the appropriate VerificationProvider adapter based on user country/region
 * or incoming webhook provider slug (Scope §3.1 & Appendix B).
 */
@Injectable()
export class VerificationRegionRouter {
  constructor(
    private readonly configService: ConfigService,
    private readonly sandboxNigeria: SandboxNigeriaAdapter,
    private readonly sandboxInternational: SandboxInternationalAdapter,
    private readonly dojahNigeria: DojahNigeriaAdapter,
  ) {}

  resolveRegion(countryCode: string): KycRegion {
    return countryCode.toUpperCase() === 'NG' ? 'nigeria' : 'international';
  }

  getAdapterForCountry(countryCode: string): VerificationProvider {
    const region = this.resolveRegion(countryCode);
    if (region === 'nigeria') {
      const configured = this.configService.get<string>(
        'KYC_NIGERIA_PROVIDER',
        'sandbox',
      );
      if (configured === 'dojah') {
        return this.dojahNigeria;
      }
      return this.sandboxNigeria;
    }

    return this.sandboxInternational;
  }

  getAdapterByProviderName(providerName: string): VerificationProvider {
    switch (providerName) {
      case 'sandbox_nigeria':
        return this.sandboxNigeria;
      case 'sandbox_international':
        return this.sandboxInternational;
      case 'dojah':
        return this.dojahNigeria;
      default:
        throw new BadRequestException({
          code: 'UNSUPPORTED_KYC_PROVIDER',
          message: `Unsupported verification provider: ${providerName}`,
        });
    }
  }
}
