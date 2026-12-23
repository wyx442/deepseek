---
AIGC:
    Label: "1"
    ContentProducer: 001191440300708461136T1XGW3
    ProduceID: 59d05ee4f48f06683c4e105b14d4c4f9_ea360728fe9c11f1a246525400de85a5
    ReservedCode1: CZeaHPOk0wkdSABj3Kj9g6aIjY9x9GHdGj+hKGsew+9HdJiDD7lHmRgkgjidzlEUT+wVTYv+0YZT9HKYCeFZ7dl8hxgpdznQ55GaY+uDdQXHP8LM8wmtFbbZEjgHAkH6qufdZm82rviTeBdud5prDtA5tO2ouWD0hQguhbQKBrgg5K7EXMbi1J60qT4=
    ContentPropagator: 001191440300708461136T1XGW3
    PropagateID: 59d05ee4f48f06683c4e105b14d4c4f9_ea360728fe9c11f1a246525400de85a5
    ReservedCode2: CZeaHPOk0wkdSABj3Kj9g6aIjY9x9GHdGj+hKGsew+9HdJiDD7lHmRgkgjidzlEUT+wVTYv+0YZT9HKYCeFZ7dl8hxgpdznQ55GaY+uDdQXHP8LM8wmtFbbZEjgHAkH6qufdZm82rviTeBdud5prDtA5tO2ouWD0hQguhbQKBrgg5K7EXMbi1J60qT4=
---

# Gitflow 分支管理规范

本规范适用于 DeepSeek 聊天应用（React + FastAPI + MySQL）的全部代码与配置变更，包含分支模型、命名约定、合并规则、发布流程与保护策略。

## 一、分支模型

项目采用三分支模型，长期分支两个（`main`、`dev`），临时分支一类（`feature/*`）。

| 分支 | 角色 | 生命周期 | 代码来源 | 允许的操作 |
| --- | --- | --- | --- | --- |
| `main` | 生产分支，始终可部署 | 长期 | 只接受来自 `dev` 的 PR | 只读合并，禁止直接修改、提交、推送 |
| `dev` | 集成分支，日常开发汇总 | 长期 | 合并自 `feature/*` | 接受 PR 或本地合并，可推送远程 |
| `feature/*` | 功能开发分支 | 临时，合并后删除 | 从 `dev` 新建 | 自由提交与推送，最终合并回 `dev` |

数据流向严格单向：

```
feature/xxx  ──合并──▶  dev  ──PR──▶  main
```

`main` 不接受来自 `feature/*` 的直接合并，`dev` 不接受来自 `main` 的反向合并（除紧急回滚外，需单独评审）。

## 二、main 分支的强制约束

`main` 是全项目唯一代表生产状态的分支，必须始终满足「可构建、可部署、可回溯」三个条件。

禁止行为：

1. 禁止在 `main` 上直接 `git commit`，禁止 `git push origin main` 推送本地提交。
2. 禁止在 `main` 上直接修改文件，包括文档、配置、`README`、`.gitignore`。
3. 禁止 `git rebase`、`git reset --hard`、`git push --force` 改写 `main` 历史。
4. 禁止将 `feature/*` 分支直接合并进 `main`。
5. 禁止删除或改名 `main` 分支。

远程仓库需对 `main` 开启保护规则：

- 要求 Pull Request 合并，禁止直接推送（`Require a pull request before merging`）。
- 至少 1 名评审通过方可合并（`Require approvals: 1`）。
- 要求分支在合并前与 `main` 同步（`Require branches to be up to date`）。
- 要求状态检查通过（构建、静态检查）。
- 禁止强推与删除（`Do not allow force pushes`、`Do not allow deletions`）。
- 规则对所有用户生效，管理员同样受限（`Do not allow bypassing`）。

## 三、dev 分支的强制约束

1. `dev` 是唯一允许日常提交集成的长期分支。
2. `dev` 必须保持可运行：合并前需本地启动前后端完成基本验证。
3. 禁止直接向 `dev` 提交与功能无关的临时文件、日志、`.env`、构建产物。
4. `dev` 合并 `feature/*` 后必须可构建（`npm run build`、后端可启动）。
5. `dev` 向 `main` 发起 PR 前，需确认 `dev` 已包含全部待发布功能，且验证通过。

## 四、feature 分支规则

### 4.1 创建

所有功能开发、修复、重构、文档变更，一律从最新的 `dev` 拉出 `feature/*`：

```bash
git checkout dev
git pull origin dev
git checkout -b feature/backend-stream-fix
```

禁止从 `main` 拉出 `feature/*`，禁止从其他 `feature/*` 派生（避免链式依赖）。

### 4.2 命名约定

格式：`feature/<范围>-<简短描述>`，全部小写，单词用中划线连接，长度不超过 40 个字符。

| 范围前缀 | 适用内容 | 示例 |
| --- | --- | --- |
| `frontend` | 前端页面、组件、样式 | `feature/frontend-model-switch` |
| `backend` | 后端接口、鉴权、数据库 | `feature/backend-sse-stream` |
| `docs` | 文档 | `feature/docs-gitflow` |
| `deploy` | 容器化、编排、部署脚本 | `feature/deploy-docker-compose` |
| `chore` | 依赖、构建、配置调整 | `feature/chore-vite-upgrade` |

