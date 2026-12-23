# DeepSeek Chat 第二阶段实施计划

版本：v2.0
依赖文档：`docs/spec.md`
执行方式：vibe coding，按阶段顺序推进，每阶段结束做一次可验证检查
编写日期：2026-12-23

## 1. 阶段划分

| 阶段 | 主题 | 主要产出 | 完成判据 |
| --- | --- | --- | --- |
| P0 | 文档与基线确认 | `docs/spec.md`、`docs/plan.md` | 文档评审通过，配置项与事件协议定稿 |
| P1 | 配置与数据层 | `config.py`、`models.py`、`schemas.py`、`sql/init.sql`、`sql/migrate_v2.sql`、`.env.example` | 应用可启动，健康检查返回新字段 |
| P2 | 上游流式与检索客户端 | `deepseek_client.py`、`web_search.py` | 单测脚本可打印增量与检索状态 |
| P3 | SSE 接口实现 | `main.py` 新增 `/api/chat/stream` | `curl -N` 可见多帧增量与 `done` |
| P4 | 前端接口层 | `api.js` 增加 `streamChat` | 解析器对分帧、粘帧、非 JSON 帧均不崩 |
| P5 | 前端交互层 | `App.jsx`、`ChatHeader.jsx`、`Composer.jsx`、`MessageList.jsx`、`Sidebar.jsx`、`styles.css` | 五类交互在浏览器可用 |
| P6 | 联调与验收 | 验证记录 | 规格文档第 8 节全部通过 |
| P7 | 文档收尾 | `README.md`、`backend/README.md` | 迁移与配置说明完整 |

## 2. 文件级改动清单

### 2.1 新增

- `docs/spec.md`：规格设计文档。
- `docs/plan.md`：本实施计划。
- `backend/app/web_search.py`：检索网关与配置判定。
- `backend/sql/migrate_v2.sql`：`messages.reasoning` 列升级脚本。
- `frontend/src/components/ModelSwitch.jsx`：模型档位下拉（如复用顶栏可省略）。

### 2.2 修改

- `backend/app/config.py`：新增模型档位、思考参数、检索配置项与派生属性。
- `backend/app/schemas.py`：`ChatRequest` 增 `thinking`、`model`；新增 `StreamChatRequest`；`MessageOut` 增 `reasoning`；`HealthResponse` 增 `models`、`default_model`、`web_search_configured`、`web_search_provider`、`thinking_enabled`。
- `backend/app/models.py`：`Message` 增 `reasoning` 列。
- `backend/app/crud.py`：`add_message` 支持 `reasoning` 写入。
- `backend/app/deepseek_client.py`：新增 `stream_chat_completion`，保留旧 `chat_completion` 供兼容。
- `backend/app/main.py`：新增 SSE 路由、放宽超时、健康检查扩展。
- `backend/.env.example`：追加新配置占位。
- `backend/sql/init.sql`：`messages` 建表语句加入 `reasoning`。
- `frontend/src/api.js`：新增 `streamChat`、`saveModel`、`loadModel`。
- `frontend/src/App.jsx`：流式编排、模型与开关状态、中断、notice。
- `frontend/src/components/ChatHeader.jsx`：模型下拉。
- `frontend/src/components/Composer.jsx`：深度思考开关、停止生成按钮。
- `frontend/src/components/MessageList.jsx`：流式光标、思考折叠块。
- `frontend/src/components/Sidebar.jsx`：重命名行内编辑。
- `frontend/src/styles.css`：新增对应样式。
- `README.md`、`backend/README.md`：第二阶段能力与升级步骤。

## 3. 实施步骤

### P1 配置与数据层

1. `config.py` 增字段：`deepseek_model_flash`、`deepseek_model_pro`、`deepseek_thinking_field`、`deepseek_thinking_value`、`web_search_provider`、`web_search_endpoint`、`web_search_api_key`、`web_search_top_k`、`web_search_timeout`。
2. 派生属性 `model_options` 返回 `[{"id": "flash", "label": "flash", "model": ...}, ...]`，`resolve_model(alias)` 把 `flash` / `pro` 映射为实际模型名，非法值抛错。
3. `models.py` 的 `Message` 增 `reasoning = Column(Text, nullable=True)`。
4. `sql/init.sql` 建表语句补齐该列；`sql/migrate_v2.sql` 使用 `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` 兼容写法（MySQL 8 用存储过程或先查 `information_schema`，本计划采用 `ADD COLUMN` + 手工判断提示）。
5. `schemas.py` 按规格补齐字段，`model` 用 `Literal["flash", "pro"]` 约束。

检查点：`python -c "from app.config import settings; print(settings.model_options)"` 正常输出。

### P2 上游流式与检索

1. `deepseek_client.stream_chat_completion` 使用 `httpx.AsyncClient.stream("POST", ...)`，`aiter_lines()` 逐行解析，剥掉 `data: ` 前缀，跳过 `[DONE]`。
2. 解析 `delta.content` 与 `delta.reasoning_content`（兼容 `reasoning` 字段名），产出元组生成器。
3. `web_search.is_configured()`、`async search()`、`format_context(results)`（生成带序号的引用块）。
4. 检索失败仅记录日志并返回空列表，由调用方决定是否发 `notice`。

检查点：脚本直接调用生成器，打印前若干增量；无凭据时 `is_configured()` 返回 False。

