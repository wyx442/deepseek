#!/usr/bin/env bash
# 启用仓库内版本化的 Git hooks（.githooks）。
set -euo pipefail

repo_root="$(git rev-parse --show-toplevel)"
cd "$repo_root"

git config core.hooksPath .githooks

if [ -d .githooks ]; then
  chmod +x .githooks/* 2>/dev/null || true
fi

echo "[gitflow] 已启用本地 Git hooks: core.hooksPath=.githooks"
echo "[gitflow] 生效规则: 禁止在 main 提交/合并/rebase，禁止直接 push main，禁止在 dev 直接提交，校验 feature/<任务名> 命名。"
