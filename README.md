---
AIGC:
    Label: "1"
    ContentProducer: 001191440300708461136T1XGW3
    ProduceID: 59d05ee4f48f06683c4e105b14d4c4f9_862e2c62fe9b11f1912e5254009b0b6d
    ReservedCode1: mDJmQ9eV8UOzvnodcnpq7KNquqgkywzpiK8VPEcLSsSo5hMQOQyGnGoCxqND+BLZ9sJlqFOeWusD7CXpKrzzthioAVOVetpcWJhp8al+yRQfKXbE9Afngf7o3wZBxYtlLksAuQqp2rRqTYSN14BWEpHxOiNBe23IMNC4CpHk+XfqlnjaxnSocU6zL64=
    ContentPropagator: 001191440300708461136T1XGW3
    PropagateID: 59d05ee4f48f06683c4e105b14d4c4f9_862e2c62fe9b11f1912e5254009b0b6d
    ReservedCode2: mDJmQ9eV8UOzvnodcnpq7KNquqgkywzpiK8VPEcLSsSo5hMQOQyGnGoCxqND+BLZ9sJlqFOeWusD7CXpKrzzthioAVOVetpcWJhp8al+yRQfKXbE9Afngf7o3wZBxYtlLksAuQqp2rRqTYSN14BWEpHxOiNBe23IMNC4CpHk+XfqlnjaxnSocU6zL64=
---



# DeepSeek 聊天应用

仿 DeepSeek 对话页面的前后端分离项目：前端 React（Vite）实现聊天界面，后端 FastAPI 提供鉴权、会话管理与对话接口，聊天记录持久化在 MySQL，AI 回复由 DeepSeek 官方接口生成，支持 SSE 流式输出、深度思考、联网搜索与 flash / v4 pro 模型切换。

## 一、技术栈

| 层 | 技术 |
| --- | --- |
| 前端 | React 18、Vite 6、原生 CSS |
| 后端 | FastAPI、SQLAlchemy 2、Pydantic v2、httpx、PyJWT |
| 数据库 | MySQL 5.7+ / 8.0 |
| 模型服务 | DeepSeek 官方 Chat Completions 接口 |

## 二、环境要求

- Node.js 18 及以上（推荐 20+）
- Python 3.10 及以上
- MySQL 5.7 及以上，且已启动
- DeepSeek API Key，在 https://platform.deepseek.com 申请
- 联网搜索为可选能力，需要自备检索服务地址与密钥

## 三、目录结构

```
Deepseek/
├─ docs/                      规格与计划文档
│  ├─ spec.md                 需求规格：SSE 协议、深度思考、联网搜索、模型切换
│  └─ plan.md                 实施计划与验证方案
├─ frontend/                  React + Vite 前端
│  ├─ index.html
│  ├─ package.json
│  ├─ vite.config.js          开发服务器与 /api 代理配置
│  ├─ .env.example            前端环境变量模板
│  └─ src/                    React 源码与组件
│     ├─ main.jsx             应用入口
│     ├─ App.jsx              页面状态、流式事件编排
│     ├─ api.js               接口封装与 SSE 解析
│     ├─ styles.css           全局样式
│     └─ components/
│        ├─ Sidebar.jsx       侧边栏：新建对话、历史会话分组、重命名、删除、退出登录
│        ├─ AuthPage.jsx      登录与注册表单
│        ├─ ChatHeader.jsx    顶栏：标题、模型切换、侧边栏开关
│        ├─ Welcome.jsx       欢迎页与快捷提问
│        ├─ MessageList.jsx   消息列表、思考过程折叠块、流式光标
│        └─ Composer.jsx      输入区：深度思考、联网搜索、发送与停止生成
├─ backend/                    FastAPI 后端
│  ├─ app/
│  │  ├─ config.py            环境变量、模型档位解析、能力开关
│  │  ├─ database.py          MySQL 连接池与 Session
│  │  ├─ models.py            ORM 模型（users / conversations / messages）
│  │  ├─ schemas.py           Pydantic 模型
│  │  ├─ security.py          密码哈希与 JWT 签发校验
│  │  ├─ crud.py              数据库读写
│  │  ├─ deepseek_client.py   DeepSeek 非流式与流式调用
│  │  ├─ web_search.py        联网检索网关与降级
│  │  └─ main.py              FastAPI 应用、路由与 SSE 输出
│  ├─ sql/
│  │  ├─ init.sql             建库建表脚本
│  │  └─ migrate_v2.sql       已有库补齐 reasoning 列
│  ├─ requirements.txt        依赖清单
│  ├─ .env.example            后端环境变量模板
│  └─ run.py                  启动脚本
└─ README.md
```

