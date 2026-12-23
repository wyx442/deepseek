#!/usr/bin/env bash
# 为远程仓库 main 分支配置 GitHub Branch Protection：
#   - 禁止删除 main
#   - 禁止直接 push（强制所有变更经由 Pull Request）
#   - 禁止 force push / 改写历史
#   - 管理员同样受限（enforce_admins）
#   - 要求分支与 main 保持最新，并通过 gitflow-guard 状态检查
#   - 仅允许评审后以 merge commit 方式合并（GitHub 不提供服务端“仅 dev 可合并”开关，
#     由 .github/workflows/gitflow-guard.yml 检查 PR 来源必须为 dev）
#
# 用法:
#   gh auth login
#   bash scripts/gitflow/protect-main.sh
# 可选环境变量:
#   REQUIRED_APPROVALS=1   # 需要的最少评审人数，个人仓库默认 0
set -euo pipefail

repo_root="$(git rev-parse --show-toplevel)"
cd "$repo_root"

if ! command -v gh >/dev/null 2>&1; then
  echo "✖ 未找到 GitHub CLI (gh)，请先安装并执行 gh auth login。" >&2
  exit 1
fi

if ! gh auth status >/dev/null 2>&1; then
  echo "✖ gh 未登录，请先执行: gh auth login" >&2
  exit 1
fi

slug="$(gh repo view --json nameWithOwner --jq .nameWithOwner)"
approvals="${REQUIRED_APPROVALS:-0}"

if ! printf '%s' "$approvals" | grep -Eq '^[0-9]+$'; then
  echo "✖ REQUIRED_APPROVALS 必须是非负整数，当前: $approvals" >&2
  exit 1
fi

echo "[gitflow] 正在为 $slug 的 main 分支配置保护规则（required approvals: $approvals）..."

payload="$(cat <<JSON
{
  "required_status_checks": {
    "strict": true,
    "contexts": ["gitflow-guard"]
  },
  "enforce_admins": true,
  "required_pull_request_reviews": {
    "dismiss_stale_reviews": true,
    "require_code_owner_reviews": false,
    "required_approving_review_count": $approvals,
    "require_last_push_approval": false
  },
  "restrictions": null,
  "required_linear_history": false,
  "allow_force_pushes": false,
  "allow_deletions": false,
  "block_creations": false,
  "required_conversation_resolution": true,
  "lock_branch": false,
  "allow_fork_syncing": false
}
JSON
)"

printf '%s' "$payload" | gh api \
  --method PUT \
  -H "Accept: application/vnd.github+json" \
  -H "X-GitHub-Api-Version: 2022-11-28" \
  "repos/$slug/branches/main/protection" \
  --input -

# 只允许 merge commit，避免 squash/rebase 破坏 dev 的功能合并历史
gh api \
  --method PATCH \
  -H "Accept: application/vnd.github+json" \
  -H "X-GitHub-Api-Version: 2022-11-28" \
  "repos/$slug" \
  -f allow_merge_commit=true \
  -f allow_squash_merge=false \
  -f allow_rebase_merge=false \
  -f allow_auto_merge=false \
  -f delete_branch_on_merge=true >/dev/null

echo "[gitflow] 完成: main 已开启 PR-only 保护（禁止直接 push / 强推 / 删除，管理员同样受限）。"
echo "[gitflow] 验证: gh api repos/$slug/branches/main/protection --jq '{required_pull_request_reviews: .required_pull_request_reviews.required_approving_review_count, enforce_admins: .enforce_admins, allow_force_pushes: .allow_force_pushes.enabled, allow_deletions: .allow_deletions.enabled, required_status_checks: .required_status_checks.contexts}'"
