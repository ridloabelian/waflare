#!/usr/bin/env node
import { execFileSync } from "node:child_process";

const args = process.argv.slice(2);
const markdownMode = args.includes("--markdown") || args.includes("-m");

let mod;
try {
  mod = await import("../src/b2b-gtm.ts");
} catch (err) {
  if (err && (err.code === "ERR_UNKNOWN_FILE_EXTENSION" || err.code === "ERR_MODULE_NOT_FOUND")) {
    const out = execFileSync(
      process.execPath,
      ["--experimental-strip-types", new URL(import.meta.url).pathname, ...args],
      { encoding: "utf8" }
    );
    process.stdout.write(out);
    process.exit(0);
  }
  throw err;
}

const pack = mod.buildW50OutreachPack();

if (!markdownMode) {
  process.stdout.write(`${JSON.stringify(pack, null, 2)}\n`);
  process.exit(0);
}

const lines = [
  "# SAIF W50 5-Vertical B2B Outreach Pack",
  "",
  `- **Contract:** \`${pack.contract}\` (Shiddiq Compliant: \`${pack.shiddiqCompliant}\`)`,
  `- **ROI Calculator:** ${pack.roiCalculatorUrl}`,
  `- **Live 3-Box Demo Hub:** ${pack.demoIndexUrl}`,
  `- **W50 External Negative Feedback Quota:** ${pack.targetFeedbackQuota} logged objections`,
  ""
];

for (const [idx, item] of pack.verticals.entries()) {
  lines.push(
    `## ${idx + 1}. ${item.label} (\`${item.vertical}\`)`,
    "",
    `- **Recommended Tier:** ${item.recommendedTier} (Rp ${item.monthlyPriceIdr.toLocaleString("id-ID")}/bln)`,
    `- **3-Month Free-Activation Offer:** ${item.threeMonthFreeActivation.offerSummary}`,
    `- **Live Demo URL:** ${item.demoUrl}`,
    `- **ROI Calculator URL:** ${item.roiCalculatorUrl}`,
    `- **Objection Preempt:** ${item.objectionPreempt}`,
    `- **wa.me Link:** ${item.waMeUrl}`,
    "",
    "```text",
    item.whatsappMessage,
    "```",
    "",
    "```bash",
    item.feedbackCurlTemplate,
    "```",
    ""
  );
}

process.stdout.write(`${lines.join("\n")}\n`);
