#!/usr/bin/env bash
set -euo pipefail

KAIRO_DIR="${KAIRO_DIR:-./kairo}"
KAIRO_PORT="${KAIRO_PORT:-3100}"
KAIRO_IMAGE="${KAIRO_IMAGE:-lemonli77/kairo-server:latest}"
ALLOW_REGISTRATION="${ALLOW_REGISTRATION:-false}"
CORS_ORIGIN="${CORS_ORIGIN:-*}"

if [[ -t 1 ]] && [[ -z "${NO_COLOR:-}" ]]; then
  C_RESET='\033[0m'
  C_BOLD='\033[1m'
  C_DIM='\033[2m'
  C_BLUE='\033[38;5;75m'
  C_CYAN='\033[38;5;81m'
  C_GREEN='\033[38;5;78m'
  C_YELLOW='\033[38;5;221m'
  C_RED='\033[38;5;203m'
else
  C_RESET=''
  C_BOLD=''
  C_DIM=''
  C_BLUE=''
  C_CYAN=''
  C_GREEN=''
  C_YELLOW=''
  C_RED=''
fi

print_banner() {
  echo ""
  echo -e "${C_CYAN}${C_BOLD}╭───────────────────────────────────────────────────────────╮${C_RESET}"
  echo -e "${C_CYAN}${C_BOLD}│${C_RESET}   ${C_BOLD}✦ Kairo Server${C_RESET}  ${C_DIM}· 零配置 Docker 一键部署向导${C_RESET}              ${C_CYAN}${C_BOLD}│${C_RESET}"
  echo -e "${C_CYAN}${C_BOLD}╰───────────────────────────────────────────────────────────╯${C_RESET}"
  echo -e "  ${C_DIM}镜像:${C_RESET} ${KAIRO_IMAGE}   ${C_DIM}端口:${C_RESET} ${KAIRO_PORT}   ${C_DIM}目录:${C_RESET} ${KAIRO_DIR}"
  echo ""
}

step_header() {
  local idx="$1"
  local title="$2"
  echo -e "${C_BLUE}${C_BOLD}[${idx}/4]${C_RESET} ${C_BOLD}${title}${C_RESET}"
}

step_ok() {
  echo -e "  ${C_GREEN}✔${C_RESET} $1"
}

step_err() {
  echo -e "  ${C_RED}✘${C_RESET} $1" >&2
}

draw_progress_bar() {
  local pct="$1"
  local label="$2"
  local width=28
  local filled=$((pct * width / 100))
  local empty=$((width - filled))
  local bar_filled=""
  local bar_empty=""
  local i

  for ((i = 0; i < filled; i++)); do
    bar_filled+="█"
  done
  for ((i = 0; i < empty; i++)); do
    bar_empty+="░"
  done

  if [[ -t 1 ]]; then
    printf "\r  ${C_CYAN}[${bar_filled}${C_DIM}${bar_empty}${C_RESET}${C_CYAN}]${C_RESET} ${C_BOLD}%3d%%${C_RESET} · %s" "${pct}" "${label}"
  else
    echo "  [${pct}%] ${label}"
  fi
}

detect_lan_ip() {
  local ip=""
  if command -v hostname >/dev/null 2>&1; then
    ip="$(hostname -I 2>/dev/null | awk '{print $1}' || true)"
  fi
  if [[ -z "${ip}" ]] && command -v ip >/dev/null 2>&1; then
    ip="$(ip route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i=="src") {print $(i+1); exit}}' || true)"
  fi
  if [[ -z "${ip}" ]] && command -v ipconfig >/dev/null 2>&1; then
    ip="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true)"
  fi
  echo "${ip:-127.0.0.1}"
}

check_health() {
  local url="http://127.0.0.1:${KAIRO_PORT}/api/health"
  if command -v curl >/dev/null 2>&1; then
    curl -fsS --max-time 2 "${url}" 2>/dev/null
    return $?
  elif command -v wget >/dev/null 2>&1; then
    wget -qO- --timeout=2 "${url}" 2>/dev/null
    return $?
  else
    docker exec kairo-server node -e "fetch('http://127.0.0.1:3100/api/health').then(async r => { if (!r.ok) process.exit(1); console.log(await r.text()); }).catch(() => process.exit(1))" 2>/dev/null
    return $?
  fi
}

print_banner

# ── [1/4] Environment Check ──
step_header 1 "检查 Docker 环境与权限"

if ! command -v docker >/dev/null 2>&1; then
  step_err "未检测到 docker 命令，请先安装 Docker（或在 NAS 套件中心安装 Container Manager / Docker）。"
  exit 1
fi

if docker compose version >/dev/null 2>&1; then
  COMPOSE_CMD=(docker compose)
elif command -v docker-compose >/dev/null 2>&1; then
  COMPOSE_CMD=(docker-compose)
else
  step_err "未检测到 docker compose 或 docker-compose，请升级 Docker 后重试。"
  exit 1
fi

