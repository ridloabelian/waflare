#!/usr/bin/env bash
set -euo pipefail

unset DISPLAY
export BROWSER=/bin/true
export GH_BROWSER=/bin/true
export GH_PROMPT_DISABLED=1

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd -- "$SCRIPT_DIR/.." && pwd)"
DEFAULT_WORKER_URL="${WAFLARE_WORKER_URL:-https://waflare.ridloabelian.workers.dev}"

DRY_RUN=false
WORKER_URL="$DEFAULT_WORKER_URL"

while [ "$#" -gt 0 ]; do
  case "$1" in
    --dry-run)
      DRY_RUN=true
      shift
      ;;
    -h|--help)
      cat <<'EOF'
Usage: scripts/deploy-via-vault.sh [--dry-run] [worker-url]

Options:
  --dry-run    Run npm test and wrangler deploy --dry-run cleanly into a temp dir.
  worker-url   Optional deployed Worker base URL for post-deploy verification
               (default: https://waflare.ridloabelian.workers.dev).
EOF
      exit 0
      ;;
    *)
      WORKER_URL="${1%/}"
      shift
      ;;
  esac
done

resolve_wrangler() {
  if command -v wrangler >/dev/null 2>&1; then
    echo "wrangler"
  elif [ -x "$REPO_DIR/node_modules/.bin/wrangler" ]; then
    echo "$REPO_DIR/node_modules/.bin/wrangler"
  elif [ -x "/root/vault/projects/edge-funnel/node_modules/.bin/wrangler" ]; then
    echo "/root/vault/projects/edge-funnel/node_modules/.bin/wrangler"
  else
    echo "npx --yes wrangler"
  fi
}

cd "$REPO_DIR"
WRANGLER_CMD="$(resolve_wrangler)"

if [ "$DRY_RUN" = true ]; then
  TMP_OUTDIR="$(mktemp -d)"
  trap 'rm -rf "$TMP_OUTDIR"' EXIT
  npm test
  $WRANGLER_CMD deploy --dry-run --outdir "$TMP_OUTDIR"
  echo "waflare dry-run passed cleanly"
  exit 0
fi

if ! mountpoint -q /root/vault; then
  echo "ERROR: /root/vault is not mounted. Unlock the encrypted vault first via SSH: vault-open" >&2
  exit 1
fi

run_in_vault_env() {
  if [ -x /usr/local/bin/vault-env ]; then
    /usr/local/bin/vault-env "$@"
  else
    "$@"
  fi
}

# Confirm Cloudflare auth inside vault scope without ever triggering interactive browser OAuth popups
if ! run_in_vault_env bash -lc '
  set -euo pipefail
  unset DISPLAY
  export BROWSER=/bin/true
  if [ -n "${CLOUDFLARE_API_TOKEN:-}" ]; then
    exit 0
  fi
  '"$WRANGLER_CMD"' whoami >/dev/null 2>&1
' ; then
  cat >&2 <<'EOF'
ERROR: Cloudflare authentication is not configured in /root/vault scope.
Set CLOUDFLARE_API_TOKEN (and optional CLOUDFLARE_ACCOUNT_ID) in /root/vault/secrets.env
with strict permissions (chmod 600), e.g.:
  1) Create an API Token at https://dash.cloudflare.com/profile/api-tokens (Edit Cloudflare Workers)
  2) Add export CLOUDFLARE_API_TOKEN="..." inside /root/vault/secrets.env
  3) Re-run: /usr/local/bin/vault-env bash scripts/deploy-via-vault.sh
EOF
  exit 1
fi

npm test
run_in_vault_env $WRANGLER_CMD deploy

# Post-deploy smoke verification across /health, /admin, /api/b2b/w50-outreach-pack, and 32-tool /mcp
node -e '
const baseUrl = process.argv[1];
async function verify() {
  const healthRes = await fetch(`${baseUrl}/health`);
  if (!healthRes.ok) throw new Error(`/health returned HTTP ${healthRes.status}`);
  const health = await healthRes.json();
  if (!health.ok) throw new Error("/health payload ok !== true");

  const adminRes = await fetch(`${baseUrl}/admin`);
  if (!adminRes.ok) throw new Error(`/admin returned HTTP ${adminRes.status}`);
  const adminHtml = await adminRes.text();
  if (!adminHtml.includes("Waflare Command Center") || !adminHtml.includes("B2B 3-Box Guardrail")) {
    throw new Error("/admin missing expected Command Center / Tab 7 markers");
  }

  const packRes = await fetch(`${baseUrl}/api/b2b/w50-outreach-pack`);
  if (!packRes.ok) throw new Error(`/api/b2b/w50-outreach-pack returned HTTP ${packRes.status}`);
  const pack = await packRes.json();
  if (!pack.ok || !Array.isArray(pack.verticals) || pack.verticals.length !== 5) {
    throw new Error("/api/b2b/w50-outreach-pack missing 5 verticals");
  }

  const mcpRes = await fetch(`${baseUrl}/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" })
  });
  if (!mcpRes.ok) throw new Error(`/mcp tools/list returned HTTP ${mcpRes.status}`);
  const mcp = await mcpRes.json();
  const count = mcp?.result?.tools?.length;
  if (count !== 32) {
    throw new Error(`Expected 32 MCP tools, got ${count}`);
  }

  console.log(JSON.stringify({
    ok: true,
    baseUrl,
    healthOk: health.ok,
    adminBytes: adminHtml.length,
    outreachVerticals: pack.verticals.length,
    mcpToolsCount: count
  }));
}
verify().catch((err) => {
  console.error(err);
  process.exit(1);
});
' "$WORKER_URL"
