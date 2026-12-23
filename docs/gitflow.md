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

# GitFlow 分支管理规范

本规范适用于 DeepSeek 聊天应用（React + FastAPI + MySQL）的全部代码与配置变更，定义 `main`、`dev`、`feature/<任务名>` 三类分支的职责、开发流程、合并规则、本地守卫与远程保护策略。

## 一、分支模型

项目只使用三类分支：

| 分支 | 角色 | 生命周期 | 代码来源 | 允许的操作 |
| --- | --- | --- | --- | --- |
| `main` | 主分支 / 生产分支，始终可部署 | 长期 | 只接受从 `dev` 发起的 PR 合并 | 禁止任何直接修改、本地提交、直接推送 |
| `dev` | 开发分支 / 集成分支 | 长期 | 合并自 `feature/<任务名>` | 接收 feature 合并、推送远程、发起 `dev -> main` 的 PR |
| `feature/<任务名>` | 功能分支，承载单个任务 | 临时，合并后删除 | 从最新 `dev` 新建 | 自由提交改动，自测后合并回本地 `dev` |

数据流向严格单向：

```
feature/<任务名>  ──本地 --no-ff 合并──▶  dev  ──推送 + PR──▶  main
```

## 二、必须严格遵守的四条规则

1. **`main` 禁止任何直接修改、本地提交、直接推送。** 远程 `main` 开启保护：不可删除、禁止直接 push，只能通过 PR 从 `dev` 合并。
2. **所有任务开发必须从 `dev` 分支新建 `feature/<任务名>` 分支**，命名规范为 `feature/任务名`。
3. **在 `feature` 分支完成开发、自测后，合并回本地 `dev`。**
4. **把本地 `dev` 推送到远程 `dev`，再发起 PR，将 `dev` 合并到 `main`。**

任何绕过上述流程的改动（包括文档、配置、`README`、`.gitignore`）一律不接受。

## 三、main 分支保护（远程）

远程仓库需对 `main` 配置以下 GitHub Branch Protection 规则。

### 3.1 一键配置脚本

仓库提供 `scripts/gitflow/protect-main.sh`，登录 GitHub CLI 后执行：

```bash
gh auth login
bash scripts/gitflow/protect-main.sh
```

脚本会通过 GitHub API 为 `main` 开启：

- Require a pull request before merging：所有变更必须经由 PR，禁止直接 push。
- Require branches to be up to date before merging：PR 合并前必须与 `main` 同步。
- Require status checks to pass：要求 `gitflow-guard` 检查通过。
- `enforce_admins: true`：规则对管理员同样生效，不可绕过。
- Disallow force pushes：禁止强推改写历史。
- Disallow deletions：禁止删除或改名 `main`。
- 允许的合并方式仅保留 `Create a merge commit`（关闭 Squash 与 Rebase），保留 `dev` 的功能合并历史。

评审人数默认 `REQUIRED_APPROVALS=0`（个人仓库可自行合并 PR）；多人协作时用 `REQUIRED_APPROVALS=1 bash scripts/gitflow/protect-main.sh` 开启至少 1 人评审。注意 PR 作者不能审批自己的 PR，单人仓库保持 `0`。

### 3.2 手动配置对照（GitHub 网页）

若暂不使用脚本，在仓库 `Settings -> Branches -> Branch protection rules` 为 `main` 添加规则：

| 设置项 | 值 |
| --- | --- |
| Require a pull request before merging | 开启 |
| Require approvals | 按团队规模设置（个人仓库可为 0） |
| Require branches to be up to date before merging | 开启 |
| Require status checks to pass | 开启，选择 `gitflow-guard` |
| Do not allow bypassing the above settings | 开启 |
| Restrict pushes that create matching branches | 开启（只允许 PR 合并） |
| Allow force pushes | 关闭 |
| Allow deletions | 关闭 |

### 3.3 PR 来源守卫（CI）

`.github/workflows/gitflow-guard.yml` 提供 `gitflow-guard` 状态检查：

- 任何直接推送到 `main` 的事件会直接失败（配合分支保护，直接推送本身已被拒绝）。
- 只有来源为本仓库 `dev` 分支、目标为 `main` 的 PR 才能通过；来自 `feature/*` 或其他分支的 PR 会被拒绝。

需先在仓库中合并该工作流后，PR 上才会出现 `gitflow-guard` 检查；因此首次启用保护时，建议先通过一次性 PR 将工作流与保护脚本带入 `main`，或临时在保护规则中不勾选该检查，待工作流生效后再勾选。

## 四、本地守卫（Git hooks）

