import {
  BadRequestException,
  Injectable,
  PipeTransform,
} from '@nestjs/common';
import { z, ZodError } from 'zod';

@Injectable()
export class ZodValidationPipe implements PipeTransform {
  constructor(private readonly schema: z.ZodTypeAny) {}

  transform(value: unknown) {
    try {
      return this.schema.parse(value);
    } catch (error) {
      if (error instanceof ZodError) {
        const message = error.issues.map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`);
        throw new BadRequestException({
          message: 'Validation des données invalide.',
          errors: message,
        });
      }

      throw new BadRequestException('Validation impossible.');
    }
  }
}
