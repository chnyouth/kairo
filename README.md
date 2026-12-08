# Kairo — 跨平台个人工作台

基于 **Electron + React + TypeScript**（桌面端）与 **Fastify + PostgreSQL / PGlite**（可 Docker 部署后端）构建的高信息密度 **Bento 卡片个人工作台**。优先适配 macOS（`hiddenInset` 标题栏、`⌘` 快捷键与圆角质感），同时完整兼容 Windows（`titleBarOverlay`、跨平台路径与命令启动器、`electron-builder` 双平台打包）。

---

## 目录结构

```text
.
├── packages/
│   └── shared/             # @bentodesk/shared：共享领域类型、Bento 默认布局与 Zod 校验
├── apps/
│   ├── server/             # @bentodesk/server：Fastify REST + SSE 服务、Drizzle ORM、Dockerfile
│   └── desktop/            # @bentodesk/desktop：Electron 主进程 + Preload + React Bento 工作台
├── .github/workflows/
│   └── docker-publish.yml      # GitHub Actions 自动构建并推送 GHCR 多架构镜像
├── deploy/
│   └── docker-compose.yml      # 零源码服务器部署编排（直接拉取预构建镜像）
├── docker-compose.yml          # 零配置源码构建一键启动（内置持久化 PGlite + 自动生成密钥）
├── docker-compose.postgres.yml # 可选：独立 PostgreSQL 16 + Server 编排
└── .env.example                # 可选环境变量说明
```

## 核心功能（Phase 1 MVP）

1. **高信息密度 Bento 自由工作台**：基于 `react-grid-layout` 的 12 列自由拖拽与缩放画布，支持卡片显隐、重置默认布局与深色/浅色主题同步。
2. **待办任务**：快速添加、优先级色标、状态流转（待办 / 进行中 / 完成）与详情面板。
3. **速记与 Markdown 文档**：Inbox 闪念速记、文件夹分类、置顶与双栏 Markdown 实时预览编辑。
4. **日程与专注番茄钟**：月历与每日日程时间线、25/5/15 分钟番茄倒计时（支持关联任务与原生桌面通知），自动汇总今日与本周专注统计。
5. **快捷入口启动器**：统一管理 URL 书签、本地应用与常用 Shell 命令，支持按 `all / darwin / win32` 标记系统兼容，配合 `⌘K / Ctrl+K` 全局命令面板一键呼出。
6. **AI 助手（OpenAI 兼容协议）**：支持配置任意 Base URL / API Key（AES-256-GCM 加密落库）/ Model / System Prompt（适配 OpenAI、DeepSeek、Gemini、本地 Ollama 等），支持流式 SSE 回答与一键注入今日待办/日程上下文。

---

## 本地开发（免 Docker 快速启动）

本机未安装 Docker 或 PostgreSQL 时，后端默认使用嵌入式 WASM PostgreSQL（`@electric-sql/pglite`），数据保存在 `apps/server/data/bentodesk-pg`。

```bash
# 1. 安装依赖
pnpm install

# 2. 启动后端服务（默认监听 http://localhost:3100）
pnpm dev:server

# 3. 另开终端启动 Electron 桌面客户端
pnpm dev:desktop
```

## Docker 部署（零配置，无需部署数据库或编写 `.env`）

默认内置持久化 PGlite 数据库，并在首次启动时自动生成并持久化 `JWT_SECRET` 与 `ENCRYPTION_KEY`，所有数据统一保存在 `kairo_data` Docker 卷中。

### 方式一：拉取预构建镜像一键部署（推荐，服务器无需下载源码）

#### 方式 1A：SSH 一行命令安装（带下载与就绪进度条）

```bash
curl -fsSL https://raw.githubusercontent.com/chnyouth/kairo/main/deploy/install.sh | bash
```

> 可通过环境变量自定义端口或目录：`KAIRO_PORT=8080 KAIRO_DIR=/opt/kairo curl -fsSL https://raw.githubusercontent.com/chnyouth/kairo/main/deploy/install.sh | bash`

#### 方式 1B：NAS Docker 面板粘贴 Compose 启动

1. 将代码推送到 GitHub（`main` / `master` 分支或 `v*` 标签），`.github/workflows/docker-publish.yml` 会自动构建 `linux/amd64` 与 `linux/arm64` 双架构镜像并同时发布至：
   - **Docker Hub**：`lemonli77/kairo-server:latest`（默认公开，NAS / 服务器可直接拉取）
   - **GHCR（GitHub Container Registry 备用镜像）**：`ghcr.io/chnyouth/kairo-server:latest`
2. 直接将 [deploy/docker-compose.yml](deploy/docker-compose.yml) 复制到 NAS / 服务器并启动：

```bash
docker compose up -d

# 查看健康状态
curl http://localhost:3100/api/health

# 后续升级只需拉取最新镜像并重启
docker compose pull && docker compose up -d
```

### 方式二：本机 / 服务器直接源码构建

```bash
docker compose up -d --build
curl http://localhost:3100/api/health
```

> 如需外接独立 PostgreSQL 16 容器，可使用可选编排文件：
> ```bash
> docker compose -f docker-compose.postgres.yml up -d --build
> ```

客户端登录页支持自定义填写服务端地址（例如 `http://your-nas-ip:3100`），从而实现 macOS 与 Windows 多端数据同步。

## 常用脚本

```bash
# 全量类型检查
pnpm typecheck

# 全量构建（shared + server + desktop）
pnpm build

# 运行后端自动化集成测试
pnpm test

# 打包 macOS 安装包（dmg / zip）
pnpm package:mac

# 打包 Windows 安装包（nsis / portable）
pnpm package:win
```
