import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp, type BuiltServer } from '../app.js';
import { loadEnv } from '../env.js';

describe('BentoDesk Server API', () => {
  let server: BuiltServer;
  let token = '';

  beforeAll(async () => {
    server = await buildApp({
      NODE_ENV: 'test',
      DATABASE_URL: 'pglite://memory',
      JWT_SECRET: 'test-jwt-secret-key-at-least-32-chars',
      ENCRYPTION_KEY: 'test-encryption-key-at-least-32-chars',
      ALLOW_REGISTRATION: 'false',
    });
  });

  afterAll(async () => {
    await server.app.close();
  });

  it('responds to health check', async () => {
    const res = await server.app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.ok).toBe(true);
    expect(body.db).toBe('pglite');
  });

  it('allows CORS preflight for PATCH, DELETE and PUT methods', async () => {
    for (const reqMethod of ['PATCH', 'DELETE', 'PUT']) {
      const res = await server.app.inject({
        method: 'OPTIONS',
        url: '/api/tasks/test-id',
        headers: {
          origin: 'http://localhost:5173',
          'access-control-request-method': reqMethod,
          'access-control-request-headers': 'content-type,authorization',
        },
      });
      expect(res.statusCode).toBe(204);
      const allowMethods = String(res.headers['access-control-allow-methods'] ?? '');
      expect(allowMethods).toContain(reqMethod);
    }
  });

  it('blocks protected endpoints without JWT', async () => {
    const res = await server.app.inject({ method: 'GET', url: '/api/tasks' });
    expect(res.statusCode).toBe(401);
  });

  it('handles setup, blocks second setup, and allows login', async () => {
    const statusBefore = await server.app.inject({ method: 'GET', url: '/api/auth/status' });
    expect(statusBefore.statusCode).toBe(200);
    expect(statusBefore.json()).toEqual({ initialized: false, allowRegistration: false });

    const setupRes = await server.app.inject({
      method: 'POST',
      url: '/api/auth/setup',
      payload: {
        email: 'owner@bentodesk.local',
        name: 'Lemon',
        password: 'password123',
      },
    });
    expect(setupRes.statusCode).toBe(201);
    const setupBody = setupRes.json();
    expect(setupBody.token).toBeTruthy();
    expect(setupBody.user.email).toBe('owner@bentodesk.local');
    token = setupBody.token;

    const statusAfter = await server.app.inject({ method: 'GET', url: '/api/auth/status' });
    expect(statusAfter.json().initialized).toBe(true);

    const secondSetup = await server.app.inject({
      method: 'POST',
      url: '/api/auth/setup',
      payload: {
        email: 'other@bentodesk.local',
        name: 'Other',
        password: 'password123',
      },
    });
    expect(secondSetup.statusCode).toBe(403);

    const loginRes = await server.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: {
        email: 'owner@bentodesk.local',
        password: 'password123',
      },
    });
    expect(loginRes.statusCode).toBe(200);
    expect(loginRes.json().token).toBeTruthy();

    const meRes = await server.app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(meRes.statusCode).toBe(200);
    expect(meRes.json().name).toBe('Lemon');
  });

  it('reads and updates Bento layout preferences', async () => {
    const headers = { Authorization: `Bearer ${token}` };
    const getRes = await server.app.inject({ method: 'GET', url: '/api/layout', headers });
    expect(getRes.statusCode).toBe(200);
    const current = getRes.json();
    expect(current.theme).toBe('light');
    expect(current.bentoLayout.lg.length).toBe(7);
    expect(current.background.type).toBe('preset');
    expect(current.background.presetId).toBe('silver');

    const putRes = await server.app.inject({
      method: 'PUT',
      url: '/api/layout',
      headers,
      payload: {
        theme: 'dark',
        hiddenWidgets: ['ai'],
        background: {
          type: 'solid',
          presetId: 'tahoe',
          solidColor: '#1e293b',
          imageUrl: '',
          blur: 8,
          dim: 25,
        },
      },
    });
    expect(putRes.statusCode).toBe(200);
    expect(putRes.json().theme).toBe('dark');
    expect(putRes.json().hiddenWidgets).toEqual(['ai']);
    expect(putRes.json().background).toEqual({
      type: 'solid',
      presetId: 'tahoe',
      solidColor: '#1e293b',
      imageUrl: '',
      blur: 8,
      dim: 25,
    });
  });

  it('performs full CRUD for tasks, notes, events, focus sessions, and shortcuts', async () => {
    const headers = { Authorization: `Bearer ${token}` };

    // Tasks
    const createTask = await server.app.inject({
      method: 'POST',
      url: '/api/tasks',
      headers,
      payload: { title: '完成 Docker 配置', priority: 'urgent', tags: ['backend'] },
    });
    expect(createTask.statusCode).toBe(201);
    const taskId = createTask.json().id as string;

    const patchTask = await server.app.inject({
      method: 'PATCH',
      url: `/api/tasks/${taskId}`,
      headers,
      payload: { status: 'done' },
    });
    expect(patchTask.statusCode).toBe(200);
    expect(patchTask.json().status).toBe('done');
    expect(patchTask.json().completedAt).toBeTruthy();

    // Notes
    const createNote = await server.app.inject({
      method: 'POST',
      url: '/api/notes',
      headers,
      payload: { title: '架构笔记', content: '# BentoDesk', folder: 'Work', pinned: true },
    });
    expect(createNote.statusCode).toBe(201);
    const noteId = createNote.json().id as string;

    const searchNotes = await server.app.inject({
      method: 'GET',
      url: '/api/notes?q=架构',
      headers,
    });
    expect(searchNotes.statusCode).toBe(200);
    expect(searchNotes.json().some((n: { id: string }) => n.id === noteId)).toBe(true);

    // Events & Focus
    const now = new Date();
    const later = new Date(now.getTime() + 60 * 60 * 1000);
    const createEvent = await server.app.inject({
      method: 'POST',
      url: '/api/events',
      headers,
      payload: {
        title: '设计评审',
        startAt: now.toISOString(),
        endAt: later.toISOString(),
      },
    });
    expect(createEvent.statusCode).toBe(201);
    const eventId = createEvent.json().id as string;

    const createFocus = await server.app.inject({
      method: 'POST',
      url: '/api/focus-sessions',
      headers,
      payload: {
        taskId,
        mode: 'focus',
        durationMinutes: 25,
        completed: true,
        startedAt: now.toISOString(),
        endedAt: later.toISOString(),
      },
    });
    expect(createFocus.statusCode).toBe(201);

    const focusList = await server.app.inject({
      method: 'GET',
      url: '/api/focus-sessions',
      headers,
    });
    expect(focusList.statusCode).toBe(200);
    expect(focusList.json().stats.todayMinutes).toBe(25);
    expect(focusList.json().stats.todayCount).toBe(1);

    // Shortcuts
    const createShortcut = await server.app.inject({
      method: 'POST',
      url: '/api/shortcuts',
      headers,
      payload: {
        title: 'Linear',
        type: 'url',
        target: 'https://linear.app',
        platform: 'all',
      },
    });
    expect(createShortcut.statusCode).toBe(201);
    const shortcutId = createShortcut.json().id as string;

    // Cleanups
    expect((await server.app.inject({ method: 'DELETE', url: `/api/tasks/${taskId}`, headers })).statusCode).toBe(200);
    expect((await server.app.inject({ method: 'DELETE', url: `/api/notes/${noteId}`, headers })).statusCode).toBe(200);
    expect((await server.app.inject({ method: 'DELETE', url: `/api/events/${eventId}`, headers })).statusCode).toBe(200);
    expect((await server.app.inject({ method: 'DELETE', url: `/api/shortcuts/${shortcutId}`, headers })).statusCode).toBe(200);
  });

  it('encrypts AI API key without leaking plaintext and manages conversations', async () => {
    const headers = { Authorization: `Bearer ${token}` };

    const updateAi = await server.app.inject({
      method: 'PUT',
      url: '/api/ai/config',
      headers,
      payload: {
        baseUrl: 'https://api.deepseek.com/v1/',
        apiKey: 'sk-secret-demo-key-9988',
        model: 'deepseek-chat',
        temperature: 0.5,
      },
    });
    expect(updateAi.statusCode).toBe(200);
    const aiView = updateAi.json();
    expect(aiView.baseUrl).toBe('https://api.deepseek.com/v1');
    expect(aiView.hasApiKey).toBe(true);
    expect(aiView.apiKeyPreview).toBe('sk-s••••9988');
    expect(JSON.stringify(aiView)).not.toContain('sk-secret-demo-key-9988');

    // Update model without resending apiKey preserves existing key
    const updateModelOnly = await server.app.inject({
      method: 'PUT',
      url: '/api/ai/config',
      headers,
      payload: {
        baseUrl: 'https://api.deepseek.com/v1',
        apiKey: '',
        model: 'deepseek-reasoner',
        temperature: 0.4,
      },
    });
    expect(updateModelOnly.statusCode).toBe(200);
    expect(updateModelOnly.json().hasApiKey).toBe(true);
    expect(updateModelOnly.json().apiKeyPreview).toBe('sk-s••••9988');

    const convRes = await server.app.inject({
      method: 'POST',
      url: '/api/ai/conversations',
      headers,
      payload: { title: '测试会话' },
    });
    expect(convRes.statusCode).toBe(201);
    const convId = convRes.json().id as string;

    const listConv = await server.app.inject({
      method: 'GET',
      url: '/api/ai/conversations',
      headers,
    });
    expect(listConv.statusCode).toBe(200);
    expect(listConv.json().some((c: { id: string }) => c.id === convId)).toBe(true);

    const delConv = await server.app.inject({
      method: 'DELETE',
      url: `/api/ai/conversations/${convId}`,
      headers,
    });
    expect(delConv.statusCode).toBe(200);
  });

  it('auto-generates and persists JWT_SECRET and ENCRYPTION_KEY across restarts', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'bentodesk-env-'));
    try {
      const first = loadEnv({
        NODE_ENV: 'production',
        DATA_DIR: tempDir,
        JWT_SECRET: '',
        ENCRYPTION_KEY: '',
        DATABASE_URL: '',
      });

      expect(first.JWT_SECRET).toMatch(/^[0-9a-f]{64}$/);
      expect(first.ENCRYPTION_KEY).toMatch(/^[0-9a-f]{64}$/);
      expect(first.DATABASE_URL).toBe(`pglite://${join(tempDir, 'bentodesk-pg')}`);
      expect(existsSync(join(tempDir, '.secrets.json'))).toBe(true);

      const second = loadEnv({
        NODE_ENV: 'production',
        DATA_DIR: tempDir,
        JWT_SECRET: '',
        ENCRYPTION_KEY: '',
        DATABASE_URL: '',
      });

      expect(second.JWT_SECRET).toBe(first.JWT_SECRET);
      expect(second.ENCRYPTION_KEY).toBe(first.ENCRYPTION_KEY);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