## 四、快速开始

### 1. 建库建表

执行建库脚本，会创建 `deepseek_chat` 数据库与 `users`、`conversations`、`messages` 三张表：

```bash
mysql -u root -p < backend/sql/init.sql
```

已有早期版本数据库时，只需补列：

```bash
mysql -u root -p deepseek_chat < backend/sql/migrate_v2.sql
```

### 2. 启动后端

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
python run.py
```

macOS / Linux 下激活命令为 `source .venv/bin/activate`，复制命令为 `cp .env.example .env`。

启动后可访问：

- Swagger 文档：http://127.0.0.1:8000/docs
- 健康检查：http://127.0.0.1:8000/api/health

### 3. 启动前端

```bash
cd frontend
npm install
npm run dev
```

浏览器打开 http://127.0.0.1:5173 即可使用。生产构建与本地预览：

```bash
npm run build
npm run preview
```

构建产物输出到 `frontend/dist`。

## 五、配置说明

### 后端 `backend/.env`

由 `backend/.env.example` 复制而来，仓库中只保留模板，不含任何真实凭据。

| 变量 | 说明 |
| --- | --- |
| `APP_NAME` | 应用名称，显示在 Swagger 文档 |
| `CORS_ORIGINS` | 允许的跨域来源，多个用逗号分隔 |
| `DB_HOST` / `DB_PORT` | MySQL 地址与端口，默认 `127.0.0.1:3306` |
| `DB_USER` / `DB_PASSWORD` | MySQL 账号与密码，必填 |
| `DB_NAME` | 数据库名，默认 `deepseek_chat` |
| `DB_CHARSET` | 字符集，默认 `utf8mb4` |
| `DB_ECHO` | 是否打印 SQL 日志，默认 `false` |
| `JWT_SECRET_KEY` | JWT 签名密钥，必填，请自行生成足够长的随机串，模板中仅为占位值 |
| `JWT_ALGORITHM` | JWT 签名算法，默认 `HS256` |
| `JWT_EXPIRE_MINUTES` | 令牌有效期（分钟），默认 `10080` |
| `DEEPSEEK_API_KEY` | DeepSeek API Key，必填，缺失时对话接口返回错误事件或 502 |
| `DEEPSEEK_BASE_URL` | 默认 `https://api.deepseek.com` |
| `DEEPSEEK_MODEL_FLASH` | flash 档位对应的上游模型名，默认 `deepseek-chat` |
| `DEEPSEEK_MODEL_PRO` | v4 pro 档位对应的上游模型名，默认 `deepseek-reasoner` |
| `DEEPSEEK_TIMEOUT` | 调用 DeepSeek 的超时秒数 |
| `DEEPSEEK_TEMPERATURE` | 采样温度，默认 `1.0` |
| `DEEPSEEK_THINKING_FIELD` | 深度思考开关字段名，留空表示上游不支持该字段 |
| `DEEPSEEK_THINKING_VALUE` | 深度思考开关取值，默认 `enabled` |
| `MAX_HISTORY_MESSAGES` | 每次请求携带的历史消息条数上限，默认 `20` |
| `WEB_SEARCH_PROVIDER` | 检索服务标识，仅用于展示，默认 `tavily` |
| `WEB_SEARCH_ENDPOINT` | 检索服务接口地址，留空表示未配置联网搜索 |
| `WEB_SEARCH_API_KEY` | 检索服务密钥，留空表示未配置联网搜索 |
| `WEB_SEARCH_TOP_K` | 单次检索返回结果条数，默认 `5` |
| `WEB_SEARCH_TIMEOUT` | 检索超时秒数，默认 `15` |

`DEEPSEEK_MODEL_FLASH` 与 `DEEPSEEK_MODEL_PRO` 是档位到上游模型的映射，前端只展示 `flash` 与 `v4 pro` 两个档位名称，不暴露具体模型标识。`WEB_SEARCH_ENDPOINT` 与 `WEB_SEARCH_API_KEY` 任一为空时，联网搜索降级为普通回答并通过 `notice` 事件提示。

### 前端 `frontend/.env`

由 `frontend/.env.example` 复制而来，可选配置。

| 变量 | 说明 |
| --- | --- |
| `VITE_API_BASE` | 接口基地址，留空表示走 Vite 代理的同源路径；直连后端时填 `http://127.0.0.1:8000` |
| `VITE_API_TIMEOUT` | 请求超时毫秒数，默认 `90000` |

开发模式下 `vite.config.js` 已将 `/api` 代理到 `http://127.0.0.1:8000`，前端默认无需配置即可联调。修改代理目标后需重启 `npm run dev`。

