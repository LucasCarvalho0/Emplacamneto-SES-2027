export class HttpException extends Error {
  constructor(private readonly response: string | Record<string, unknown>, private readonly statusCode: number) {
    super(typeof response === 'string' ? response : String(response.message ?? 'Request failed'));
    this.name = 'HttpException';
  }

  getStatus() { return this.statusCode; }
  getResponse() { return this.response; }
}

export const HttpStatus = { TOO_MANY_REQUESTS: 429 } as const;

export class BadRequestException extends HttpException { constructor(message: string | Record<string, unknown> = 'Bad Request') { super(message, 400); } }
export class UnauthorizedException extends HttpException { constructor(message: string | Record<string, unknown> = 'Unauthorized') { super(message, 401); } }
export class ForbiddenException extends HttpException { constructor(message: string | Record<string, unknown> = 'Forbidden') { super(message, 403); } }
export class NotFoundException extends HttpException { constructor(message: string | Record<string, unknown> = 'Not Found') { super(message, 404); } }
export class ConflictException extends HttpException { constructor(message: string | Record<string, unknown> = 'Conflict') { super(message, 409); } }
export class UnprocessableEntityException extends HttpException { constructor(message: string | Record<string, unknown> = 'Unprocessable Entity') { super(message, 422); } }
