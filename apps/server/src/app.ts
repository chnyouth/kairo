import cors from '@fastify/cors';
import fastifyJwt from '@fastify/jwt';
import Fastify, { type FastifyInstance } from 'fastify';
import { createDatabase, type DatabaseContext } from './db/index.js';
import { loadEnv, type ServerEnv } from './env.js';
import { aiRoutes } from './routes/ai.js';
import { authRoutes } from './routes/auth.js';
import { calendarRoutes } from './routes/calendar.js';
import { healthRoutes } from './routes/health.js';
import { layoutRoutes } from './routes/layout.js';
import { noteRoutes } from './routes/notes.js';
import { shortcutRoutes } from './routes/shortcuts.js';
import { taskRoutes } from './routes/tasks.js';

export interface BuiltServer {
  app: FastifyInstance;
  dbCtx: DatabaseContext;
  env: ServerEnv;
}

export async function buildApp(envOverrides: Partial<Record<string, string | undefined>> = {}): Promise<BuiltServer> {
  const env = loadEnv(envOverrides);
  const dbCtx = await createDatabase(env.DATABASE_URL!);

  const app = Fastify({
    logger: env.NODE_ENV !== 'test',
    bodyLimit: 5 * 1024 * 1024,
  });

  await app.register(cors, {
    origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(',').map((s) => s.trim()),
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  });

  await app.register(fastifyJwt, {
    secret: env.JWT_SECRET,
  });

  app.setErrorHandler((error, _request, reply) => {
    app.log.error(error);
    const errObj = error as { statusCode?: number; name?: string; message?: string };
    const statusCode = typeof errObj?.statusCode === 'number' ? errObj.statusCode : 500;
    return reply.code(statusCode).send({
      error: errObj?.name || 'InternalServerError',
      message: errObj?.message || '服务器内部错误',
    });
  });

  await app.register(healthRoutes(dbCtx));
  await app.register(authRoutes(dbCtx.db, env));
  await app.register(layoutRoutes(dbCtx.db));
  await app.register(taskRoutes(dbCtx.db));
  await app.register(noteRoutes(dbCtx.db));
  await app.register(calendarRoutes(dbCtx.db));
  await app.register(shortcutRoutes(dbCtx.db));
  await app.register(aiRoutes(dbCtx.db, env));

  app.addHook('onClose', async () => {
    await dbCtx.close();
  });

  return { app, dbCtx, env };
}
