import { randomUUID } from 'node:crypto';
import { createShortcutSchema, updateShortcutSchema } from '@bentodesk/shared';
import { and, asc, desc, eq } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import type { AppDb } from '../db/index.js';
import { toShortcutItem } from '../db/mappers.js';
import { shortcuts } from '../db/schema.js';
import { requireAuth } from '../utils/auth.js';
import { parseWithSchema } from '../utils/http.js';

export function shortcutRoutes(db: AppDb): FastifyPluginAsync {
  return async (app) => {
    app.get('/api/shortcuts', { preHandler: [requireAuth] }, async (request) => {
      const rows = await db
        .select()
        .from(shortcuts)
        .where(eq(shortcuts.userId, request.userId))
        .orderBy(asc(shortcuts.sortOrder), desc(shortcuts.createdAt));
      return rows.map(toShortcutItem);
    });

    app.post('/api/shortcuts', { preHandler: [requireAuth] }, async (request, reply) => {
      const body = parseWithSchema(createShortcutSchema, request.body, reply);
      if (!body) return;

      const now = new Date();
      const [created] = await db
        .insert(shortcuts)
        .values({
          id: randomUUID(),
          userId: request.userId,
          title: body.title,
          type: body.type,
          target: body.target,
          args: body.args,
          category: body.category,
          icon: body.icon,
          platform: body.platform,
          pinned: body.pinned,
          sortOrder: body.sortOrder,
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      return reply.code(201).send(toShortcutItem(created));
    });

    app.patch<{ Params: { id: string } }>(
      '/api/shortcuts/:id',
      { preHandler: [requireAuth] },
      async (request, reply) => {
        const body = parseWithSchema(updateShortcutSchema, request.body, reply);
        if (!body) return;

        const [existing] = await db
          .select()
          .from(shortcuts)
          .where(and(eq(shortcuts.id, request.params.id), eq(shortcuts.userId, request.userId)));

        if (!existing) {
          return reply.code(404).send({ error: 'NotFound', message: '快捷入口不存在' });
        }

        const [updated] = await db
          .update(shortcuts)
          .set({
            title: body.title ?? existing.title,
            type: body.type ?? existing.type,
            target: body.target ?? existing.target,
            args: body.args ?? existing.args,
            category: body.category ?? existing.category,
            icon: body.icon ?? existing.icon,
            platform: body.platform ?? existing.platform,
            pinned: body.pinned ?? existing.pinned,
            sortOrder: body.sortOrder ?? existing.sortOrder,
            updatedAt: new Date(),
          })
          .where(and(eq(shortcuts.id, request.params.id), eq(shortcuts.userId, request.userId)))
          .returning();

        return toShortcutItem(updated);
      },
    );

    app.delete<{ Params: { id: string } }>(
      '/api/shortcuts/:id',
      { preHandler: [requireAuth] },
      async (request, reply) => {
        const deleted = await db
          .delete(shortcuts)
          .where(and(eq(shortcuts.id, request.params.id), eq(shortcuts.userId, request.userId)))
          .returning({ id: shortcuts.id });

        if (deleted.length === 0) {
          return reply.code(404).send({ error: 'NotFound', message: '快捷入口不存在' });
        }
        return { ok: true, id: request.params.id };
      },
    );
  };
}
