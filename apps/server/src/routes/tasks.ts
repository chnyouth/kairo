import { randomUUID } from 'node:crypto';
import { createTaskSchema, updateTaskSchema } from '@bentodesk/shared';
import { and, asc, desc, eq } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import type { AppDb } from '../db/index.js';
import { toTaskItem } from '../db/mappers.js';
import { tasks } from '../db/schema.js';
import { requireAuth } from '../utils/auth.js';
import { parseWithSchema } from '../utils/http.js';

export function taskRoutes(db: AppDb): FastifyPluginAsync {
  return async (app) => {
    app.get('/api/tasks', { preHandler: [requireAuth] }, async (request) => {
      const rows = await db
        .select()
        .from(tasks)
        .where(eq(tasks.userId, request.userId))
        .orderBy(asc(tasks.sortOrder), desc(tasks.createdAt));
      return rows.map(toTaskItem);
    });

    app.post('/api/tasks', { preHandler: [requireAuth] }, async (request, reply) => {
      const body = parseWithSchema(createTaskSchema, request.body, reply);
      if (!body) return;

      const now = new Date();
      const [created] = await db
        .insert(tasks)
        .values({
          id: randomUUID(),
          userId: request.userId,
          title: body.title,
          description: body.description,
          status: body.status,
          priority: body.priority,
          dueDate: body.dueDate ? new Date(body.dueDate) : null,
          tags: body.tags,
          sortOrder: body.sortOrder,
          completedAt: body.status === 'done' ? now : null,
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      return reply.code(201).send(toTaskItem(created));
    });

    app.patch<{ Params: { id: string } }>(
      '/api/tasks/:id',
      { preHandler: [requireAuth] },
      async (request, reply) => {
        const body = parseWithSchema(updateTaskSchema, request.body, reply);
        if (!body) return;

        const [existing] = await db
          .select()
          .from(tasks)
          .where(and(eq(tasks.id, request.params.id), eq(tasks.userId, request.userId)));

        if (!existing) {
          return reply.code(404).send({ error: 'NotFound', message: '任务不存在' });
        }

        const nextStatus = body.status ?? existing.status;
        let completedAt = existing.completedAt;
        if (body.status !== undefined) {
          completedAt = nextStatus === 'done' ? existing.completedAt ?? new Date() : null;
        }

        const [updated] = await db
          .update(tasks)
          .set({
            title: body.title ?? existing.title,
            description: body.description ?? existing.description,
            status: nextStatus,
            priority: body.priority ?? existing.priority,
            dueDate:
              body.dueDate === undefined
                ? existing.dueDate
                : body.dueDate === null
                  ? null
                  : new Date(body.dueDate),
            tags: body.tags ?? existing.tags,
            sortOrder: body.sortOrder ?? existing.sortOrder,
            completedAt,
            updatedAt: new Date(),
          })
          .where(and(eq(tasks.id, request.params.id), eq(tasks.userId, request.userId)))
          .returning();

        return toTaskItem(updated);
      },
    );

    app.delete<{ Params: { id: string } }>(
      '/api/tasks/:id',
      { preHandler: [requireAuth] },
      async (request, reply) => {
        const deleted = await db
          .delete(tasks)
          .where(and(eq(tasks.id, request.params.id), eq(tasks.userId, request.userId)))
          .returning({ id: tasks.id });

        if (deleted.length === 0) {
          return reply.code(404).send({ error: 'NotFound', message: '任务不存在' });
        }
        return { ok: true, id: request.params.id };
      },
    );
  };
}
