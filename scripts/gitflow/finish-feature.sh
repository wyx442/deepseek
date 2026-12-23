#!/usr/bin/env bash
# 在 feature 分支完成自测后，合并回本地 dev（--no-ff），并删除已合并的 feature 分支。
# 只做本地合并，推送 dev 与发起 PR 请使用 release-pr.sh 或按 docs/gitflow.md 手动执行。
# 用法: bash scripts/gitflow/finish-feature.sh
set -euo pipefail

repo_root="$(git rev-parse --show-toplevel)"
cd "$repo_root"

branch="$(git branch --show-current)"
case "$branch" in
  feature/*) ;;
  *)
    echo "✖ [gitflow] 必须在 feature/<任务名> 分支上执行（当前: ${branch:-detached HEAD}）。" >&2
    exit 1
    ;;
esac

if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "✖ [gitflow] 工作区存在未提交改动，请先提交或清理后再合并。" >&2
  git status --short >&2
  exit 1
fi

echo "[gitflow] 自测 1/2: 前端构建 (npm run build)"
if ! command -v npm >/dev/null 2>&1; then
  echo "✖ [gitflow] 未找到 npm，无法完成前端构建自测。" >&2
  exit 1
fi
if [ ! -d frontend/node_modules ]; then
  npm --prefix frontend ci
fi
npm --prefix frontend run build

echo "[gitflow] 自测 2/2: Docker Compose 配置校验"
if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
  if [ -f .env ]; then
    docker compose config --quiet
  else
    docker compose --env-file .env.example config --quiet
  fi
else
  echo "[gitflow] 警告: 未检测到可用的 Docker Compose，跳过编排文件校验。" >&2
fi

if [ "${SKIP_REMOTE_SYNC:-0}" != "1" ]; then
  echo "[gitflow] 同步远程 dev..."
  git fetch origin dev
  git checkout dev
  git merge --ff-only origin/dev
else
  git checkout dev
fi

git merge --no-ff "$branch" -m "merge: $branch into dev"
git branch -d "$branch"

echo "[gitflow] 已合并 $branch 到本地 dev，并删除该 feature 分支。"
echo "[gitflow] 下一步: 推送 dev 并创建 dev -> main 的 PR（bash scripts/gitflow/release-pr.sh）。"
