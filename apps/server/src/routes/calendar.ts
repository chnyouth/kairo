import { randomUUID } from 'node:crypto';
import {
  createEventSchema,
  createFocusSessionSchema,
  type FocusStats,
  updateEventSchema,
} from '@bentodesk/shared';
import { and, asc, desc, eq, gte, lte } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import type { AppDb } from '../db/index.js';
import { toCalendarEvent, toFocusSession } from '../db/mappers.js';
import { calendarEvents, focusSessions } from '../db/schema.js';
import { requireAuth } from '../utils/auth.js';
import { parseWithSchema } from '../utils/http.js';

function computeFocusStats(rows: Array<typeof focusSessions.$inferSelect>): FocusStats {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dayOfWeek = now.getDay();
  const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  const startOfWeek = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - diffToMonday,
  );

  let todayMinutes = 0;
  let todayCount = 0;
  let weekMinutes = 0;
  let weekCount = 0;

  for (const row of rows) {
    if (!row.completed || row.mode !== 'focus') continue;
    if (row.endedAt >= startOfWeek) {
      weekMinutes += row.durationMinutes;
      weekCount += 1;
    }
    if (row.endedAt >= startOfToday) {
      todayMinutes += row.durationMinutes;
      todayCount += 1;
    }
  }

  return { todayMinutes, todayCount, weekMinutes, weekCount };
}

export function calendarRoutes(db: AppDb): FastifyPluginAsync {
  return async (app) => {
    app.get<{ Querystring: { from?: string; to?: string } }>(
      '/api/events',
      { preHandler: [requireAuth] },
      async (request) => {
        const conditions = [eq(calendarEvents.userId, request.userId)];
        if (request.query.from) {
          const fromDate = new Date(request.query.from);
          if (!Number.isNaN(fromDate.getTime())) {
            conditions.push(gte(calendarEvents.endAt, fromDate));
          }
        }
        if (request.query.to) {
          const toDate = new Date(request.query.to);
          if (!Number.isNaN(toDate.getTime())) {
            conditions.push(lte(calendarEvents.startAt, toDate));
          }
        }

        const rows = await db
          .select()
          .from(calendarEvents)
          .where(and(...conditions))
          .orderBy(asc(calendarEvents.startAt));

        return rows.map(toCalendarEvent);
      },
    );

    app.post('/api/events', { preHandler: [requireAuth] }, async (request, reply) => {
      const body = parseWithSchema(createEventSchema, request.body, reply);
      if (!body) return;

      const startAt = new Date(body.startAt);
      const endAt = new Date(body.endAt);
      if (endAt < startAt) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: '结束时间不能早于开始时间',
        });
      }

      const now = new Date();
      const [created] = await db
        .insert(calendarEvents)
        .values({
          id: randomUUID(),
          userId: request.userId,
          title: body.title,
          description: body.description,
          startAt,
          endAt,
          allDay: body.allDay,
          color: body.color,
          location: body.location,
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      return reply.code(201).send(toCalendarEvent(created));
    });

    app.patch<{ Params: { id: string } }>(
      '/api/events/:id',
      { preHandler: [requireAuth] },
      async (request, reply) => {
        const body = parseWithSchema(updateEventSchema, request.body, reply);
        if (!body) return;

        const [existing] = await db
          .select()
          .from(calendarEvents)
          .where(and(eq(calendarEvents.id, request.params.id), eq(calendarEvents.userId, request.userId)));

        if (!existing) {
          return reply.code(404).send({ error: 'NotFound', message: '日程不存在' });
        }

        const startAt = body.startAt ? new Date(body.startAt) : existing.startAt;
        const endAt = body.endAt ? new Date(body.endAt) : existing.endAt;
        if (endAt < startAt) {
          return reply.code(400).send({
            error: 'ValidationError',
            message: '结束时间不能早于开始时间',
          });
        }

        const [updated] = await db
          .update(calendarEvents)
          .set({
            title: body.title ?? existing.title,
            description: body.description ?? existing.description,
            startAt,
            endAt,
            allDay: body.allDay ?? existing.allDay,
            color: body.color ?? existing.color,
            location: body.location ?? existing.location,
            updatedAt: new Date(),
          })
          .where(and(eq(calendarEvents.id, request.params.id), eq(calendarEvents.userId, request.userId)))
          .returning();

        return toCalendarEvent(updated);
      },
    );

    app.delete<{ Params: { id: string } }>(
      '/api/events/:id',
      { preHandler: [requireAuth] },
      async (request, reply) => {
        const deleted = await db
          .delete(calendarEvents)
          .where(and(eq(calendarEvents.id, request.params.id), eq(calendarEvents.userId, request.userId)))
          .returning({ id: calendarEvents.id });

        if (deleted.length === 0) {
          return reply.code(404).send({ error: 'NotFound', message: '日程不存在' });
        }
        return { ok: true, id: request.params.id };
      },
    );

    app.get('/api/focus-sessions', { preHandler: [requireAuth] }, async (request) => {
      const rows = await db
        .select()
        .from(focusSessions)
        .where(eq(focusSessions.userId, request.userId))
        .orderBy(desc(focusSessions.endedAt))
        .limit(200);

      return {
        sessions: rows.map(toFocusSession),
        stats: computeFocusStats(rows),
      };
    });

    app.post('/api/focus-sessions', { preHandler: [requireAuth] }, async (request, reply) => {
      const body = parseWithSchema(createFocusSessionSchema, request.body, reply);
      if (!body) return;

      const [created] = await db
        .insert(focusSessions)
        .values({
          id: randomUUID(),
          userId: request.userId,
          taskId: body.taskId,
          mode: body.mode,
          durationMinutes: body.durationMinutes,
          completed: body.completed,
          startedAt: new Date(body.startedAt),
          endedAt: new Date(body.endedAt),
        })
        .returning();

      return reply.code(201).send(toFocusSession(created));
    });
  };
}
