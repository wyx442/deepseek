#!/usr/bin/env bash
# 从最新 dev 创建并切换到 feature/<任务名> 分支。
# 用法: bash scripts/gitflow/new-feature.sh <任务名>
set -euo pipefail

usage() {
  echo "用法: bash scripts/gitflow/new-feature.sh <任务名>" >&2
  echo "示例: bash scripts/gitflow/new-feature.sh gitflow-process   # 创建 feature/gitflow-process" >&2
}

task="${1:-}"
if [ -z "$task" ]; then
  usage
  exit 1
fi

# 允许直接传入 feature/xxx，自动去掉前缀
task="${task#feature/}"

if ! printf '%s' "$task" | grep -Eq '^[a-z0-9][a-z0-9._-]*$'; then
  echo "✖ [gitflow] 任务名不规范: $task" >&2
  echo "  只允许小写字母、数字、中划线、点与下划线，且以字母或数字开头。" >&2
  exit 1
fi

if [ "${#task}" -gt 32 ]; then
  echo "✖ [gitflow] 任务名过长（最多 32 个字符）: $task" >&2
  exit 1
fi

repo_root="$(git rev-parse --show-toplevel)"
cd "$repo_root"

if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "✖ [gitflow] 工作区存在未提交改动，请先提交到当前 feature 分支或清理后再新建分支。" >&2
  git status --short >&2
  exit 1
fi

branch="feature/$task"

if git show-ref --verify --quiet "refs/heads/$branch"; then
  echo "✖ [gitflow] 分支已存在: $branch" >&2
  exit 1
fi

git checkout dev
git pull --ff-only origin dev
git checkout -b "$branch"

echo "[gitflow] 已从最新 dev 创建并切换到 $branch"
