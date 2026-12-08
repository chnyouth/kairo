import {
  DEFAULT_BACKGROUND_CONFIG,
  DEFAULT_BENTO_LAYOUTS,
  updateLayoutSchema,
} from '@bentodesk/shared';
import { eq } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import type { AppDb } from '../db/index.js';
import { toUserPreferences } from '../db/mappers.js';
import { userPreferences } from '../db/schema.js';
import { requireAuth } from '../utils/auth.js';
import { parseWithSchema } from '../utils/http.js';

export function layoutRoutes(db: AppDb): FastifyPluginAsync {
  return async (app) => {
    app.get('/api/layout', { preHandler: [requireAuth] }, async (request) => {
      const [existing] = await db
        .select()
        .from(userPreferences)
        .where(eq(userPreferences.userId, request.userId));

      if (existing) {
        return toUserPreferences(existing);
      }

      const [created] = await db
        .insert(userPreferences)
        .values({
          userId: request.userId,
          theme: 'light',
          bentoLayout: DEFAULT_BENTO_LAYOUTS,
          hiddenWidgets: [],
          background: DEFAULT_BACKGROUND_CONFIG,
          updatedAt: new Date(),
        })
        .returning();

      return toUserPreferences(created);
    });

    app.put('/api/layout', { preHandler: [requireAuth] }, async (request, reply) => {
      const body = parseWithSchema(updateLayoutSchema, request.body, reply);
      if (!body) return;

      const [existing] = await db
        .select()
        .from(userPreferences)
        .where(eq(userPreferences.userId, request.userId));

      const now = new Date();
      if (!existing) {
        const [created] = await db
          .insert(userPreferences)
          .values({
            userId: request.userId,
            theme: body.theme ?? 'light',
            bentoLayout: body.bentoLayout ?? DEFAULT_BENTO_LAYOUTS,
            hiddenWidgets: body.hiddenWidgets ?? [],
            background: body.background ?? DEFAULT_BACKGROUND_CONFIG,
            updatedAt: now,
          })
          .returning();
        return toUserPreferences(created);
      }

      const [updated] = await db
        .update(userPreferences)
        .set({
          theme: body.theme ?? existing.theme,
          bentoLayout: body.bentoLayout ?? existing.bentoLayout,
          hiddenWidgets: body.hiddenWidgets ?? existing.hiddenWidgets,
          background: body.background ?? existing.background ?? DEFAULT_BACKGROUND_CONFIG,
          updatedAt: now,
        })
        .where(eq(userPreferences.userId, request.userId))
        .returning();

      return toUserPreferences(updated);
    });
  };
}
