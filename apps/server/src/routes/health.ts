import type { FastifyPluginAsync } from 'fastify';
import type { DatabaseContext } from '../db/index.js';

export function healthRoutes(dbCtx: DatabaseContext): FastifyPluginAsync {
  return async (app) => {
    app.get('/api/health', async (_request, reply) => {
      try {
        await dbCtx.ping();
        return {
          ok: true,
          db: dbCtx.driver,
          timestamp: new Date().toISOString(),
        };
      } catch (error) {
        return reply.code(503).send({
          ok: false,
          db: dbCtx.driver,
          error: error instanceof Error ? error.message : 'Database unavailable',
        });
      }
    });
  };
}
