# DeepSeek Chat 第二阶段规格设计文档

版本：v2.0
适用范围：`C:\Users\86178\Desktop\Deepseek`（React + Vite 前端 / FastAPI + MySQL 后端）
编写日期：2026-12-23

## 1. 目标与范围

### 1.1 阶段目标

在已完成的第一阶段（登录注册、用户隔离、会话与消息基础 CRUD、非流式对话）之上，交付以下能力：

1. 全链路 SSE 流式输出：后端逐块转发上游增量，前端逐字渲染，生成过程可中断。
2. 会话管理完善：会话列表、新建、删除、重命名四类操作在界面全部可用且落库。
3. 深度思考开关：用户可在输入区开启/关闭，开启后上游请求携带配置化的思考参数，思考内容单独展示。
4. 联网搜索开关：用户可开启，开启且已配置检索凭据时把检索结果注入提示词；未配置凭据时界面明确提示，不报错、不崩溃。
5. 模型自主切换：界面展示 `flash` 与 `v4 pro` 两档，后端实际模型名由 `.env` 提供，代码内不写死。

### 1.2 约束

- 代码（`.py` / `.js` / `.jsx` / `.css`）不写任何注释。
- 不提交任何真实凭据：DeepSeek API Key、MySQL 密码、检索服务凭据仅以占位形式出现在 `.env.example`。
- 界面模型名固定为 `flash` / `v4 pro`；后端模型标识不得出现在用户可见文案中。
- 沿用第一阶段登录态与按用户隔离的会话数据。

### 1.3 不在本阶段范围

- 附件上传与解析；文件级多模态输入。
- 多轮工具调用（function calling）与插件编排。
- 会话搜索、导出、分享。

## 2. 总体架构

```
浏览器 (React)
  ├─ AuthPage / Sidebar / ChatHeader / MessageList / Composer
  └─ api.js  ── fetch + ReadableStream 解析 SSE ──┐
                                                  │ HTTP (Authorization: Bearer JWT)
                                                  ▼
FastAPI (backend/app/main.py)
  ├─ /api/auth/*            登录注册与当前用户
  ├─ /api/conversations/*   会话 CRUD / 消息读取
  ├─ /api/health            健康检查（含模型档位与联网检索状态）
  └─ /api/chat/stream       SSE 流式对话（新增）
        ├─ crud.py           会话与消息持久化
        ├─ web_search.py     联网检索网关（可缺省）
        └─ deepseek_client.py 上游流式调用与增量解析
                                  │
                                  ▼
                        上游 Chat Completions (stream=true)
```

## 3. 配置设计（全部经 `.env`）

| 配置项 | 默认值 | 说明 |
| --- | --- | --- |
| `DEEPSEEK_API_KEY` | 空 | 上游对话凭据，为空时聊天返回明确错误 |
| `DEEPSEEK_BASE_URL` | `https://api.deepseek.com` | 上游地址，保留可替换余地 |
| `DEEPSEEK_MODEL_FLASH` | `deepseek-chat` | 界面 `flash` 对应的实际模型名 |
| `DEEPSEEK_MODEL_PRO` | `deepseek-chat` | 界面 `v4 pro` 对应的实际模型名 |
| `DEEPSEEK_TIMEOUT` | `120` | 上游超时（秒），流式场景需放大 |
| `DEEPSEEK_SYSTEM_PROMPT` | 内置英文提示 | 基础系统提示 |
| `DEEPSEEK_THINKING_FIELD` | `thinking` | 开启深度思考时附加到请求体的字段名，留空则不附加 |
| `DEEPSEEK_THINKING_VALUE` | `enabled` | 上述字段的取值，非布尔类型由上游决定 |
| `MAX_HISTORY_MESSAGES` | `20` | 组装历史消息的条数上限 |
| `WEB_SEARCH_PROVIDER` | `tavily` | 检索服务标识，仅用于日志与提示 |
| `WEB_SEARCH_ENDPOINT` | 空 | 检索接口地址，为空视为未配置 |
| `WEB_SEARCH_API_KEY` | 空 | 检索凭据，为空视为未配置 |
| `WEB_SEARCH_TOP_K` | `5` | 注入的检索结果条数 |
| `WEB_SEARCH_TIMEOUT` | `15` | 检索超时（秒） |

说明：`DEEPSEEK_MODEL_FLASH` 与 `DEEPSEEK_MODEL_PRO` 允许配置为同一值（占位场景下常见），此时两档回复内容一致，但请求链路、参数与前端展示仍完整区分。

## 4. 后端接口设计

### 4.1 `POST /api/chat/stream`（新增，核心）