### P3 SSE 接口

1. 新增 `POST /api/chat/stream`，返回 `StreamingResponse(media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no", "Connection": "keep-alive"})`。
2. 生成器内部顺序：`meta` →（检索未配置 `notice`）→ 循环 `reasoning` / `delta` → 落库 → `done`。
3. 异常分支：`DeepSeekError` → `error` 帧；`asyncio.CancelledError` / 客户端断开 → 落库 + 直接结束。
4. 落库统一在 `finally` 中执行一次，避免重复插入。

检查点：`curl -N -X POST http://127.0.0.1:8000/api/chat/stream -H "Authorization: Bearer <token>" -H "Content-Type: application/json" -d '{"content":"hi","model":"flash"}'` 输出多帧。

### P4 前端接口层

1. `streamChat` 使用 `fetch` + `AbortController`，不设整体超时；仅在建立连接阶段设置信号。
2. 分帧器保留残留缓冲，处理 `\r\n` 与连续空行。
3. 事件 JSON 解析失败时跳过该帧并记录，不影响后续帧。

检查点：Node 端或浏览器控制台调试函数可打印事件序列。

### P5 前端交互

1. `App.jsx` 引入 `modelId`、`thinking`、`streaming` 状态，`localStorage` 持久化模型档位。
2. 发送走 `streamChat`，占位消息 `id` 以 `stream-` 开头，`done` 后与后端消息列表对齐。
3. 中断通过 `abortController.abort()`，随后延时对齐消息列表。
4. `Composer` 在 `pending` 时展示停止按钮，新增"深度思考"开关按钮。
5. `ChatHeader` 模型下拉，点击外部关闭。
6. `MessageList` 渲染 `reasoning` 折叠块与流式光标。
7. `Sidebar` 行内重命名，调用 `renameConversation` 后刷新列表并同步顶栏标题。

检查点：`npm run build` 通过，`npm run dev` 下人工走查五类交互。

### P6 联调与验收

1. 启动后端与前端，健康检查确认模型档位与检索配置状态。
2. 流式渲染观察字数递增；中途停止；刷新验证落库。
3. 会话新建/重命名/删除逐一验证，并核对数据库。
4. 深度思考开关对比输出结构差异（上游是否返回思考增量取决于配置的模型）。
5. 联网开关在未配置凭据下的提示文案与正常出答。
6. 模型切换观察请求体与实际模型标识（通过后端日志）。

### P7 文档收尾

1. `README.md` 增补第二阶段能力清单与 `.env` 新增项说明。
2. `backend/README.md` 增补 SSE 事件协议、迁移脚本执行方式。
3. 源码注释扫描，确认 0 命中。

## 4. 验证方案

| 编号 | 验证项 | 方法 | 期望 |
| --- | --- | --- | --- |
| V1 | SSE 多帧 | `curl -N` + 后端日志 | 至少 3 帧 `delta`，末帧 `done` |
| V2 | 逐字渲染 | 浏览器观察 | 文本分段增长，非一次性 |
| V3 | 中断 | 生成中点击停止 | 停止增长，`done.interrupted` 落库可见 |
| V4 | 会话列表/新建 | 新建对话并发消息 | 列表出现新项并按时间分组 |
| V5 | 重命名 | 行内编辑后回车 | 列表与顶栏同步，刷新仍生效 |
| V6 | 删除 | 点击删除 | 项消失，选中态清空 |
| V7 | 深度思考 | 开关前后对比 | 开启出现思考块，关闭无 |
| V8 | 联网未配置 | 开启开关发送 | info 提示 + 正常回答，无堆栈 |
| V9 | 模型切换 | 切换后发送 | 后端日志模型标识随之变化 |
| V10 | 构建与注释 | `npm run build`、注释扫描脚本 | 构建成功，0 命中 |

## 5. 风险与应对

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| 上游不支持思考参数 | 开启深思考无思考内容 | 按配置决定是否附加字段，未返回思考增量时仅显示正文，不报错 |
| 上游不支持 `reasoning_content` | 思考块为空 | 前端按"无思考内容"处理，隐藏空块 |
| 代理缓冲导致非流式 | 前端一次性出现整段 | 响应头设置 `X-Accel-Buffering: no`；Vite 代理开发环境直连后端 |
| 已有数据库缺 `reasoning` 列 | 写入报错 | 提供 `migrate_v2.sql`，启动日志提示执行 |
| 中断竞态导致重复消息 | 会话出现两条回复 | 落库在 `finally` 单点执行，前端 `done` 后全量对齐 |
| 长连接超时 | 生成中途断开 | `DEEPSEEK_TIMEOUT` 调到 120 秒，前端不设整体超时 |

## 6. 交付物

- `docs/spec.md`、`docs/plan.md`
- 后端：`config.py`、`models.py`、`schemas.py`、`crud.py`、`deepseek_client.py`、`web_search.py`、`main.py`、`sql/init.sql`、`sql/migrate_v2.sql`、`.env.example`
- 前端：`api.js`、`App.jsx`、`ChatHeader.jsx`、`Composer.jsx`、`MessageList.jsx`、`Sidebar.jsx`、`styles.css`
- 文档：根 `README.md`、`backend/README.md`
- 验证记录：见本次交付说明中的实测结果
