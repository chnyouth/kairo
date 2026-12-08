import type { FastifyReply, FastifyRequest } from 'fastify';

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { sub: string; email: string };
    user: { sub: string; email: string };
  }
}

declare module 'fastify' {
  interface FastifyRequest {
    userId: string;
  }
}

/** PreHandler hook that verifies Bearer JWT and populates `request.userId`. */
export async function requireAuth(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  try {
    await request.jwtVerify();
    request.userId = request.user.sub;
  } catch {
    return reply.code(401).send({ error: 'Unauthorized', message: '请先登录或检查登录凭证是否有效' });
  }
}
