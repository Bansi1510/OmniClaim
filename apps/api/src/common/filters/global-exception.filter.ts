import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class GlobalHttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalHttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';
    let errors: unknown = null;
    let extraFields: Record<string, unknown> | null = null;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === 'object' && res !== null) {
        const obj = res as Record<string, unknown>;
        message = (obj.message as string | string[]) || exception.message;
        errors = obj.errors || null;
        const { message: _m, errors: _e, statusCode: _s, error: _err, ...rest } = obj;
        if (Object.keys(rest).length > 0) {
          extraFields = rest;
        }
      } else {
        message = res as string;
      }
    } else if (exception instanceof Error) {
      message = exception.message;
      this.logger.error(`Unhandled Exception: ${exception.message}`, exception.stack);
    }

    // RFC 7807 Problem Details representation (preserving structured domain fields like errorCode/childCount)
    const problemDetails = {
      type: `https://httpstatuses.com/${status}`,
      title: HttpStatus[status] || 'Error',
      status,
      detail: message,
      message,
      instance: request.url,
      timestamp: new Date().toISOString(),
      ...(extraFields || {}),
      ...(errors ? { errors } : {}),
    };

    response.status(status).json(problemDetails);
  }
}
