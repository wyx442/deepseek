#!/usr/bin/env bash
# 推送本地 dev 到远程，并创建 dev -> main 的 Pull Request。
# 用法: bash scripts/gitflow/release-pr.sh [PR 标题]
# 前置条件: 已登录 GitHub CLI (gh auth login)，且当前在干净的 dev 分支。
set -euo pipefail

repo_root="$(git rev-parse --show-toplevel)"
cd "$repo_root"

branch="$(git branch --show-current)"
if [ "$branch" != "dev" ]; then
  echo "✖ [gitflow] 只能在 dev 分支发起发布 PR（当前: ${branch:-detached HEAD}）。" >&2
  exit 1
fi

if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "✖ [gitflow] 工作区存在未提交改动，请先提交或清理。" >&2
  git status --short >&2
  exit 1
fi

if [ "$(git rev-list --count main..dev)" -eq 0 ]; then
  echo "✖ [gitflow] dev 相对 main 没有新的提交，无需发起 PR。" >&2
  exit 1
fi

if ! command -v gh >/dev/null 2>&1; then
  echo "✖ [gitflow] 未找到 GitHub CLI (gh)，请安装并执行 gh auth login 后重试。" >&2
  exit 1
fi

title="${1:-release: dev -> main}"

echo "[gitflow] 推送 dev 到远程..."
git push -u origin dev

echo "[gitflow] 创建 Pull Request: dev -> main..."
gh pr create \
  --base main \
  --head dev \
  --title "$title" \
  --body "## 变更内容
-

## 自测结果
- [ ] 前端 \`npm run build\` 通过
- [ ] 后端可启动，\`/api/health\` 正常
- [ ] 关键接口 / 页面验证通过
- [ ] Docker Compose 配置校验通过（如涉及部署文件）

## 配置 / 风险说明
-
"
