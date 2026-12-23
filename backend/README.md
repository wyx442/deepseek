---
AIGC:
    Label: "1"
    ContentProducer: 001191440300708461136T1XGW3
    ProduceID: 59d05ee4f48f06683c4e105b14d4c4f9_8761b75ffe9b11f1a246525400de85a5
    ReservedCode1: ZQOJMKN960YiTE4NG2Do01300Yw6OMBd8wQreNHQw9UAEi06mRYQnelk8kvE/X+dHdHtNeIkakWvuJgGPDKjaWQxR00F+WVruz0y4V7r70bA8plptK9apmYfvlRoJQKsKs/wKQXQeownrxTWY6OgcH8GASiCVq7uFX6hguSSJ5C1NYqN56VM3NGwE4k=
    ContentPropagator: 001191440300708461136T1XGW3
    PropagateID: 59d05ee4f48f06683c4e105b14d4c4f9_8761b75ffe9b11f1a246525400de85a5
    ReservedCode2: ZQOJMKN960YiTE4NG2Do01300Yw6OMBd8wQreNHQw9UAEi06mRYQnelk8kvE/X+dHdHtNeIkakWvuJgGPDKjaWQxR00F+WVruz0y4V7r70bA8plptK9apmYfvlRoJQKsKs/wKQXQeownrxTWY6OgcH8GASiCVq7uFX6hguSSJ5C1NYqN56VM3NGwE4k=
---

# DeepSeek Chat 后端

FastAPI 服务，负责用户鉴权、会话与消息存储、DeepSeek 上游调用、SSE 流式输出、深度思考、联网搜索与 flash / v4 pro 模型档位切换。

## 一、目录说明

```
backend/
├─ app/
│  ├─ config.py           环境变量读取、数据库连接串、模型档位解析、能力开关
│  ├─ database.py         SQLAlchemy 引擎、SessionLocal、Base
│  ├─ models.py           users / conversations / messages ORM 定义
│  ├─ schemas.py          Pydantic 请求响应模型
│  ├─ security.py         PBKDF2 密码哈希、JWT 签发与解析
│  ├─ crud.py             用户、会话、消息的数据库读写
│  ├─ deepseek_client.py  DeepSeek 非流式与流式调用、请求体构造
│  ├─ web_search.py       联网检索网关，未配置或失败时降级
│  └─ main.py             应用实例、鉴权依赖、路由与 SSE 响应
├─ sql/
│  ├─ init.sql            建库建表
│  └─ migrate_v2.sql      已有库补 reasoning 列
├─ requirements.txt
├─ .env.example
└─ run.py
```

## 二、安装与启动

```bash
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
python run.py
```

默认监听 `127.0.0.1:8000`，可用 `BACKEND_HOST`、`BACKEND_PORT`、`BACKEND_RELOAD` 环境变量覆盖。

## 三、数据库

```bash
mysql -u root -p < sql/init.sql
```

已有库仅需补列时执行：

```bash
mysql -u root -p deepseek_chat < sql/migrate_v2.sql
```

`messages` 表包含 `reasoning` 列用于保存思考内容，三张表均为 InnoDB 并带级联删除外键。

## 四、配置项

见 `.env.example`，模板内全部为占位值，不含真实凭据。

| 变量 | 说明 |
| --- | --- |
| `APP_NAME` | 应用名称 |
| `DB_HOST` / `DB_PORT` / `DB_USER` / `DB_PASSWORD` / `DB_NAME` / `DB_CHARSET` | MySQL 连接参数 |
| `DB_ECHO` | 是否打印 SQL |
| `JWT_SECRET_KEY` / `JWT_ALGORITHM` / `JWT_EXPIRE_MINUTES` | 令牌签名与有效期 |
| `DEEPSEEK_API_KEY` / `DEEPSEEK_BASE_URL` | 上游接口凭据与地址 |
| `DEEPSEEK_MODEL_FLASH` / `DEEPSEEK_MODEL_PRO` | flash 与 v4 pro 档位对应的模型名 |
| `DEEPSEEK_TIMEOUT` / `DEEPSEEK_TEMPERATURE` | 超时与采样温度 |
| `DEEPSEEK_THINKING_FIELD` / `DEEPSEEK_THINKING_VALUE` | 深度思考开关字段与取值 |
| `MAX_HISTORY_MESSAGES` | 携带历史消息条数上限 |
| `WEB_SEARCH_PROVIDER` / `WEB_SEARCH_ENDPOINT` / `WEB_SEARCH_API_KEY` | 联网检索配置 |
| `WEB_SEARCH_TOP_K` / `WEB_SEARCH_TIMEOUT` | 检索条数与超时 |
| `CORS_ORIGINS` | 允许跨域来源 |

## 五、接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 服务状态、数据库连通性、模型档位、联网与思考能力开关 |
| POST | `/api/auth/register` | 注册返回令牌 |
| POST | `/api/auth/login` | 登录返回令牌 |
| GET | `/api/auth/me` | 当前用户 |
| GET | `/api/conversations` | 会话列表 |
| POST | `/api/conversations` | 新建会话 |
| PATCH | `/api/conversations/{id}` | 重命名会话 |
| DELETE | `/api/conversations/{id}` | 删除会话 |
| GET | `/api/conversations/{id}/messages` | 消息列表 |
| POST | `/api/chat` | 非流式对话 |
| POST | `/api/chat/stream` | 流式对话（SSE） |

除 `/api/health` 外均需 `Authorization: Bearer <token>`。

健康检查返回示例：

```json
{
  "status": "ok",
  "database": "ok",
  "model": "deepseek-chat",
  "api_key_configured": true,
  "models": [
    { "id": "flash", "label": "flash" },
    { "id": "pro", "label": "v4 pro" }
  ],
  "default_model": "flash",
  "web_search_configured": false,
  "web_search_provider": "tavily",
  "thinking_enabled": true
}
```

## 六、SSE 事件

`POST /api/chat/stream` 每帧为 `data: {"type": "...", ...}`。

| type | 说明 | 字段 |
| --- | --- | --- |
| `meta` | 流开始 | `conversation_id`、`title`、`model_label`、`thinking`、`web_search` |
| `notice` | 能力降级提示 | `code`、`message` |
| `reasoning` | 思考片段 | `delta` |
| `delta` | 回答片段 | `delta` |
| `error` | 上游错误 | `code`、`message` |
| `done` | 结束 | `conversation_id`、`title`、`message_id`、`saved` |

`notice` 的 `code` 取值：`web_search_unconfigured`、`web_search_failed`、`web_search_empty`、`thinking_unconfigured`。`error` 的 `code` 取值：`missing_api_key`、`upstream_error`。

响应头包含 `Cache-Control: no-cache, no-transform`、`Connection: keep-alive`、`X-Accel-Buffering: no`，避免中间层缓冲导致逐字输出失效。

## 七、实现要点

- 模型档位只在后端解析，前端仅看到 `flash` 与 `v4 pro`。
- 关闭深度思考时 `reasoning` 事件不转发，但思考内容仍写入 `messages.reasoning`。
- 联网搜索未配置或调用失败时返回空上下文并发送 `notice`，不影响回答主流程。
- 客户端断连时保存已生成的部分回答，避免会话记录丢失。
- 所有接口按 `user_id` 隔离，跨用户访问统一返回 404。
*（内容由AI生成，仅供参考）*