请求头：`Authorization: Bearer <JWT>`、`Content-Type: application/json`、`Accept: text/event-stream`

请求体：

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `conversation_id` | int \| null | 否 | 空表示新建会话 |
| `content` | string | 是 | 用户输入，去空白后不得为空 |
| `title_hint` | string \| null | 否 | 首轮标题提示 |
| `web_search` | bool | 否 | 联网搜索开关 |
| `thinking` | bool | 否 | 深度思考开关 |
| `model` | string | 否 | `flash` 或 `pro`，缺省 `flash`，非法值返回 422 |

响应：`text/event-stream`，标准 SSE 帧，每帧 `data: <json>\n\n`，事件体形如：

| `type` | 载荷 | 时序 |
| --- | --- | --- |
| `meta` | `conversation_id`、`title`、`model_label`、`thinking`、`web_search` | 首帧 |
| `notice` | `code`、`message` | 联网检索未配置、检索失败、上游思考参数被忽略等降级场景 |
| `reasoning` | `delta` | 上游返回思考增量时 |
| `delta` | `delta` | 正文增量，可多次 |
| `done` | `conversation_id`、`title`、`message_id`、`interrupted`、`saved` | 末帧 |
| `error` | `code`、`message` | 上游异常、凭据缺失等 |

实现要点：

1. 首帧之前完成会话准备：校验内容、加载或新建会话、写入用户消息、首轮生成标题。
2. 组装历史消息（`MAX_HISTORY_MESSAGES`）后调用上游，`stream=true`，逐行解析 `data: {...}`，提取 `choices[0].delta.content` 与 `choices[0].delta.reasoning_content`。
3. 正文增量即时下发；思考增量走 `reasoning` 事件，不混入正文。
4. 结束或中断时把累积正文与思考内容写入 `messages` 表，`done` 帧回报 `saved`。
5. 客户端中断：捕获 `asyncio.CancelledError` 与 `request.is_disconnected()`，同样落库已生成内容，`done.interrupted=true`。
6. 凭据缺失（`DEEPSEEK_API_KEY` 为空）：发 `error` 帧，`code=missing_api_key`，HTTP 状态仍为 200（SSE 已开始），前端据事件提示。
7. 上游非 200：读取响应文本摘要，发 `error` 帧，`code=upstream_error`。

### 4.2 `GET /api/health`（扩展）

在原有 `status` / `database` / `model` / `api_key_configured` 基础上新增：

- `models`：`[{"id": "flash", "label": "flash"}, {"id": "pro", "label": "v4 pro"}]`
- `default_model`：`flash`
- `web_search_configured`：bool
- `web_search_provider`：字符串
- `thinking_enabled`：bool（是否配置了思考参数字段）

`model` 字段改为返回当前默认档位的实际模型名，仅供调试，不参与界面展示。

### 4.3 会话接口（沿用，补充校验）

- `GET /api/conversations`：按 `updated_at` 倒序。
- `POST /api/conversations`：新建空会话。
- `PATCH /api/conversations/{id}`：重命名，标题去空白后 1~60 字，空标题返回 422。
- `DELETE /api/conversations/{id}`：级联删除消息。
- 跨用户访问一律 404。

### 4.4 消息模型变更

`messages` 表新增列 `reasoning MEDIUMTEXT NULL`，用于归档深度思考内容，历史消息可回放思考折叠块。同步更新 `sql/init.sql`，并提供 `sql/migrate_v2.sql` 供已建库升级。

## 5. 上游与检索客户端设计

### 5.1 `deepseek_client.stream_chat_completion`

签名：`async def stream_chat_completion(messages, *, model: str, thinking: bool, extra_system: str = "")`，以异步生成器形式产出 `("reasoning", str)` / `("delta", str)`。

- 系统提示 = `DEEPSEEK_SYSTEM_PROMPT` + 检索上下文（若命中）+ `extra_system`。
- 请求体：`{"model": model, "messages": [...], "stream": True, "temperature": 1.0}`，`thinking=True` 且 `DEEPSEEK_THINKING_FIELD` 非空时追加 `{field: value}`。
- 使用 `httpx.AsyncClient.stream`，`timeout` 取 `DEEPSEEK_TIMEOUT`。
- 增量文本为空（如仅心跳、仅 `[DONE]`）时跳过。

### 5.2 `web_search`

- `is_configured()`：`endpoint` 与 `api_key` 均非空才为真。
- `async search(query, top_k)`：POST 到 `WEB_SEARCH_ENDPOINT`，`Authorization: Bearer <key>`，请求体 `{"query": ..., "max_results": top_k}`；解析兼容 `results` 列表中的 `title` / `url` / `content` 或 `snippet` 字段。
- 返回 `list[{"title", "url", "snippet"}]`；任何异常由调用方捕获并降级为 `notice`，不得抛出到 SSE 之外。

