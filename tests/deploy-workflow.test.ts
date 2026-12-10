import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(import.meta.dirname, "..");

test(".github/workflows/deploy.yml provides manual workflow_dispatch deploy with safe missing-token guard", () => {
  const workflowPath = path.join(ROOT, ".github", "workflows", "deploy.yml");
  assert.equal(fs.existsSync(workflowPath), true);

  const raw = fs.readFileSync(workflowPath, "utf8");
  assert.ok(raw.includes("workflow_dispatch:"));
  assert.ok(raw.includes("npm test"));
  assert.ok(raw.includes("CLOUDFLARE_API_TOKEN"));
  assert.ok(raw.includes('if [ -z "$CLOUDFLARE_API_TOKEN" ]'));
  assert.ok(raw.includes("::warning::"));
  assert.ok(raw.includes("wrangler deploy"));
});

test("scripts/deploy-via-vault.sh passes bash syntax check and encodes vault, dry-run, and live endpoint checks", () => {
  const scriptPath = path.join(ROOT, "scripts", "deploy-via-vault.sh");
  assert.equal(fs.existsSync(scriptPath), true);

  const stat = fs.statSync(scriptPath);
  assert.notEqual(stat.mode & 0o111, 0, "scripts/deploy-via-vault.sh must be executable");

  execFileSync("bash", ["-n", scriptPath], { stdio: "pipe" });

  const helpOut = execFileSync("bash", [scriptPath, "--help"], { encoding: "utf8" });
  assert.ok(helpOut.includes("--dry-run"));

  const raw = fs.readFileSync(scriptPath, "utf8");
  assert.ok(raw.includes("mountpoint -q /root/vault"));
  assert.ok(raw.includes("/usr/local/bin/vault-env"));
  assert.ok(raw.includes("/health"));
  assert.ok(raw.includes("/admin"));
  assert.ok(raw.includes("/api/b2b/w50-outreach-pack"));
  assert.ok(raw.includes("/mcp"));
  assert.ok(raw.includes("32"));
});