仓库通过 `.githooks/` 提供版本化的本地 hooks，克隆仓库后执行一次即可启用：

```bash
bash scripts/gitflow/install-hooks.sh
```

脚本执行 `git config core.hooksPath .githooks`，启用的规则如下：

| Hook | 作用 |
| --- | --- |
| `pre-commit` | 禁止在 `main` 上提交；禁止在 `dev` 上直接提交（仅允许合并冲突解决提交）；校验当前分支只能是 `dev` 或 `feature/<任务名>`，且任务名仅含小写字母、数字、中划线、点、下划线 |
| `pre-merge-commit` | 禁止在本地 `main` 上执行 merge |
| `pre-rebase` | 禁止在 `main` 上执行 rebase 或改写历史 |
| `pre-push` | 禁止直接推送 `refs/heads/main`；禁止推送不符合规范的 feature 分支名或约定外的其他分支（标签可推送） |

本地 hooks 是第一道防线，远程分支保护才是 `main` 不可绕过的最终防线。

## 五、feature 分支规则

### 5.1 创建

所有功能开发、修复、重构、文档变更，一律从最新 `dev` 拉出 `feature/<任务名>`：

```bash
# 方式一：脚本（推荐）
bash scripts/gitflow/new-feature.sh gitflow-process

# 方式二：手动
git checkout dev
git pull --ff-only origin dev
git checkout -b feature/gitflow-process
```

禁止从 `main` 拉出 feature 分支，禁止从其他 feature 分支派生（避免链式依赖）。

### 5.2 命名规范

格式：`feature/<任务名>`。

- 必须使用斜杠前缀 `feature/`，任务名全小写，仅使用字母、数字、中划线（`.`、`_` 也允许），以字母或数字开头。
- 任务名应表达变更目的，长度不超过 32 个字符（完整分支名不超过 40 个字符）。
- 禁止 `feature/test`、`feature/tmp`、`feature/aaa` 等无意义命名。
- 禁止使用中划线扁平形式的 `feature-xxx` 命名。

| 范围前缀 | 适用内容 | 示例 |
| --- | --- | --- |
| `frontend` | 前端页面、组件、样式 | `feature/frontend-model-switch` |
| `backend` | 后端接口、鉴权、数据库 | `feature/backend-sse-stream` |
| `docs` | 文档 | `feature/docs-gitflow` |
| `deploy` | 容器化、编排、部署脚本 | `feature/deploy-docker-compose` |
| `chore` | 依赖、构建、配置调整 | `feature/chore-vite-upgrade` |

### 5.3 提交信息

采用 Conventional Commits：`<type>(<scope>): <subject>`。

| 字段 | 取值 |
| --- | --- |
| `type` | `feat`、`fix`、`docs`、`style`、`refactor`、`perf`、`test`、`build`、`chore` |
| `scope` | `frontend`、`backend`、`db`、`docker`、`docs`、`gitflow`（可省略） |
| `subject` | 一句话说明改了什么，不以句号结尾 |

示例：

```
feat(backend): 新增 SSE 流式对话接口
fix(frontend): 修复联网提示条首次发送不显示
docs(gitflow): 补充 GitFlow 分支与保护规范
build(docker): 新增前后端容器编排
```

禁止 `update`、`修改`、`1`、`.` 等无信息提交；单次提交只做一件事。

## 六、开发与合并流程（SOP）

### 6.1 在 feature 分支开发、自测

1. 按 5.1 从最新 `dev` 创建 `feature/<任务名>`。
2. 在 feature 分支完成开发，按 5.3 规范提交。
3. 合并回 `dev` 前完成自测：

   - [ ] 前端构建通过：`npm --prefix frontend run build`
   - [ ] 后端可启动（如 `python backend/run.py` 或 Docker 容器），`/api/health` 正常
   - [ ] 与本次改动相关的页面 / 接口验证通过
   - [ ] 涉及部署文件时：`docker compose --env-file .env.example config --quiet` 通过
   - [ ] 工作区无临时文件、日志、`.env`、构建产物等未跟踪或误提交内容

### 6.2 合并回本地 dev

```bash
# 方式一：脚本（自动执行前端构建与 compose 校验，再 --no-ff 合并并删除 feature 分支）
bash scripts/gitflow/finish-feature.sh

# 方式二：手动
git checkout dev
git fetch origin dev && git merge --ff-only origin/dev   # 同步远程 dev（离线时可跳过）
git merge --no-ff feature/gitflow-process -m "merge: feature/gitflow-process into dev"
git branch -d feature/gitflow-process
```