## 六、接口一览

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 服务、数据库、模型档位与能力配置检查，无需登录 |
| POST | `/api/auth/register` | 注册并直接返回令牌，用户名重复返回 409 |
| POST | `/api/auth/login` | 登录并返回令牌，账号或密码错误返回 401 |
| GET | `/api/auth/me` | 用令牌换取当前登录用户信息 |
| GET | `/api/conversations` | 当前登录用户的会话列表，按更新时间倒序 |
| POST | `/api/conversations` | 新建空会话，归属当前登录用户 |
| PATCH | `/api/conversations/{id}` | 重命名会话，标题为空返回 422 |
| DELETE | `/api/conversations/{id}` | 删除会话及其消息（级联删除） |
| GET | `/api/conversations/{id}/messages` | 会话消息列表，含思考内容 |
| POST | `/api/chat` | 非流式发送消息，调用 DeepSeek 并落库 |
| POST | `/api/chat/stream` | 流式发送消息，SSE 逐步返回思考与回答 |

除 `/api/health` 外，接口都需要在请求头携带令牌：`Authorization: Bearer <access_token>`。缺失或过期返回 401，访问他人会话统一返回 404。

注册与登录请求体：

```json
{
  "username": "alice",
  "password": "alice123"
}
```

`username` 为 3-32 位字母、数字或下划线，`password` 为 6-64 位。注册与登录成功后返回：

```json
{
  "access_token": "<jwt>",
  "token_type": "bearer",
  "expires_in": 604800,
  "user": { "id": 1, "username": "alice", "created_at": "2026-01-01T00:00:00" }
}
```

流式请求体：

```json
{
  "conversation_id": null,
  "content": "你好，介绍一下你自己",
  "web_search": false,
  "thinking": false,
  "model": "flash"
}
```

`conversation_id` 为 `null` 时自动新建会话，首条消息内容会截取为会话标题。`model` 只能取 `flash` 或 `pro`，其他取值返回 422。

## 七、SSE 事件协议

`POST /api/chat/stream` 返回 `text/event-stream`，每帧格式为 `data: {"type": "...", ...}`，以空行分隔。

| 事件 | 触发时机 | 关键字段 |
| --- | --- | --- |
| `meta` | 流开始，首帧 | `conversation_id`、`title`、`model_label`、`thinking`、`web_search` |
| `notice` | 能力未配置或检索降级 | `code`、`message`，`code` 取值 `web_search_unconfigured`、`web_search_failed`、`web_search_empty`、`thinking_unconfigured` |
| `reasoning` | 深度思考开启时，思考片段 | `delta` |
| `delta` | 回答正文片段 | `delta` |
| `error` | 上游调用失败 | `code`、`message`，`code` 取值 `missing_api_key`、`upstream_error` |
| `done` | 流结束 | `conversation_id`、`title`、`message_id`、`saved` |

行为约定：

- 关闭深度思考时，后端不转发 `reasoning` 事件，但思考内容仍会写入数据库。
- 用户中断生成时，已生成的部分回答会被保存，前端重新拉取消息列表即可对齐。
- 上游返回错误时先发 `error` 事件，再发 `done` 事件，已生成内容同样落库。

## 八、常见问题

- 健康检查返回 `database` 不是 `ok`：`.env` 中 `DB_USER` / `DB_PASSWORD` 与 MySQL 实际账号不符，或数据库尚未创建。
- 启动报 `Unknown database 'deepseek_chat'`：先执行 `backend/sql/init.sql`。
- 登录后立即被踢回登录页：令牌过期或 `JWT_SECRET_KEY` 变更导致旧令牌校验失败，重新登录即可。
- 注册返回 409：用户名已存在，换一个用户名或直接登录。
- 流式返回 `error` 事件且 `code` 为 `missing_api_key`：`DEEPSEEK_API_KEY` 未填写。
- 流式返回 `notice` 且 `code` 为 `web_search_unconfigured`：`WEB_SEARCH_ENDPOINT` 或 `WEB_SEARCH_API_KEY` 未配置，回答按普通模式继续。
- 打开深度思考但没有思考内容：`DEEPSEEK_THINKING_FIELD` 为空或对应档位模型不返回思考字段，可结合 `thinking_unconfigured` 提示排查。
- 前端提示无法连接后端：确认后端已在 8000 端口运行，或检查 `vite.config.js` 的代理目标。
- 中文乱码：确认数据库字符集为 `utf8mb4`，且 `DB_CHARSET=utf8mb4`。
*（内容由AI生成，仅供参考）*
*（内容由AI生成，仅供参考）*