描述部分要求能表达变更目的，禁止使用 `feature/test`、`feature/tmp`、`feature/aaa` 这类无意义命名。

### 4.3 提交信息

采用 Conventional Commits：

```
<type>(<scope>): <subject>
```

| 字段 | 取值 |
| --- | --- |
| `type` | `feat`、`fix`、`docs`、`style`、`refactor`、`perf`、`test`、`build`、`chore` |
| `scope` | `frontend`、`backend`、`db`、`docker`、`docs`（可省略） |
| `subject` | 中文或英文均可，一句话说明改了什么，不以句号结尾 |

示例：

```
feat(backend): 新增 SSE 流式对话接口
fix(frontend): 修复联网提示条首次发送不显示
docs: 补充 gitflow 分支规范
build(docker): 新增前后端容器编排
```

禁止提交信息为 `update`、`修改`、`1`、`.` 等无信息内容；单次提交只做一件事，禁止把多个不相关改动混在一个提交里。

### 4.4 合并回 dev

功能完成后，先在本地更新 `dev` 并解决冲突，再合并：

```bash
git checkout dev
git pull origin dev
git merge --no-ff feature/backend-stream-fix
git push origin dev
git branch -d feature/backend-stream-fix
```

规则：

1. `feature/*` 合并回 `dev` 必须使用 `--no-ff`，保留功能分支的合并节点，便于回溯整块变更。
2. 冲突必须在功能分支或本地 `dev` 解决，禁止用 `git checkout --ours`、`git checkout --theirs` 整文件覆盖来「消除」冲突。
3. 合并前需自测：前端 `npm run build` 通过、后端可启动、接口可访问。
4. 合并后立即删除功能分支（本地与远程），不保留长期存在的已合并分支。
5. 若功能被取消，删除分支并说明原因，禁止半成品遗留在 `dev`。

## 五、发布流程（dev 合并 main）

1. 确认 `dev` 状态：本地拉取最新 `dev`，完整跑一次验证（前端构建、后端启动、健康检查、关键接口）。
2. 推送 `dev` 到远程：`git push origin dev`。
3. 在远程仓库发起 Pull Request，源分支 `dev`，目标分支 `main`，标题按 `<版本或主题>` 命名，描述中列出本次包含的功能、验证结果、配置变更。
4. 评审通过且状态检查全部通过后，使用 `Create a merge commit` 方式合并，禁止 `Squash`（需保留 `dev` 的功能合并历史）与 `Rebase`。
5. 合并完成后在 `main` 打标签：`git tag -a v2.1.0 -m "发布 2.1.0"`，`git push origin v2.1.0`。
6. 合并后 `main` 与 `dev` 应保持一致，如出现偏差以 `dev` 为准重新走 PR。

## 六、初始化例外（仅一次）

项目首次纳入版本管理时，仓库尚不存在任何分支，无法从 `dev` 拉出功能分支。因此允许一次性例外：

1. 在项目根执行 `git init`，默认分支命名 `main`。
2. 将当前完整代码作为基线一次性提交到 `main`，提交信息标注为 `chore: 初始化基线`。
3. 从 `main` 创建 `dev` 分支并推送远程。
4. 此后的所有变更严格按本规范执行，`main` 不再接受任何直接提交。

该例外仅适用于空仓库首次提交，不适用于任何后续内容（包括文档、配置、依赖升级）。

## 七、日常操作速查

| 场景 | 命令 |
| --- | --- |
| 开始新功能 | `git checkout dev && git pull && git checkout -b feature/scope-name` |
| 提交改动 | `git add <文件> && git commit -m "feat(scope): 说明"` |
| 同步 dev 最新代码到功能分支 | `git checkout feature/scope-name && git merge dev` |
| 合并回 dev | `git checkout dev && git merge --no-ff feature/scope-name` |
| 推送 dev | `git push origin dev` |
| 发布到 main | 远程发起 PR：`dev` → `main`，评审通过后 merge commit |
| 打版本标签 | `git tag -a v2.1.0 -m "发布 2.1.0" && git push origin v2.1.0` |

## 八、违规处理

| 违规行为 | 处理方式 |
| --- | --- |
| 在 `main` 上直接提交 | 回退该提交，改动重放到 `feature/*` 后走正常流程 |
| 强推覆盖 `main` | 从最近一次正确标签或提交恢复，责任人说明原因 |
| `feature/*` 直接合并进 `main` | 拒绝合并，改为先合并 `dev` |
| 提交含 `.env`、密钥、`node_modules` | 立即从历史移除并轮换泄露凭据 |
| 提交信息无意义 | 要求重写提交信息后再合并 |

## 九、与容器化部署的关系

`main` 分支对应生产镜像构建源，容器部署只允许基于 `main` 的提交构建。`docker-compose.yml`、两个 `Dockerfile`、部署用 `.env.example` 的变更同样遵循本规范：从 `dev` 拉功能分支，验证 `docker compose config` 通过后合并 `dev`，再随发布 PR 进入 `main`。

真实凭据（`.env`、数据库密码、API Key、JWT 密钥）永不入库，仅通过部署环境注入，详见 `docs/deploy.md`。
*（内容由AI生成，仅供参考）*
