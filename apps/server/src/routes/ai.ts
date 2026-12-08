import { randomUUID } from 'node:crypto';
import {
  aiChatRequestSchema,
  createConversationSchema,
  updateAiConfigSchema,
} from '@bentodesk/shared';
import { and, asc, desc, eq, gte, lte, ne } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import type { AppDb } from '../db/index.js';
import { toAiConfigView, toAiConversation, toAiMessage } from '../db/mappers.js';
import {
  aiConfigs,
  aiConversations,
  aiMessages,
  calendarEvents,
  tasks,
} from '../db/schema.js';
import type { ServerEnv } from '../env.js';
import { requireAuth } from '../utils/auth.js';
import { decryptSecret, encryptSecret, maskSecretPreview } from '../utils/crypto.js';
import { parseWithSchema } from '../utils/http.js';

async function getOrCreateAiConfig(db: AppDb, userId: string) {
  const [existing] = await db.select().from(aiConfigs).where(eq(aiConfigs.userId, userId));
  if (existing) return existing;

  const [created] = await db
    .insert(aiConfigs)
    .values({
      userId,
      baseUrl: 'https://api.openai.com/v1',
      apiKeyEncrypted: '',
      apiKeyPreview: null,
      model: 'gpt-4o-mini',
      systemPrompt: 'You are Kairo AI, a concise and helpful personal workbench assistant.',
      temperature: 0.7,
      updatedAt: new Date(),
    })
    .returning();
  return created;
}

async function buildWorkbenchContextPrompt(db: AppDb, userId: string): Promise<string> {
  const openTasks = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.userId, userId), ne(tasks.status, 'done')))
    .limit(20);

  const now = new Date();
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  const todayEvents = await db
    .select()
    .from(calendarEvents)
    .where(
      and(
        eq(calendarEvents.userId, userId),
        gte(calendarEvents.endAt, dayStart),
        lte(calendarEvents.startAt, dayEnd),
      ),
    )
    .orderBy(asc(calendarEvents.startAt));

  const taskLines =
    openTasks.length > 0
      ? openTasks
          .map((t) => `- [${t.priority}] ${t.title}${t.dueDate ? ` (截止: ${t.dueDate.toISOString()})` : ''}`)
          .join('\n')
      : '- 暂无未完成待办';

  const eventLines =
    todayEvents.length > 0
      ? todayEvents
          .map(
            (e) =>
              `- ${e.startAt.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })} ~ ${e.endAt.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}: ${e.title}`,
          )
          .join('\n')
      : '- 今日暂无日程';

  return `\n\n[当前工作台上下文 (${now.toISOString()})]\n未完成任务:\n${taskLines}\n\n今日日程:\n${eventLines}`;
}

