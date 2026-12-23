---
AIGC:
    Label: "1"
    ContentProducer: 001191440300708461136T1XGW3
    ProduceID: 59d05ee4f48f06683c4e105b14d4c4f9_eb473746fe9c11f1912e5254009b0b6d
    ReservedCode1: SLra6FeHJVuQdyxCEC4l1GFPLihkbuUSp7iUrCKJte5hjX7yYLz1xJPnJfmIbUlE5CzHzb63yXaS30msy0LTVmlvNn5f5ddtzE1EJanNydfMHl0I+mtACeC7dO7IbC4la8lWlG2TnjRah/PY/BFS5wsNyWN7aOYk8zaX0IP3N5V8dtd/rUMz1MsftGQ=
    ContentPropagator: 001191440300708461136T1XGW3
    PropagateID: 59d05ee4f48f06683c4e105b14d4c4f9_eb473746fe9c11f1912e5254009b0b6d
    ReservedCode2: SLra6FeHJVuQdyxCEC4l1GFPLihkbuUSp7iUrCKJte5hjX7yYLz1xJPnJfmIbUlE5CzHzb63yXaS30msy0LTVmlvNn5f5ddtzE1EJanNydfMHl0I+mtACeC7dO7IbC4la8lWlG2TnjRah/PY/BFS5wsNyWN7aOYk8zaX0IP3N5V8dtd/rUMz1MsftGQ=
---

# Docker 部署说明

本文档说明如何使用 Docker 与 Docker Compose 在本机或服务器上部署 DeepSeek 聊天应用，包含三容器编排、环境变量、初始化、运维与故障排查。

## 一、部署架构

```
浏览器
  │  http://<host>:8080
  ▼
frontend 容器（nginx:1.27-alpine）
  │  静态资源 dist + SPA 回退
  │  /api/ 反向代理
  ▼
backend 容器（python:3.11-slim + uvicorn）
  │  MySQL 协议 3306（仅容器内部网络）
  ▼
db 容器（mysql:8.0）
```

三个容器位于自定义桥接网络 `deepseek` 内，服务间通过服务名互访：前端把 `/api/` 转发到 `http://backend:8000`，后端以 `db` 作为数据库主机名。

| 服务 | 镜像 | 容器名 | 对外端口 | 说明 |
| --- | --- | --- | --- | --- |
| `frontend` | 本地构建 `deepseek-frontend:latest` | `deepseek-frontend` | `8080`（`FRONTEND_PORT`） | nginx 托管静态资源并反代 `/api` |
| `backend` | 本地构建 `deepseek-backend:latest` | `deepseek-backend` | `8000`（`BACKEND_PORT`） | FastAPI + uvicorn，含健康检查 |
| `db` | `mysql:8.0` | `deepseek-db` | 不对外暴露 | 数据存于命名卷 `deepseek-db-data` |

## 二、相关文件

| 文件 | 作用 |
| --- | --- |
| `docker-compose.yml` | 三容器编排、网络、卷、健康检查 |
| `.env.example` | 部署用环境变量模板，复制为 `.env` 后填写真实值 |
| `frontend/Dockerfile` | 两阶段构建：Node 20 编译，产物交给 nginx |
| `frontend/nginx.conf` | 静态资源服务、SPA 回退、`/api` 反代、SSE 关闭缓冲 |
| `frontend/.dockerignore` | 排除 `node_modules`、`dist`、`.env` |
| `backend/Dockerfile` | Python 3.11 安装依赖并以 uvicorn 启动 |
| `backend/.dockerignore` | 排除 `.venv`、`__pycache__`、`.env`、`sql` |
| `backend/sql/init.sql` | 数据库与表结构初始化脚本，挂载到 MySQL 初始化目录 |

## 三、前置条件

1. 已安装 Docker Engine 24 及以上，本机验证版本为 `29.9.3`。
2. 已安装 Docker Compose v2 及以上（`docker compose` 子命令），本机验证版本为 `v5.7.1`。
3. 空闲内存不低于 2 GB（MySQL 8.0 占比较大）。
4. 端口 `8080`、`8000` 未被占用；如冲突，在 `.env` 中改 `FRONTEND_PORT`、`BACKEND_PORT`。
5. 已获得 DeepSeek API Key，如需联网检索还需搜索服务凭据。

## 四、首次部署

### 4.1 准备环境变量

