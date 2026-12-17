import type { FastifyRequest } from 'fastify';
import { z, type ZodTypeAny } from 'zod';
import { BadRequestError, formatZodError } from './errors';

export function parseWithSchema<T extends ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new BadRequestError(formatZodError(result.error));
  }
  return result.data;
}

export function parseBody<T extends ZodTypeAny>(schema: T, request: FastifyRequest): z.infer<T> {
  return parseWithSchema(schema, request.body ?? {});
}

export function parseQuery<T extends ZodTypeAny>(schema: T, request: FastifyRequest): z.infer<T> {
  return parseWithSchema(schema, request.query ?? {});
}

export function parseParams<T extends ZodTypeAny>(schema: T, request: FastifyRequest): z.infer<T> {
  return parseWithSchema(schema, request.params ?? {});
}

export const uuidParamSchema = z.object({
  id: z.string().uuid('Invalid UUID identifier'),
});