if ! docker info >/dev/null 2>&1; then
  step_err "Docker 服务未启动或当前用户无权访问 Docker（如在 NAS 上请尝试 sudo 运行）。"
  exit 1
fi

step_ok "Docker 与 Compose 已就绪 (${COMPOSE_CMD[*]})"
echo ""

# ── [2/4] Generate Compose Config ──
step_header 2 "生成零配置 Compose 部署文件"
mkdir -p "${KAIRO_DIR}"
COMPOSE_FILE="${KAIRO_DIR}/docker-compose.yml"

cat > "${COMPOSE_FILE}" <<EOF
services:
  server:
    image: \${KAIRO_IMAGE:-${KAIRO_IMAGE}}
    container_name: kairo-server
    restart: unless-stopped
    ports:
      - "\${PORT:-${KAIRO_PORT}}:3100"
    environment:
      NODE_ENV: production
      PORT: 3100
      HOST: 0.0.0.0
      DATA_DIR: /app/data
      CORS_ORIGIN: \${CORS_ORIGIN:-${CORS_ORIGIN}}
      ALLOW_REGISTRATION: \${ALLOW_REGISTRATION:-${ALLOW_REGISTRATION}}
    volumes:
      - kairo_data:/app/data
    healthcheck:
      test:
        [
          "CMD",
          "node",
          "-e",
          "fetch('http://127.0.0.1:3100/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))",
        ]
      interval: 30s
      timeout: 5s
      start_period: 10s
      retries: 3

volumes:
  kairo_data:
EOF

ABS_DIR="$(cd "${KAIRO_DIR}" && pwd)"
step_ok "已写入 ${ABS_DIR}/docker-compose.yml"
echo ""

# ── [3/4] Pull Image (live Docker layer download/extract progress) ──
step_header 3 "拉取最新镜像 (${KAIRO_IMAGE})"
echo -e "  ${C_DIM}正在实时下载与解压镜像层...${C_RESET}"
if ! docker pull "${KAIRO_IMAGE}"; then
  step_err "镜像拉取失败，请检查网络连接或 Docker 镜像加速配置。"
  exit 1
fi
step_ok "镜像拉取完成"
echo ""

# ── [4/4] Start Container & Animated Health Progress ──
step_header 4 "启动容器并等待服务就绪"
draw_progress_bar 20 "正在创建并启动 kairo-server 容器..."
"${COMPOSE_CMD[@]}" -f "${COMPOSE_FILE}" up -d >/dev/null

HEALTH_BODY=""
READY=0
MAX_ATTEMPTS=60

for ((attempt = 1; attempt <= MAX_ATTEMPTS; attempt++)); do
  pct=$((25 + attempt * 70 / MAX_ATTEMPTS))
  if ((pct > 95)); then
    pct=95
  fi
  draw_progress_bar "${pct}" "正在初始化数据库与随机密钥 (${attempt}s)..."

  if HEALTH_BODY="$(check_health)"; then
    READY=1
    break
  fi
  sleep 1
done

if ((READY == 1)); then
  draw_progress_bar 100 "Kairo 服务端已就绪！"
  echo ""
  echo ""
else
  echo ""
  step_err "服务启动超时（60s），最近日志如下："
  docker logs --tail 30 kairo-server || true
  exit 1
fi

LAN_IP="$(detect_lan_ip)"

echo -e "${C_GREEN}${C_BOLD}╭───────────────────────────────────────────────────────────╮${C_RESET}"
echo -e "${C_GREEN}${C_BOLD}│${C_RESET}   ${C_GREEN}${C_BOLD}✔ Kairo 后端部署完成并运行中${C_RESET}                            ${C_GREEN}${C_BOLD}│${C_RESET}"
echo -e "${C_GREEN}${C_BOLD}╰───────────────────────────────────────────────────────────╯${C_RESET}"
echo -e "  ${C_BOLD}客户端连接地址${C_RESET} : ${C_CYAN}http://${LAN_IP}:${KAIRO_PORT}${C_RESET}"
echo -e "  ${C_BOLD}本机健康检查${C_RESET}   : ${C_DIM}${HEALTH_BODY}${C_RESET}"
echo -e "  ${C_BOLD}安装配置目录${C_RESET}   : ${ABS_DIR}"
echo -e "  ${C_BOLD}持久化数据卷${C_RESET}   : kairo_data (内含数据库与自动生成的密钥)"
echo ""
echo -e "  ${C_DIM}常用运维命令：${C_RESET}"
echo -e "    查看日志 : ${C_YELLOW}docker logs -f kairo-server${C_RESET}"
echo -e "    升级版本 : ${C_YELLOW}cd ${ABS_DIR} && ${COMPOSE_CMD[*]} pull && ${COMPOSE_CMD[*]} up -d${C_RESET}"
echo -e "    停止服务 : ${C_YELLOW}cd ${ABS_DIR} && ${COMPOSE_CMD[*]} down${C_RESET}"
echo ""