在项目根目录复制模板并填写真实值：

```bash
cp .env.example .env
```

`.env` 已被 `.gitignore` 忽略，不会进入版本库。必填项如下，其余可按需调整：

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `MYSQL_ROOT_PASSWORD` | 是 | MySQL root 密码，同时作为后端连库密码 |
| `DB_NAME` | 是 | 数据库名，默认 `deepseek_chat`，需与 `init.sql` 一致 |
| `JWT_SECRET_KEY` | 是 | 登录令牌签名密钥，建议 32 位以上随机串 |
| `DEEPSEEK_API_KEY` | 是 | DeepSeek 接口密钥，未配置时聊天请求会失败 |
| `DEEPSEEK_BASE_URL` | 否 | 默认 `https://api.deepseek.com` |
| `DEEPSEEK_MODEL_FLASH` | 否 | `flash` 档位对应模型，默认 `deepseek-chat` |
| `DEEPSEEK_MODEL_PRO` | 否 | `v4 pro` 档位对应模型，默认 `deepseek-reasoner` |
| `WEB_SEARCH_ENDPOINT` | 否 | 联网检索地址，留空则联网功能降级提示 |
| `WEB_SEARCH_API_KEY` | 否 | 联网检索密钥，留空同样降级 |
| `FRONTEND_PORT` | 否 | 前端对外端口，默认 `8080` |
| `BACKEND_PORT` | 否 | 后端对外端口，默认 `8000` |
| `TZ` | 否 | 时区，默认 `Asia/Shanghai` |

密码、密钥一律通过环境变量注入，`docker-compose.yml` 与两个 `Dockerfile` 中不出现任何真实凭据。

### 4.2 校验编排文件

提交前或部署前先做语法与变量插值校验：

```bash
docker compose config --quiet
```

命令无输出且退出码为 `0` 表示通过。需要查看展开后的完整配置时去掉 `--quiet`。

若此时还没有创建 `.env`，可直接用模板校验，避免出现变量未设置的提示：

```bash
docker compose --env-file .env.example config --quiet
```

### 4.3 构建并启动

```bash
docker compose up -d --build
```

首次执行会拉取 `node:20-alpine`、`nginx:1.27-alpine`、`python:3.11-slim`、`mysql:8.0` 四个基础镜像，并完成前端编译与后端依赖安装，耗时取决于网络。

启动顺序由依赖关系保证：`db` 通过健康检查后 `backend` 才启动，`backend` 启动后 `frontend` 启动。

### 4.4 验证

```bash
docker compose ps
docker compose logs -f backend
curl http://localhost:8000/api/health
curl http://localhost:8080/api/health
```

`/api/health` 返回内容应包含数据库连通状态 `ok`、`api_key_configured` 为 `true` 以及可用模型列表 `flash` 与 `v4 pro`。浏览器访问 `http://localhost:8080` 应能看到登录页。

前端经 nginx 访问 `/api/health` 与直连后端均能通，说明反代链路正常。

## 五、数据库初始化

`backend/sql/init.sql` 以只读方式挂载到容器的 `/docker-entrypoint-initdb.d/01-init.sql`。MySQL 官方镜像仅在数据目录为空时执行该目录下的脚本，行为如下：

1. 创建数据库 `deepseek_chat`（字符集 `utf8mb4`，排序规则 `utf8mb4_unicode_ci`）。
2. 建表 `users`、`conversations`、`messages`，包含外键级联删除与索引。
3. `messages.reasoning` 字段用于存放深度思考内容。

因此脚本只在命名卷 `deepseek-db-data` 首次创建时生效。后续修改 `init.sql` 不会自动重放，需要手动执行迁移，例如：

```bash
docker compose exec -T db mysql -uroot -p"$MYSQL_ROOT_PASSWORD" deepseek_chat < backend/sql/migrate_v2.sql
```

重置全部数据（清空数据库并重新初始化，操作不可恢复）：

```bash
docker compose down -v
docker compose up -d --build
```

## 六、日常运维

| 操作 | 命令 |
| --- | --- |
| 查看服务状态 | `docker compose ps` |
| 查看全部日志 | `docker compose logs -f` |
| 查看后端日志 | `docker compose logs -f backend` |
| 重启单个服务 | `docker compose restart backend` |
| 停止并移除容器 | `docker compose down` |
| 停止并移除容器与数据卷 | `docker compose down -v` |
| 进入数据库命令行 | `docker compose exec db mysql -uroot -p deepseek_chat` |
| 进入后端 shell | `docker compose exec backend bash` |
| 查看数据卷 | `docker volume inspect deepseek-db-data` |

