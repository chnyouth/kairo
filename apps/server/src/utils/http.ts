import type { FastifyReply } from 'fastify';
import type { ZodType, ZodTypeDef } from 'zod';

export function parseWithSchema<T>(
  schema: ZodType<T, ZodTypeDef, unknown>,
  input: unknown,
  reply: FastifyReply,
): T | null {
  const result = schema.safeParse(input);
  if (!result.success) {
    void reply.code(400).send({
      error: 'ValidationError',
      message: result.error.issues[0]?.message ?? 'Invalid request payload',
      issues: result.error.issues,
    });
    return null;
  }
  return result.data;
}