## 6. 前端设计

### 6.1 状态与数据流（`App.jsx`）

新增状态：`modelId`（`flash` / `pro`，持久化到 `localStorage` 键 `deepseek_model`）、`thinking`、`streaming`（含 `abort` 引用）、`notice`。

发送流程：

1. 插入用户临时消息，追加一条空的 assistant 占位消息（`id` 以 `stream-` 前缀标识）。
2. 调用 `streamChat`，逐事件更新占位消息：`reasoning` 追加到 `reasoning` 字段，`delta` 追加到 `content`。
3. `meta` 事件到达后立即写入 `activeId`，并刷新会话列表（首轮出现新标题）。
4. `done` 到达后以服务端消息列表为准做一次对齐，避免临时 id 残留。
5. `error` 事件：保留已渲染内容并在气泡下方标注错误，同时 toast 提示。
6. `notice` 事件：以 info 级 toast 提示（例如联网未配置）。

中断流程：`abortController.abort()` → 立即停止渲染并移除"生成中"标记 → 延迟 500ms 拉取消息列表，拿到后端落库的部分内容。

### 6.2 `api.js`

新增 `streamChat({...}, { signal, onEvent })`：

- 手动拼接 `Authorization` 与 `Accept: text/event-stream`，不用统一 `request`（避免整体超时中断长流）。
- 读取 `response.body.getReader()`，按 `\n\n` 切帧，`data: ` 后 JSON 解析，按 `type` 回调。
- 401 时清除令牌并派发 `deepseek:auth-expired`。
- `AbortError` 单独识别为"已停止生成"，不作为异常抛出。

同时新增 `renameConversation` 的界面调用（接口已存在）。

### 6.3 组件改动

| 组件 | 改动 |
| --- | --- |
| `ChatHeader` | 模型下拉，展示 `flash` / `v4 pro`，点击切换并即时生效 |
| `Composer` | 新增"深度思考"开关；`pending` 时发送按钮变为"停止生成"；联网搜索未配置时点击给出提示 |
| `MessageList` | 支持流式光标；思考内容折叠块（生成中默认展开，完成后折叠为"已深度思考"） |
| `Sidebar` | 每项新增重命名按钮，行内输入框，Enter 保存 / Esc 取消 / 失焦保存 |
| `App` | 编排模型与开关状态、流式消息、中断、notice |

### 6.4 交互提示文案

- 联网未配置：`联网搜索未配置检索凭据，本次回答不使用联网检索，可在 backend/.env 中补充 WEB_SEARCH_ENDPOINT 与 WEB_SEARCH_API_KEY`
- 未配置对话凭据：`未配置 DEEPSEEK_API_KEY，无法调用模型，请在 backend/.env 中填写`
- 已停止：`已停止生成`

## 7. 错误与降级矩阵

| 场景 | 后端行为 | 前端表现 |
| --- | --- | --- |
| 未登录 / 令牌失效 | 401 | 清理令牌，返回登录页并提示 |
| 内容为空 | 422 | 输入校验拦截，不发送 |
| 会话不存在或非本人 | 404 | toast 提示"会话不存在" |
| `DEEPSEEK_API_KEY` 为空 | SSE `error` 帧 | 气泡内提示缺配置，保留用户消息 |
| 上游超时 / 非 200 | SSE `error` 帧 | 气泡内标注错误，已生成内容保留 |
| 联网未配置但开关开启 | `notice` 帧 + 正常回答 | info 提示，不中断对话 |
| 检索服务异常 | `notice` 帧 + 正常回答 | info 提示"联网检索失败，已按普通回答处理" |
| 用户中途停止 | 保存已生成内容，`interrupted=true` | 停止动画，显示已生成文本 |

## 8. 验收标准

1. `POST /api/chat/stream` 在 `curl -N` 下可见多帧 `delta`，且末帧 `done` 携带 `message_id`。
2. 浏览器中回复逐字出现，非一次性整段；点击停止后 1 秒内停止增长，刷新页面可见已保存的部分内容。
3. 会话列表在首轮对话后出现新标题；重命名后列表与顶栏同步；删除后列表移除且选中态清空；新建对话清空消息区。
4. 深度思考开启时出现思考折叠块，关闭时不出现。
5. 联网开关开启且未配置凭据时，界面出现明确提示，对话正常完成，无异常堆栈。
6. 切换 `flash` / `v4 pro` 后，请求体 `model` 字段分别为配置值，界面文案只出现档位名。
7. `frontend` 构建通过；源码注释扫描 0 命中。