## 七、更新发布

代码更新遵循 `docs/gitflow.md`：`feature/*` 合并进 `dev`，验证后经 PR 进入 `main`。生产镜像只基于 `main` 构建。

```bash
git checkout main
git pull origin main
docker compose up -d --build
docker compose ps
```

仅前端或后端变更时，可单独重建以缩短停机：

```bash
docker compose up -d --build frontend
docker compose up -d --build backend
```

重建后需确认 `/api/health` 正常、页面可登录、会话可正常发送消息。

## 八、网络与 HTTPS

默认只提供 HTTP。若需对外提供域名与 HTTPS，建议在其前置一层反向代理（如宿主机 Nginx 或云负载均衡），将 `https://<域名>` 转发到 `http://127.0.0.1:8080`，并由该层申请证书。

前置代理需注意两点：

1. 保持 `X-Forwarded-For`、`X-Forwarded-Proto` 头透传，容器内 nginx 已继续向后端传递。
2. 对 `/api/` 关闭响应缓冲并放宽读超时，`frontend/nginx.conf` 已设置 `proxy_buffering off` 与 `proxy_read_timeout 300s`，外层代理需做同样设置，否则流式输出会变成一次性返回。

数据库端口未映射到宿主机。如需用本地客户端调试，可在 `docker-compose.yml` 的 `db` 服务临时增加 `3306:3306` 映射，调试完成后移除。

## 九、故障排查

| 现象 | 可能原因 | 处理 |
| --- | --- | --- |
| `backend` 反复重启 | `MYSQL_ROOT_PASSWORD` 或 `DB_NAME` 与库不一致 | `docker compose logs backend` 查看连接错误，修正 `.env` 后重建 |
| 启动时 `backend` 长时间 `waiting` | MySQL 首次初始化较慢，健康检查未通过 | 等待 `start_period` 40 秒结束，必要时 `docker compose logs db` 查看初始化日志 |
| 页面能打开但接口全部 502 | 后端未就绪或崩溃 | `docker compose ps` 确认 `backend` 状态，查看后端日志 |
| 登录成功但发消息无响应 | `DEEPSEEK_API_KEY` 未配置或额度异常 | 检查 `/api/health` 中 `api_key_configured`，核对密钥与 `DEEPSEEK_BASE_URL` |
| 回复一次性整段出现、无逐字输出 | 代理层开启了响应缓冲 | 确认 `frontend/nginx.conf` 的 `proxy_buffering off`，并检查外层代理 |
| 刷新子路径页面 404 | 缺少 SPA 回退 | 确认 nginx 配置中 `try_files $uri $uri/ /index.html` 生效 |
| 联网检索提示失败 | 搜索凭据未配置或地址错误 | 填写 `WEB_SEARCH_ENDPOINT` 与 `WEB_SEARCH_API_KEY`，重启 `backend` |
| 端口被占用 | 宿主机已有进程占用 8080/8000 | 修改 `.env` 中 `FRONTEND_PORT`、`BACKEND_PORT` 后重新 `up -d` |
| 修改 `init.sql` 后表结构没变 | 初始化脚本仅在空数据卷执行 | 走 `migrate_v2.sql` 手动迁移，或 `down -v` 重建（会丢数据） |

## 十、安全须知

1. `.env` 不入库，`.env.example` 只放占位值，禁止写入真实密码或密钥。
2. 生产环境 `MYSQL_ROOT_PASSWORD`、`JWT_SECRET_KEY` 使用高位随机字符串，不使用示例默认值。
3. 数据库不对宿主机暴露端口，仅在需要调试时临时映射。
4. 后端对外端口 `8000` 若无需外部直连，可在生产环境移除其端口映射，仅保留前端 `8080` 对外，接口统一走 nginx 反代。
5. 更换 `JWT_SECRET_KEY` 会使已签发的令牌全部失效，属于强制下线手段，需评估影响后再执行。
6. 升级基础镜像（Node、nginx、Python、MySQL）应通过 `feature/deploy-*` 分支验证后合并，不在生产机直接改 `docker-compose.yml`。
*（内容由AI生成，仅供参考）*
