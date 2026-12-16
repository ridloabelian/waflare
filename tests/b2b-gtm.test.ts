import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { createWaflareApp } from "../src/index.ts";
import {
  B2bGtmValidationError,
  SAIF_DEMO_URLS,
  W50_FEEDBACK_TARGET_COUNT,
  buildW50OutreachPack,
  draftB2bOutreachProposal,
  getB2bFeedbackSummary,
  type B2bOutreachProposal,
  type W50OutreachPack
} from "../src/b2b-gtm.ts";
import type { B2bFeedbackEntry, B2bFeedbackSummary } from "../src/types.ts";

test("draftB2bOutreachProposal recommends SAIF 3-Box tiers, 3-month free-activation bundle, and demo URLs", () => {
  const ringan = draftB2bOutreachProposal({
    businessName: "Toko Besi Maju",
    vertical: "toko-bangunan",
    dailyWaChats: 40,
    adminCount: 1
  });
  assert.equal(ringan.recommendedTier, "Ringan");
  assert.equal(ringan.threeMonthBundle.monthlyPriceIdr, 3_500_000);
  assert.equal(ringan.threeMonthBundle.upfrontTotalIdr, 10_500_000);
  assert.equal(ringan.threeMonthBundle.freeActivation, true);
  assert.equal(ringan.scopeLockItems.length, 3);
  assert.equal(ringan.demoUrls.roiCalculator, SAIF_DEMO_URLS.roiCalculator);
  assert.equal(ringan.demoUrls.liveDemo, SAIF_DEMO_URLS.liveDemo);
  assert.ok(ringan.whatsappCopy.includes("Toko Besi Maju"));
  assert.ok(ringan.whatsappCopy.includes("Ringan (Rp 3,5 jt/bln)"));
  assert.ok(ringan.whatsappCopy.includes("https://saif.co.id/kalkulator-roi"));
  assert.ok(ringan.whatsappCopy.includes("https://saif.co.id/demo"));

  const sedang = draftB2bOutreachProposal({
    businessName: "Klinik Gigi Cerah",
    vertical: "klinik-gigi",
    dailyWaChats: 110,
    adminCount: 3
  });
  assert.equal(sedang.recommendedTier, "Sedang");
  assert.equal(sedang.threeMonthBundle.monthlyPriceIdr, 4_250_000);
  assert.equal(sedang.threeMonthBundle.upfrontTotalIdr, 12_750_000);

  const growth = draftB2bOutreachProposal({
    businessName: "PT Sembako Jaya",
    vertical: "distributor-grosir",
    dailyWaChats: 260,
    adminCount: 6,
    painPoint: "order grosir cabang sering salah hitung margin"
  });
  assert.equal(growth.recommendedTier, "SAIF Growth");
  assert.equal(growth.threeMonthBundle.monthlyPriceIdr, 5_000_000);
  assert.equal(growth.threeMonthBundle.upfrontTotalIdr, 15_000_000);
  assert.ok(growth.whatsappCopy.includes("order grosir cabang sering salah hitung margin"));

  const scale = draftB2bOutreachProposal({
    businessName: "PT Karya Baja Multi-Cabang",
    vertical: "distributor-grosir",
    dailyWaChats: 550,
    adminCount: 12
  });
  assert.equal(scale.recommendedTier, "SAIF Scale");
  assert.equal(scale.threeMonthBundle.monthlyPriceIdr, 12_500_000);
  assert.equal(scale.threeMonthBundle.upfrontTotalIdr, 37_500_000);
  assert.equal(scale.threeMonthBundle.activationFeeWaivedIdr, 5_000_000);

  assert.throws(
    () => draftB2bOutreachProposal({ businessName: "", vertical: "toko-bangunan" }),
    B2bGtmValidationError
  );
});

