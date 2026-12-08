import { randomUUID } from 'node:crypto';
import { createNoteSchema, updateNoteSchema } from '@bentodesk/shared';
import { and, desc, eq } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import type { AppDb } from '../db/index.js';
import { toNoteItem } from '../db/mappers.js';
import { notes } from '../db/schema.js';
import { requireAuth } from '../utils/auth.js';
import { parseWithSchema } from '../utils/http.js';

export function noteRoutes(db: AppDb): FastifyPluginAsync {
  return async (app) => {
    app.get<{ Querystring: { q?: string; folder?: string } }>(
      '/api/notes',
      { preHandler: [requireAuth] },
      async (request) => {
        const rows = await db
          .select()
          .from(notes)
          .where(eq(notes.userId, request.userId))
          .orderBy(desc(notes.pinned), desc(notes.updatedAt));

        const q = request.query.q?.trim().toLowerCase();
        const folder = request.query.folder?.trim();

        return rows
          .filter((row) => {
            if (folder && folder !== 'All' && row.folder !== folder) return false;
            if (q) {
              const haystack = `${row.title}\n${row.content}\n${row.tags.join(' ')}`.toLowerCase();
              return haystack.includes(q);
            }
            return true;
          })
          .map(toNoteItem);
      },
    );

    app.post('/api/notes', { preHandler: [requireAuth] }, async (request, reply) => {
      const body = parseWithSchema(createNoteSchema, request.body, reply);
      if (!body) return;

      const now = new Date();
      const [created] = await db
        .insert(notes)
        .values({
          id: randomUUID(),
          userId: request.userId,
          title: body.title,
          content: body.content,
          folder: body.folder,
          tags: body.tags,
          pinned: body.pinned,
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      return reply.code(201).send(toNoteItem(created));
    });

    app.patch<{ Params: { id: string } }>(
      '/api/notes/:id',
      { preHandler: [requireAuth] },
      async (request, reply) => {
        const body = parseWithSchema(updateNoteSchema, request.body, reply);
        if (!body) return;

        const [existing] = await db
          .select()
          .from(notes)
          .where(and(eq(notes.id, request.params.id), eq(notes.userId, request.userId)));

        if (!existing) {
          return reply.code(404).send({ error: 'NotFound', message: '笔记不存在' });
        }

        const [updated] = await db
          .update(notes)
          .set({
            title: body.title ?? existing.title,
            content: body.content ?? existing.content,
            folder: body.folder ?? existing.folder,
            tags: body.tags ?? existing.tags,
            pinned: body.pinned ?? existing.pinned,
            updatedAt: new Date(),
          })
          .where(and(eq(notes.id, request.params.id), eq(notes.userId, request.userId)))
          .returning();

        return toNoteItem(updated);
      },
    );

    app.delete<{ Params: { id: string } }>(
      '/api/notes/:id',
      { preHandler: [requireAuth] },
      async (request, reply) => {
        const deleted = await db
          .delete(notes)
          .where(and(eq(notes.id, request.params.id), eq(notes.userId, request.userId)))
          .returning({ id: notes.id });

        if (deleted.length === 0) {
          return reply.code(404).send({ error: 'NotFound', message: '笔记不存在' });
        }
        return { ok: true, id: request.params.id };
      },
    );
  };
}