export function aiRoutes(db: AppDb, env: ServerEnv): FastifyPluginAsync {
  return async (app) => {
    app.get('/api/ai/config', { preHandler: [requireAuth] }, async (request) => {
      const config = await getOrCreateAiConfig(db, request.userId);
      return toAiConfigView(config);
    });

    app.put('/api/ai/config', { preHandler: [requireAuth] }, async (request, reply) => {
      const body = parseWithSchema(updateAiConfigSchema, request.body, reply);
      if (!body) return;

      const existing = await getOrCreateAiConfig(db, request.userId);
      let apiKeyEncrypted = existing.apiKeyEncrypted;
      let apiKeyPreview = existing.apiKeyPreview;

      if (body.apiKey !== undefined && body.apiKey.trim().length > 0) {
        const trimmedKey = body.apiKey.trim();
        apiKeyEncrypted = encryptSecret(trimmedKey, env.ENCRYPTION_KEY);
        apiKeyPreview = maskSecretPreview(trimmedKey);
      }

      const [updated] = await db
        .update(aiConfigs)
        .set({
          baseUrl: body.baseUrl.replace(/\/+$/, ''),
          apiKeyEncrypted,
          apiKeyPreview,
          model: body.model,
          systemPrompt: body.systemPrompt,
          temperature: body.temperature,
          updatedAt: new Date(),
        })
        .where(eq(aiConfigs.userId, request.userId))
        .returning();

      return toAiConfigView(updated);
    });

    app.get('/api/ai/conversations', { preHandler: [requireAuth] }, async (request) => {
      const rows = await db
        .select()
        .from(aiConversations)
        .where(eq(aiConversations.userId, request.userId))
        .orderBy(desc(aiConversations.updatedAt));
      return rows.map(toAiConversation);
    });

    app.post('/api/ai/conversations', { preHandler: [requireAuth] }, async (request, reply) => {
      const body = parseWithSchema(createConversationSchema, request.body ?? {}, reply);
      if (!body) return;

      const now = new Date();
      const [created] = await db
        .insert(aiConversations)
        .values({
          id: randomUUID(),
          userId: request.userId,
          title: body.title,
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      return reply.code(201).send(toAiConversation(created));
    });

    app.get<{ Params: { id: string } }>(
      '/api/ai/conversations/:id/messages',
      { preHandler: [requireAuth] },
      async (request, reply) => {
        const [conv] = await db
          .select()
          .from(aiConversations)
          .where(and(eq(aiConversations.id, request.params.id), eq(aiConversations.userId, request.userId)));

        if (!conv) {
          return reply.code(404).send({ error: 'NotFound', message: '会话不存在' });
        }

        const rows = await db
          .select()
          .from(aiMessages)
          .where(eq(aiMessages.conversationId, conv.id))
          .orderBy(asc(aiMessages.createdAt));

        return rows.map(toAiMessage);
      },
    );

    app.delete<{ Params: { id: string } }>(
      '/api/ai/conversations/:id',
      { preHandler: [requireAuth] },
      async (request, reply) => {
        const deleted = await db
          .delete(aiConversations)
          .where(and(eq(aiConversations.id, request.params.id), eq(aiConversations.userId, request.userId)))
          .returning({ id: aiConversations.id });

        if (deleted.length === 0) {
          return reply.code(404).send({ error: 'NotFound', message: '会话不存在' });
        }
        return { ok: true, id: request.params.id };
      },
    );

    app.post('/api/ai/chat', { preHandler: [requireAuth] }, async (request, reply) => {
      const body = parseWithSchema(aiChatRequestSchema, request.body, reply);
      if (!body) return;

      const config = await getOrCreateAiConfig(db, request.userId);
      const isLocalEndpoint =
        config.baseUrl.includes('localhost') ||
        config.baseUrl.includes('127.0.0.1') ||
        config.baseUrl.includes('ollama');

      let apiKey = '';
      if (config.apiKeyEncrypted) {
        try {
          apiKey = decryptSecret(config.apiKeyEncrypted, env.ENCRYPTION_KEY);
        } catch {
          return reply.code(500).send({
            error: 'AiConfigError',
            message: 'API Key 解密失败，请在设置中重新保存 API Key',
          });
        }
      } else if (!isLocalEndpoint) {
        return reply.code(400).send({
          error: 'AiNotConfigured',
          message: '请先在设置页填写 AI API Key',
        });
      }

      let conversationId = body.conversationId;
      const now = new Date();
      if (conversationId) {
        const [conv] = await db
          .select()
          .from(aiConversations)
          .where(and(eq(aiConversations.id, conversationId), eq(aiConversations.userId, request.userId)));
        if (!conv) {
          return reply.code(404).send({ error: 'NotFound', message: '会话不存在' });
        }
      } else {
        conversationId = randomUUID();
        const title = body.message.slice(0, 28) || '新对话';
        await db.insert(aiConversations).values({
          id: conversationId,
          userId: request.userId,
          title,
          createdAt: now,
          updatedAt: now,
        });
      }

      const historyRows = await db
        .select()
        .from(aiMessages)
        .where(eq(aiMessages.conversationId, conversationId))
        .orderBy(asc(aiMessages.createdAt));

      const userMessageId = randomUUID();
      await db.insert(aiMessages).values({
        id: userMessageId,
        conversationId,
        userId: request.userId,
        role: 'user',
        content: body.message,
        createdAt: now,
      });

      let systemContent = config.systemPrompt;
      if (body.includeWorkbenchContext) {
        systemContent += await buildWorkbenchContextPrompt(db, request.userId);
      }

      const upstreamMessages = [
        ...(systemContent.trim() ? [{ role: 'system', content: systemContent }] : []),
        ...historyRows.slice(-20).map((m) => ({ role: m.role, content: m.content })),
        { role: 'user', content: body.message },
      ];

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (apiKey) {
        headers.Authorization = `Bearer ${apiKey}`;
      }

      const endpoint = `${config.baseUrl.replace(/\/+$/, '')}/chat/completions`;
      let upstreamRes: Response;
      try {
        upstreamRes = await fetch(endpoint, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model: config.model,
            messages: upstreamMessages,
            temperature: config.temperature,
            stream: true,
          }),
        });
      } catch (error) {
        return reply.code(502).send({
          error: 'UpstreamNetworkError',
          message: error instanceof Error ? error.message : '无法连接到 AI 服务端点',
        });
      }

      if (!upstreamRes.ok) {
        const errorText = await upstreamRes.text();
        return reply.code(upstreamRes.status).send({
          error: 'UpstreamError',
          message: errorText || `AI 服务返回错误 (${upstreamRes.status})`,
        });
      }

      reply.raw.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      });

      const writeEvent = (payload: Record<string, unknown>) => {
        reply.raw.write(`data: ${JSON.stringify(payload)}\n\n`);
      };

      writeEvent({ type: 'meta', conversationId });

      let assistantContent = '';
      const contentType = upstreamRes.headers.get('content-type') ?? '';

      try {
        if (contentType.includes('application/json')) {
          const json = (await upstreamRes.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const fullText = json.choices?.[0]?.message?.content ?? '';
          assistantContent = fullText;
          if (fullText) {
            writeEvent({ type: 'delta', content: fullText });
          }
        } else if (upstreamRes.body) {
          const reader = upstreamRes.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() ?? '';

            for (const rawLine of lines) {
              const line = rawLine.trim();
              if (!line.startsWith('data:')) continue;
              const data = line.slice(5).trim();
              if (!data || data === '[DONE]') continue;

              try {
                const parsed = JSON.parse(data) as {
                  choices?: Array<{ delta?: { content?: string } }>;
                };
                const delta = parsed.choices?.[0]?.delta?.content;
                if (delta) {
                  assistantContent += delta;
                  writeEvent({ type: 'delta', content: delta });
                }
              } catch {
                // Ignore partial/keepalive JSON lines
              }
            }
          }
        }
      } catch (error) {
        writeEvent({
          type: 'error',
          message: error instanceof Error ? error.message : '流式读取中断',
        });
      }

      const finalText = assistantContent || '（模型未返回内容）';
      const assistantMessageId = randomUUID();
      const finishedAt = new Date();

      await db.insert(aiMessages).values({
        id: assistantMessageId,
        conversationId,
        userId: request.userId,
        role: 'assistant',
        content: finalText,
        createdAt: finishedAt,
      });

      await db
        .update(aiConversations)
        .set({ updatedAt: finishedAt })
        .where(eq(aiConversations.id, conversationId));

      writeEvent({
        type: 'done',
        conversationId,
        messageId: assistantMessageId,
      });
      reply.raw.end();
      return reply;
    });
  };
}