规则：

1. `feature` 合并回 `dev` 必须使用 `--no-ff`，保留功能分支的合并节点，便于回溯整块变更。
2. 冲突必须在 feature 分支或本地 `dev` 解决，禁止用 `git checkout --ours` / `--theirs` 整文件覆盖来“消除”冲突。
3. 合并后立即删除已合并的功能分支，不保留长期存在的已合并分支。
4. 阶段成果统一先进入 `dev`，禁止跳过 `dev` 直接进入 `main`。

### 6.3 推送 dev 并发起 PR（dev -> main）

```bash
# 方式一：脚本（推送 dev 后调用 gh 创建 PR）
bash scripts/gitflow/release-pr.sh "release: 描述本次发布内容"

# 方式二：手动
git push origin dev
gh pr create --base main --head dev \
  --title "release: 描述本次发布内容" \
  --body "变更内容、自测结果、配置/风险说明"
# 或在 GitHub 网页: Compare & pull request，base=main，compare=dev
```

PR 要求：

1. 源分支必须为 `dev`，目标分支必须为 `main`；禁止 `feature/* -> main` 的 PR。
2. 标题说明本次发布主题或版本，描述列出包含的功能、自测结果、配置变更与风险。
3. 等待 `gitflow-guard` 检查通过；多人协作时等待评审通过。
4. 使用 `Create a merge commit` 合并，禁止 `Squash` 与 `Rebase`。
5. 合并完成后可选打版本标签：`git tag -a v2.1.0 -m "发布 2.1.0" && git push origin v2.1.0`。
6. 合并后 `main` 与 `dev` 应保持一致；如出现偏差，以 `dev` 为准重新走 PR，禁止直接在 `main` 修补。

## 七、日常操作速查

| 场景 | 命令 |
| --- | --- |
| 启用本地守卫（克隆后一次） | `bash scripts/gitflow/install-hooks.sh` |
| 开始新任务 | `bash scripts/gitflow/new-feature.sh <任务名>` |
| 提交改动 | `git add <文件> && git commit -m "feat(scope): 说明"` |
| 同步 dev 到 feature 分支 | `git checkout feature/<任务名> && git fetch origin dev && git merge origin/dev` |
| 自测 | `npm --prefix frontend run build`；启动后端并检查 `/api/health` |
| 合并回本地 dev | `bash scripts/gitflow/finish-feature.sh` |
| 推送 dev 并创建发布 PR | `bash scripts/gitflow/release-pr.sh "<标题>"` |
| 配置远程 main 保护 | `bash scripts/gitflow/protect-main.sh` |
| 打版本标签 | `git tag -a v2.1.0 -m "发布 2.1.0" && git push origin v2.1.0` |

## 八、违规处理

| 违规行为 | 处理方式 |
| --- | --- |
| 在 `main` 上直接修改 / 提交 | 拒绝；回退该提交，改动重放到 `feature/<任务名>` 后走正常流程 |
| 直接 push / 强推覆盖 `main` | 远程保护应直接拒绝；如已发生，从最近一次正确标签或提交恢复，责任人说明原因 |
| 删除 `main` | 远程保护拒绝；如已发生，立即从镜像/本地最新正确引用恢复分支并开启保护 |
| `feature/*` 直接合并进 `main` | 拒绝合并，改为先合并 `dev`，再通过 `dev -> main` PR 发布 |
| 在 `dev` 上直接提交非合并改动 | 本地 hook 拒绝；将改动移至 `feature/<任务名>` 分支 |
| 提交含 `.env`、密钥、`node_modules` | 立即从历史移除并轮换泄露凭据 |
| 提交信息无意义 | 要求重写提交信息后再合并 |

## 九、初始化例外（已结束）

仓库建立时曾将初始化代码一次性提交到 `main`（`chore: 初始化基线`），并从 `main` 创建 `dev`。该例外仅适用于空仓库首次提交，现已结束；此后 `main` 不再接受任何直接提交，包括文档、配置与依赖升级。

## 十、与容器化部署的关系

`main` 分支对应生产镜像构建源，容器部署只允许基于 `main` 的提交构建。`docker-compose.yml`、两个 `Dockerfile`、部署用 `.env.example` 的变更同样遵循本规范：从 `dev` 拉 feature 分支，验证 `docker compose config` 通过后合并 `dev`，再随发布 PR 进入 `main`。

真实凭据（`.env`、数据库密码、API Key、JWT 密钥）永不入库，仅通过部署环境注入，详见 `docs/deploy.md`。
*（内容由AI生成，仅供参考）*