test("POST /api/b2b/outreach-draft generates tailored proposal and validates required fields", async () => {
  const app = createWaflareApp();

  const okRes = await app.fetch(
    new Request("https://waflare.workers.dev/api/b2b/outreach-draft", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        businessName: "TB Indojaya Makmur",
        vertical: "toko-bangunan",
        dailyWaChats: 150,
        adminCount: 3
      })
    })
  );
  assert.equal(okRes.status, 200);
  const proposal = (await okRes.json()) as { ok: boolean } & B2bOutreachProposal;
  assert.equal(proposal.ok, true);
  assert.equal(proposal.recommendedTier, "Sedang");
  assert.equal(proposal.threeMonthBundle.upfrontMonths, 3);
  assert.equal(proposal.threeMonthBundle.freeActivation, true);
  assert.ok(proposal.whatsappCopy.includes("TB Indojaya Makmur"));

  const badRes = await app.fetch(
    new Request("https://waflare.workers.dev/api/b2b/outreach-draft", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ vertical: "toko-bangunan" })
    })
  );
  assert.equal(badRes.status, 400);
});

test("GET and POST /api/b2b/feedback track W50 5x quota accurately from 0/5 to 5/5 and reject missing fields", async () => {
  const app = createWaflareApp();

  const initialRes = await app.fetch(new Request("https://waflare.workers.dev/api/b2b/feedback"));
  assert.equal(initialRes.status, 200);
  const initial = (await initialRes.json()) as { ok: boolean } & B2bFeedbackSummary;
  assert.equal(initial.ok, true);
  assert.equal(initial.loggedCount, 0);
  assert.equal(initial.targetCount, W50_FEEDBACK_TARGET_COUNT);
  assert.equal(initial.remainingToQuota, 5);
  assert.equal(initial.quotaMet, false);
  assert.deepEqual(initial.entries, []);

  const invalidRes = await app.fetch(
    new Request("https://waflare.workers.dev/api/b2b/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prospectName: "TB Maju" })
    })
  );
  assert.equal(invalidRes.status, 400);

  const sampleFeedback = [
    {
      prospectName: "TB Sinar Abadi",
      vertical: "toko-bangunan",
      channel: "WhatsApp",
      objectionCategory: "pricing",
      rawFeedback: "Biaya awal 3 bulan terasa berat kalau belum lihat demo SKU toko kami",
      actionTaken: "Kirim simulasi /demo/toko-bangunan dengan 10 SKU utama mereka",
      nextFollowUpDate: "2026-12-12"
    },
    {
      prospectName: "Klinik Gigi Harmoni",
      vertical: "klinik-gigi",
      channel: "Zoom",
      objectionCategory: "trust_hallucination",
      rawFeedback: "Takut AI kasih diskon pasien tanpa persetujuan kepala klinik",
      actionTaken: "Demo langsung eskalasi [PERLU ADMIN] untuk kata nego/diskon",
      nextFollowUpDate: "2026-12-13"
    },
    {
      prospectName: "CV Sembako Makmur",
      vertical: "distributor-grosir",
      channel: "Phone",
      objectionCategory: "pricing",
      rawFeedback: "Butuh angka penghematan lembur admin gudang sebelum ajukan ke owner",
      actionTaken: "Bagikan link /kalkulator-roi dengan parameter 4 admin",
      nextFollowUpDate: "2026-12-13"
    },
    {
      prospectName: "TB Raya Bangunan",
      vertical: "toko-bangunan",
      channel: "Visit",
      objectionCategory: "workflow_fit",
      rawFeedback: "Sering ada pembeli kirim foto bukti transfer DP campur order baru",
      actionTaken: "Tunjukkan deteksi bukti transfer otomatis masuk tiket admin",
      nextFollowUpDate: "2026-12-14"
    },
    {
      prospectName: "Apotek & Klinik Sentosa",
      vertical: "klinik-gigi",
      channel: "WhatsApp",
      objectionCategory: "integration",
      rawFeedback: "Katalog layanan sering update harga tiap kuartal",
      actionTaken: "Jelaskan custom catalog JSON reload tanpa fine-tuning model",
      nextFollowUpDate: "2026-12-15"
    }
  ];

  for (const [idx, item] of sampleFeedback.entries()) {
    const res = await app.fetch(
      new Request("https://waflare.workers.dev/api/b2b/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item)
      })
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as { ok: boolean; entry: B2bFeedbackEntry; summary: B2bFeedbackSummary };
    assert.equal(body.ok, true);
    assert.ok(body.entry.id.startsWith("fb_"));
    assert.equal(body.summary.loggedCount, idx + 1);
    assert.equal(body.summary.remainingToQuota, 5 - (idx + 1));
    assert.equal(body.summary.quotaMet, idx + 1 >= 5);
  }

  const finalSummary = getB2bFeedbackSummary(app.store);
  assert.equal(finalSummary.loggedCount, 5);
  assert.equal(finalSummary.remainingToQuota, 0);
  assert.equal(finalSummary.quotaMet, true);
  assert.equal(finalSummary.objectionBreakdown.pricing, 2);
  assert.equal(finalSummary.objectionBreakdown.trust_hallucination, 1);
  assert.equal(finalSummary.entries.length, 5);
});

