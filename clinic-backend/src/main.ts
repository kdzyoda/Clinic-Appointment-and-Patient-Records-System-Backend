import { createCorsOptions } from './config/http.config';
import { Logger, ValidationPipe } from '@nestjs/common';

import { NestFactory } from '@nestjs/core';

import helmet from 'helmet';

import { AppModule } from './app.module';

import { loadEnvironment, requireValue } from './config/env.validation';

async function bootstrap(): Promise<void> {
  const env = loadEnvironment('runtime');

  const app = await NestFactory.create(AppModule);

  app.enableShutdownHooks();

  app.use(helmet());
  app.enableCors(createCorsOptions(env));

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: false,
      },
    }),
  );

  const port = Number(requireValue(env, 'PORT'));
  const host = requireValue(env, 'APP_HOST');

  await app.listen(port, host);

  Logger.log(`Clinic backend running at http://${host}:${port}`, 'Bootstrap');
}

bootstrap().catch(() => {
  Logger.error('Clinic backend startup failed', 'Bootstrap');

  process.exitCode = 1;
});
