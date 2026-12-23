import { Global, Injectable, Module } from '@nestjs/common';
import { ApiEnvConfig, parseApiEnv } from '../shared/env.config';

@Injectable()
export class EnvService {
  readonly env: ApiEnvConfig;

  constructor() {
    this.env = parseApiEnv(process.env);
  }

  get<K extends keyof ApiEnvConfig>(key: K): ApiEnvConfig[K] {
    return this.env[key];
  }

  get corsOrigins(): string[] {
    return this.env.CORS_ORIGINS.split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
}

@Global()
@Module({
  providers: [EnvService],
  exports: [EnvService],
})
export class AppConfigModule {}