test("MCP tools b2b_draft_outreach_proposal (readOnly) and b2b_log_external_feedback (write-locked) work cleanly across 32 tools", async () => {
  const app = createWaflareApp();

  const listRes = await app.fetch(
    new Request("https://waflare.workers.dev/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 201, method: "tools/list" })
    })
  );
  const listJson = (await listRes.json()) as {
    result: { tools: Array<{ name: string; annotations: { readOnlyHint: boolean } }> };
  };
  assert.equal(listJson.result.tools.length, 32);

  const outreachDef = listJson.result.tools.find((t) => t.name === "b2b_draft_outreach_proposal");
  const feedbackDef = listJson.result.tools.find((t) => t.name === "b2b_log_external_feedback");
  assert.equal(outreachDef?.annotations.readOnlyHint, true);
  assert.equal(feedbackDef?.annotations.readOnlyHint, false);

  // Read-only proposal drafting works even when MCP_READ_ONLY=true
  const outreachRes = await app.fetch(
    new Request("https://waflare.workers.dev/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 202,
        method: "tools/call",
        params: {
          name: "b2b_draft_outreach_proposal",
          arguments: { businessName: "TB Karya", vertical: "toko-bangunan", dailyWaChats: 240, adminCount: 5 }
        }
      })
    }),
    { MCP_READ_ONLY: "true" }
  );
  assert.equal(outreachRes.status, 200);
  const outreachJson = (await outreachRes.json()) as {
    result: { structuredContent: B2bOutreachProposal };
  };
  assert.equal(outreachJson.result.structuredContent.recommendedTier, "SAIF Growth");

  // Mutating feedback logging MUST be blocked under MCP_READ_ONLY=true
  const feedbackPayload = {
    prospectName: "TB Karya",
    vertical: "toko-bangunan",
    channel: "WhatsApp",
    objectionCategory: "pricing",
    rawFeedback: "Minta uji coba gratis dulu",
    actionTaken: "Tawarkan aktivasi gratis paket 3 bulan",
    nextFollowUpDate: "2026-12-16"
  };

  const blockedFb = await app.fetch(
    new Request("https://waflare.workers.dev/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 203,
        method: "tools/call",
        params: { name: "b2b_log_external_feedback", arguments: feedbackPayload }
      })
    }),
    { MCP_READ_ONLY: "true" }
  );
  assert.equal(blockedFb.status, 403);
  assert.equal(app.store.externalFeedbackLogs.length, 0);

  // Allowed when MCP_READ_ONLY=false
  const allowedFb = await app.fetch(
    new Request("https://waflare.workers.dev/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 204,
        method: "tools/call",
        params: { name: "b2b_log_external_feedback", arguments: feedbackPayload }
      })
    }),
    { MCP_READ_ONLY: "false" }
  );
  assert.equal(allowedFb.status, 200);
  const allowedJson = (await allowedFb.json()) as {
    result: { structuredContent: { ok: boolean; summary: B2bFeedbackSummary } };
  };
  assert.equal(allowedJson.result.structuredContent.ok, true);
  assert.equal(allowedJson.result.structuredContent.summary.loggedCount, 1);
  assert.equal(app.store.externalFeedbackLogs.length, 1);
});

