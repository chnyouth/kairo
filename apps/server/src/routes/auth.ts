import { randomUUID } from 'node:crypto';
import {
  DEFAULT_BACKGROUND_CONFIG,
  DEFAULT_BENTO_LAYOUTS,
  DEFAULT_HIDDEN_WIDGETS,
  loginAuthSchema,
  setupAuthSchema,
} from '@bentodesk/shared';
import { count, eq } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import type { AppDb } from '../db/index.js';
import { toUserProfile } from '../db/mappers.js';
import {
  aiConfigs,
  notes,
  shortcuts,
  tasks,
  userPreferences,
  users,
} from '../db/schema.js';
import type { ServerEnv } from '../env.js';
import { requireAuth } from '../utils/auth.js';
import { hashPassword, verifyPassword } from '../utils/crypto.js';
import { parseWithSchema } from '../utils/http.js';

async function seedStarterData(db: AppDb, userId: string): Promise<void> {
  const now = new Date();
  await db.insert(userPreferences).values({
    userId,
    theme: 'light',
    bentoLayout: DEFAULT_BENTO_LAYOUTS,
    hiddenWidgets: DEFAULT_HIDDEN_WIDGETS,
    background: DEFAULT_BACKGROUND_CONFIG,
    updatedAt: now,
  });

  await db.insert(aiConfigs).values({
    userId,
    baseUrl: 'https://api.openai.com/v1',
    apiKeyEncrypted: '',
    apiKeyPreview: null,
    model: 'gpt-4o-mini',
    systemPrompt: 'You are Kairo AI, a concise and helpful personal workbench assistant.',
    temperature: 0.7,
    updatedAt: now,
  });

  await db.insert(tasks).values([
    {
      id: randomUUID(),
      userId,
      title: '熟悉 Kairo 今日总览与 S/M/L 小组件货架',
      description: '上方固定展示今日待办与今日日程，下方小组件支持整理顺序与 S/M/L 标准尺寸切换，右下角可随时展开悬浮音乐播放器。',
      status: 'todo',
      priority: 'high',
      tags: ['入门'],
      sortOrder: 0,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: randomUUID(),
      userId,
      title: '在设置页配置 OpenAI 兼容模型与 Docker 同步地址',
      description: '支持 OpenAI / DeepSeek / Gemini / 本地 Ollama。',
      status: 'todo',
      priority: 'medium',
      tags: ['配置'],
      sortOrder: 1,
      createdAt: now,
      updatedAt: now,
    },
  ]);

  await db.insert(notes).values({
    id: randomUUID(),
    userId,
    title: '欢迎使用 Kairo 工作台',
    content: [
      '# 个人工作台快速指引',
      '',
      '- **⌘K / Ctrl+K**：打开全局命令面板，快速搜索任务、笔记或启动常用工具',
      '- **自由 Bento 布局**：右上角切换编辑布局，随时拖拽调整卡片大小',
      '- **跨平台兼容**：支持 macOS 与 Windows 原生标题栏与快捷命令',
    ].join('\n'),
    folder: 'Inbox',
    tags: ['指南'],
    pinned: true,
    createdAt: now,
    updatedAt: now,
  });

  await db.insert(shortcuts).values([
    {
      id: randomUUID(),
      userId,
      title: 'GitHub',
      type: 'url',
      target: 'https://github.com',
      args: [],
      category: 'Dev',
      icon: 'Code2',
      platform: 'all',
      pinned: true,
      sortOrder: 0,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: randomUUID(),
      userId,
      title: '打开终端 (macOS)',
      type: 'app',
      target: '/System/Applications/Utilities/Terminal.app',
      args: [],
      category: 'System',
      icon: 'Terminal',
      platform: 'darwin',
      pinned: true,
      sortOrder: 1,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: randomUUID(),
      userId,
      title: '查看 Node 版本',
      type: 'command',
      target: 'node -v',
      args: [],
      category: 'CLI',
      icon: 'Terminal',
      platform: 'all',
      pinned: true,
      sortOrder: 2,
      createdAt: now,
      updatedAt: now,
    },
  ]);
}

export function authRoutes(db: AppDb, env: ServerEnv): FastifyPluginAsync {
  return async (app) => {
    app.get('/api/auth/status', async () => {
      const [{ value }] = await db.select({ value: count() }).from(users);
      return {
        initialized: Number(value) > 0,
        allowRegistration: env.ALLOW_REGISTRATION,
      };
    });

    app.post('/api/auth/setup', async (request, reply) => {
      const body = parseWithSchema(setupAuthSchema, request.body, reply);
      if (!body) return;

      const [{ value }] = await db.select({ value: count() }).from(users);
      const userCount = Number(value);

      if (userCount > 0 && !env.ALLOW_REGISTRATION) {
        return reply.code(403).send({
          error: 'RegistrationDisabled',
          message: '工作台已初始化且未开启多用户注册',
        });
      }

      const email = body.email.toLowerCase();
      const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
      if (existing.length > 0) {
        return reply.code(409).send({
          error: 'EmailExists',
          message: '该邮箱已注册',
        });
      }

      const now = new Date();
      const userId = randomUUID();
      const [created] = await db
        .insert(users)
        .values({
          id: userId,
          email,
          name: body.name,
          passwordHash: hashPassword(body.password),
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      await seedStarterData(db, userId);

      const token = app.jwt.sign({ sub: created.id, email: created.email }, { expiresIn: '30d' });
      return reply.code(201).send({
        token,
        user: toUserProfile(created),
      });
    });

    app.post('/api/auth/login', async (request, reply) => {
      const body = parseWithSchema(loginAuthSchema, request.body, reply);
      if (!body) return;

      const email = body.email.toLowerCase();
      const [user] = await db.select().from(users).where(eq(users.email, email));
      if (!user || !verifyPassword(body.password, user.passwordHash)) {
        return reply.code(401).send({
          error: 'InvalidCredentials',
          message: '邮箱或密码错误',
        });
      }

      const token = app.jwt.sign({ sub: user.id, email: user.email }, { expiresIn: '30d' });
      return {
        token,
        user: toUserProfile(user),
      };
    });

    app.get('/api/auth/me', { preHandler: [requireAuth] }, async (request, reply) => {
      const [user] = await db.select().from(users).where(eq(users.id, request.userId));
      if (!user) {
        return reply.code(404).send({ error: 'NotFound', message: '用户不存在' });
      }
      return toUserProfile(user);
    });
  };
}
