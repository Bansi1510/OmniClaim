import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ValidationPipe, Logger } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { GlobalHttpExceptionFilter } from './common/filters/global-exception.filter';

function buildAllowedOrigins(): string[] {
  const configured = (process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  if (configured.length > 0) {
    return configured;
  }

  if (process.env.NODE_ENV === 'production') {
    return [];
  }

  return ['http://localhost:3000', 'http://127.0.0.1:3000', 'http://localhost:8081'];
}

async function bootstrap() {
  const logger = new Logger('OmniClaimAPI');
  const allowedOrigins = buildAllowedOrigins();
  if (process.env.NODE_ENV === 'production' && allowedOrigins.length === 0) {
    logger.warn(
      'CORS_ALLOWED_ORIGINS is not configured in production; cross-origin browser requests will be rejected.',
    );
  }

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    cors: {
      origin: (origin, callback) => {
        // Permit non-browser server/mobile/CLI requests without an Origin header
        if (!origin) {
          return callback(null, true);
        }
        if (allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`Origin '${origin}' is not permitted by CORS policy.`), false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'x-audit-silent', 'x-omniclaim-signature', 'x-omniclaim-timestamp'],
    },
  });

  app.useBodyParser('json', { limit: '15mb' });
  app.useBodyParser('urlencoded', { extended: true, limit: '15mb' });

  // Global exception filter for RFC 7807 Problem Details
  app.useGlobalFilters(new GlobalHttpExceptionFilter());

  // Strict DTO validation & transformation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // Swagger OpenAPI 3.0 Documentation
  const config = new DocumentBuilder()
    .setTitle('OmniClaim Core API')
    .setDescription(
      'Automated Multi-Modal Auto Insurance Claim & Fraud Detection Engine API Gateway',
    )
    .setVersion('1.0.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  const port = process.env.PORT || 4000;
  await app.listen(port);
  logger.log(`🚀 OmniClaim Backend Core Gateway running on: http://localhost:${port}`);
  logger.log(`📚 OpenAPI Swagger documentation available at: http://localhost:${port}/api/docs`);
}

bootstrap();