test("GET /admin renders W50 Outreach Draft & 5x External Feedback Tracker wired to GTM APIs", async () => {
  const app = createWaflareApp();
  const res = await app.fetch(new Request("https://waflare.workers.dev/admin"));
  assert.equal(res.status, 200);
  const html = await res.text();

  assert.ok(html.includes("4. MCP Studio (32 Tools)"));
  assert.ok(html.includes("W50 Outreach Draft &amp; Proposal Generator"));
  assert.ok(html.includes("W50 5x External Feedback Tracker"));
  assert.ok(html.includes('id="b2bFeedbackQuota"'));
  assert.ok(html.includes('id="b2bFeedbackTable"'));
  assert.ok(html.includes("/api/b2b/outreach-draft"));
  assert.ok(html.includes("/api/b2b/feedback"));
});

test("buildW50OutreachPack produces all 5 honest Indonesian verticals with exact saif.co.id demo & ROI URLs", () => {
  const pack = buildW50OutreachPack();
  assert.equal(pack.contract, "saif-w50-outreach-v1");
  assert.equal(pack.shiddiqCompliant, true);
  assert.equal(pack.targetFeedbackQuota, 5);
  assert.equal(pack.roiCalculatorUrl, "https://saif.co.id/kalkulator-roi");
  assert.equal(pack.verticals.length, 5);

  assert.deepEqual(
    pack.verticals.map((v) => v.vertical),
    ["toko-bangunan", "klinik-gigi", "distributor-grosir", "ritel-cabang", "fnb"]
  );

  const demoByVertical = Object.fromEntries(pack.verticals.map((v) => [v.vertical, v.demoUrl]));
  assert.equal(demoByVertical["toko-bangunan"], "https://saif.co.id/demo/toko-bangunan");
  assert.equal(demoByVertical["klinik-gigi"], "https://saif.co.id/demo/klinik-gigi");
  assert.equal(demoByVertical["distributor-grosir"], "https://saif.co.id/demo/distributor-grosir");
  assert.equal(demoByVertical["ritel-cabang"], "https://saif.co.id/demo/ritel-cabang");
  assert.equal(demoByVertical["fnb"], "https://saif.co.id/demo/fnb");

  for (const item of pack.verticals) {
    const proposal = draftB2bOutreachProposal({
      businessName: `Test ${item.vertical}`,
      vertical: item.vertical
    });
    assert.equal(proposal.demoUrls.verticalDemo, `https://saif.co.id/demo/${item.vertical}`);
    assert.ok(proposal.whatsappCopy.includes(`https://saif.co.id/demo/${item.vertical}`));
    assert.equal(item.roiCalculatorUrl, "https://saif.co.id/kalkulator-roi");
    assert.ok(item.monthlyPriceIdr >= 3_500_000);
    assert.equal(item.threeMonthFreeActivation.freeActivation, true);
    assert.ok(item.whatsappMessage.includes(item.demoUrl));
    assert.ok(item.whatsappMessage.includes("https://saif.co.id/kalkulator-roi"));
    assert.ok(item.waMeUrl.startsWith("https://wa.me/?text="));
    assert.ok(item.objectionPreempt.length > 20);
    assert.ok(item.feedbackCurlTemplate.includes("/api/b2b/feedback"));
    if (item.vertical === "ritel-cabang" || item.vertical === "fnb") {
      assert.ok(item.feedbackCurlTemplate.includes(`/demo/${item.vertical}`));
      assert.ok(item.feedbackCurlTemplate.includes("/kalkulator-roi"));
    }
  }

  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const wranglerJsonc = readFileSync(resolve(root, "wrangler.jsonc"), "utf8");
  assert.match(wranglerJsonc, /"MCP_READ_ONLY"\s*:\s*"true"/);
});

test("GET /api/b2b/w50-outreach-pack exposes all 5 verticals over Worker fetch()", async () => {
  const app = createWaflareApp();
  const res = await app.fetch(new Request("https://waflare.workers.dev/api/b2b/w50-outreach-pack"));
  assert.equal(res.status, 200);

  const payload = (await res.json()) as { ok: boolean } & W50OutreachPack;
  assert.equal(payload.ok, true);
  assert.equal(payload.contract, "saif-w50-outreach-v1");
  assert.equal(payload.verticals.length, 5);
  assert.equal(payload.roiCalculatorUrl, "https://saif.co.id/kalkulator-roi");
});
