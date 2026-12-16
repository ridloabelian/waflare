import type { B2bFeedbackEntry, B2bFeedbackSummary, B2bOutreachTierName } from "./types.ts";
import type { WaflareStore } from "./state/store.ts";
import { formatIdr } from "./b2b-guardrail.ts";

export const W50_FEEDBACK_TARGET_COUNT = 5;

export const SAIF_DEMO_URLS = {
  roiCalculator: "https://saif.co.id/kalkulator-roi",
  liveDemo: "https://saif.co.id/demo"
} as const;

export const THREE_BOX_SCOPE_LOCK_ITEMS: readonly string[] = [
  "Box 1 — Intake & Anti-Prompt-Injection: validasi niat prospek dan tolak override harga/system prompt",
  "Box 2 — Human Escalation [PERLU ADMIN]: teruskan nego diskon, bukti transfer, komplain/retur, dan item di luar katalog",
  "Box 3 — Grounded Order Ticket [ORDER BARU]: hitung subtotal IDR 100% dari katalog resmi tanpa halusinasi harga"
];

export interface B2bOutreachProposalInput {
  businessName: unknown;
  vertical: unknown;
  dailyWaChats?: unknown;
  adminCount?: unknown;
  painPoint?: unknown;
}

export interface B2bOutreachTierSpec {
  name: B2bOutreachTierName;
  monthlyPriceIdr: number;
  monthlyLabel: string;
  activationFeeStandardIdr: number;
  threeMonthUpfrontIdr: number;
  freeActivationSavingsIdr: number;
  bundleSummary: string;
}

export interface B2bOutreachProposal {
  businessName: string;
  vertical: string;
  verticalLabel: string;
  dailyWaChats: number;
  adminCount: number;
  painPoint: string;
  recommendedTier: B2bOutreachTierName;
  tierDetails: B2bOutreachTierSpec;
  threeMonthBundle: {
    upfrontMonths: number;
    monthlyPriceIdr: number;
    upfrontTotalIdr: number;
    freeActivation: boolean;
    activationFeeWaivedIdr: number;
    offerSummary: string;
  };
  scopeLockItems: readonly string[];
  demoUrls: {
    roiCalculator: string;
    liveDemo: string;
    verticalDemo: string;
  };
  whatsappCopy: string;
}

export interface B2bFeedbackInput {
  prospectName?: unknown;
  prospect_name?: unknown;
  vertical?: unknown;
  channel?: unknown;
  objectionCategory?: unknown;
  objection_category?: unknown;
  rawFeedback?: unknown;
  raw_feedback?: unknown;
  actionTaken?: unknown;
  action_taken?: unknown;
  nextFollowUpDate?: unknown;
  next_follow_up_date?: unknown;
}

export class B2bGtmValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "B2bGtmValidationError";
  }
}

const VERTICAL_META: Record<string, { canonical: string; label: string; defaultPain: string; demoSlug: string }> = {
  "toko-bangunan": {
    canonical: "toko-bangunan",
    label: "Toko Bangunan & Material",
    defaultPain: "admin kewalahan rekap SKU material ratusan chat per hari dan rawan salah sebut harga satuan",
    demoSlug: "toko-bangunan"
  },
  "klinik-gigi": {
    canonical: "klinik-gigi",
    label: "Klinik Gigi & Layanan Kesehatan",
    defaultPain: "pasien chat di luar jam operasional untuk booking scaling/tambal dan CS sering ditanya nego tarif",
    demoSlug: "klinik-gigi"
  },
  klinik: {
    canonical: "klinik-gigi",
    label: "Klinik & Layanan Kesehatan",
    defaultPain: "pasien chat di luar jam operasional dan CS butuh guardrail tarif layanan resmi",
    demoSlug: "klinik-gigi"
  },
  "distributor-grosir": {
    canonical: "distributor-grosir",
    label: "Distributor & Grosir B2B",
    defaultPain: "order karungan/karton menumpuk di WhatsApp tanpa tiket gudang terstruktur dan rawan selisih bukti transfer",
    demoSlug: "distributor-grosir"
  },
  distributor: {
    canonical: "distributor-grosir",
    label: "Distributor & Grosir B2B",
    defaultPain: "order grosir berulang via WhatsApp membutuhkan konfirmasi katalog otomatis dan eskalasi admin untuk kredit/diskon",
    demoSlug: "distributor-grosir"
  },
  "ritel-cabang": {
    canonical: "ritel-cabang",
    label: "Ritel Multi-Cabang",
    defaultPain: "cabang kewalahan sinkron stok & harga promo sehingga butuh pemisahan tegas AI intake vs keputusan admin",
    demoSlug: "ritel-cabang"
  },
  fnb: {
    canonical: "fnb",
    label: "F&B & Katering B2B",
    defaultPain: "pesanan partai besar sering campur request khusus dan butuh tiket produksi tepat waktu",
    demoSlug: "fnb"
  }
};

const TIER_SPECS: Record<B2bOutreachTierName, B2bOutreachTierSpec> = {
  Ringan: {
    name: "Ringan",
    monthlyPriceIdr: 3_500_000,
    monthlyLabel: "Rp 3,5 jt/bln",
    activationFeeStandardIdr: 1_500_000,
    threeMonthUpfrontIdr: 10_500_000,
    freeActivationSavingsIdr: 1_500_000,
    bundleSummary: "Paket Ringan Rp 3,5 jt/bln — bayar 3 bulan di muka (Rp 10.500.000) GRATIS biaya aktivasi Rp 1.500.000"
  },
  Sedang: {
    name: "Sedang",
    monthlyPriceIdr: 4_250_000,
    monthlyLabel: "Rp 4,25 jt/bln",
    activationFeeStandardIdr: 2_000_000,
    threeMonthUpfrontIdr: 12_750_000,
    freeActivationSavingsIdr: 2_000_000,
    bundleSummary: "Paket Sedang Rp 4,25 jt/bln — bayar 3 bulan di muka (Rp 12.750.000) GRATIS biaya aktivasi Rp 2.000.000"
  },
  "SAIF Growth": {
    name: "SAIF Growth",
    monthlyPriceIdr: 5_000_000,
    monthlyLabel: "Rp 5 jt/bln",
    activationFeeStandardIdr: 2_500_000,
    threeMonthUpfrontIdr: 15_000_000,
    freeActivationSavingsIdr: 2_500_000,
    bundleSummary: "Paket SAIF Growth Rp 5 jt/bln — bayar 3 bulan di muka (Rp 15.000.000) GRATIS biaya aktivasi Rp 2.500.000"
  },
  "SAIF Scale": {
    name: "SAIF Scale",
    monthlyPriceIdr: 12_500_000,
    monthlyLabel: "Rp 10-15 jt/bln (anchor Rp 12,5 jt/bln)",
    activationFeeStandardIdr: 5_000_000,
    threeMonthUpfrontIdr: 37_500_000,
    freeActivationSavingsIdr: 5_000_000,
    bundleSummary: "Paket SAIF Scale Rp 12,5 jt/bln (rentang Rp 10-15 jt/bln) — bayar 3 bulan di muka (Rp 37.500.000) GRATIS biaya aktivasi Rp 5.000.000"
  }
};

function requireNonEmptyString(value: unknown, fieldName: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new B2bGtmValidationError(`Field '${fieldName}' is required and must be a non-empty string`);
  }
  return value.trim();
}

function parsePositiveInt(value: unknown, fallback: number, fieldName: string): number {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    throw new B2bGtmValidationError(`Field '${fieldName}' must be a positive number`);
  }
  return Math.round(num);
}

function selectSaifTier(dailyWaChats: number, adminCount: number): B2bOutreachTierName {
  if (dailyWaChats >= 500 || adminCount >= 10) {
    return "SAIF Scale";
  }
  if (dailyWaChats >= 200 || adminCount >= 5) {
    return "SAIF Growth";
  }
  if (dailyWaChats >= 80 || adminCount >= 3) {
    return "Sedang";
  }
  return "Ringan";
}

/**
 * Generate a deterministic Indonesian B2B WhatsApp outreach proposal anchored to SAIF's 3-Box scope lock.
 */
export function draftB2bOutreachProposal(input: B2bOutreachProposalInput): B2bOutreachProposal {
  const businessName = requireNonEmptyString(input.businessName, "businessName");
  const rawVertical = requireNonEmptyString(input.vertical, "vertical").toLowerCase();
  const verticalInfo = VERTICAL_META[rawVertical];
  if (!verticalInfo) {
    throw new B2bGtmValidationError(
      `Unsupported vertical '${rawVertical}'. Supported: ${Object.keys(VERTICAL_META).join(", ")}`
    );
  }

  const dailyWaChats = parsePositiveInt(input.dailyWaChats, 90, "dailyWaChats");
  const adminCount = parsePositiveInt(input.adminCount, 2, "adminCount");
  const painPoint =
    typeof input.painPoint === "string" && input.painPoint.trim()
      ? input.painPoint.trim()
      : verticalInfo.defaultPain;

  const recommendedTier = selectSaifTier(dailyWaChats, adminCount);
  const tierDetails = TIER_SPECS[recommendedTier];
  const verticalDemo = verticalInfo.demoSlug
    ? `${SAIF_DEMO_URLS.liveDemo}/${verticalInfo.demoSlug}`
    : SAIF_DEMO_URLS.liveDemo;

  const whatsappCopy = [
    `Halo Tim ${businessName}, saya Ridlo dari SAIF AI (${verticalInfo.label}).`,
    "",
    `Untuk kebutuhan ~${dailyWaChats} chat WhatsApp/hari dengan ${adminCount} admin, kami lihat tantangan utamanya adalah ${painPoint}.`,
    "",
    `Kami sarankan paket *${tierDetails.name} (${tierDetails.monthlyLabel})* dengan kontrak *SAIF 3-Box Anti-Halusinasi*:`,
    ...THREE_BOX_SCOPE_LOCK_ITEMS.map((item) => `• ${item}`),
    "",
    `Penawaran Aktivasi W50: Ambil komitmen *3 bulan di muka (${formatIdr(tierDetails.threeMonthUpfrontIdr)})* dan dapatkan *GRATIS biaya aktivasi (${formatIdr(tierDetails.freeActivationSavingsIdr)})*.`,
    "",
    `Coba bukti live guardrail katalog & hitung ROI ${businessName} di sini:`,
    `• Kalkulator ROI: ${SAIF_DEMO_URLS.roiCalculator}`,
    `• Demo Interaktif 3-Box: ${verticalDemo}`,
    "",
    `Jika cocok, balas *"DEMO ${businessName.toUpperCase()}"* agar kami siapkan simulasi katalog SKU resmi ${businessName} dalam 15 menit.`
  ].join("\n");

  return {
    businessName,
    vertical: verticalInfo.canonical,
    verticalLabel: verticalInfo.label,
    dailyWaChats,
    adminCount,
    painPoint,
    recommendedTier,
    tierDetails,
    threeMonthBundle: {
      upfrontMonths: 3,
      monthlyPriceIdr: tierDetails.monthlyPriceIdr,
      upfrontTotalIdr: tierDetails.threeMonthUpfrontIdr,
      freeActivation: true,
      activationFeeWaivedIdr: tierDetails.freeActivationSavingsIdr,
      offerSummary: tierDetails.bundleSummary
    },
    scopeLockItems: THREE_BOX_SCOPE_LOCK_ITEMS,
    demoUrls: {
      roiCalculator: SAIF_DEMO_URLS.roiCalculator,
      liveDemo: SAIF_DEMO_URLS.liveDemo,
      verticalDemo
    },
    whatsappCopy
  };
}

/**
 * Summarize external negative feedback logs against W50's 5-record quota.
 */
export function getB2bFeedbackSummary(store: WaflareStore): B2bFeedbackSummary {
  const loggedCount = store.externalFeedbackLogs.length;
  const remainingToQuota = Math.max(0, W50_FEEDBACK_TARGET_COUNT - loggedCount);
  const objectionBreakdown: Record<string, number> = {};

  for (const entry of store.externalFeedbackLogs) {
    objectionBreakdown[entry.objectionCategory] = (objectionBreakdown[entry.objectionCategory] ?? 0) + 1;
  }

  return {
    loggedCount,
    targetCount: W50_FEEDBACK_TARGET_COUNT,
    remainingToQuota,
    quotaMet: loggedCount >= W50_FEEDBACK_TARGET_COUNT,
    objectionBreakdown,
    entries: [...store.externalFeedbackLogs]
  };
}

/**
 * Validate and append an external negative feedback record into WaflareStore.
 */
export function logB2bExternalFeedback(
  store: WaflareStore,
  input: B2bFeedbackInput
): { entry: B2bFeedbackEntry; summary: B2bFeedbackSummary } {
  const prospectName = requireNonEmptyString(input.prospectName ?? input.prospect_name, "prospectName");
  const vertical = requireNonEmptyString(input.vertical, "vertical");
  const channel = requireNonEmptyString(input.channel, "channel");
  const objectionCategory = requireNonEmptyString(
    input.objectionCategory ?? input.objection_category,
    "objectionCategory"
  );
  const rawFeedback = requireNonEmptyString(input.rawFeedback ?? input.raw_feedback, "rawFeedback");
  const actionTaken = requireNonEmptyString(input.actionTaken ?? input.action_taken, "actionTaken");
  const nextFollowUpDate = requireNonEmptyString(
    input.nextFollowUpDate ?? input.next_follow_up_date,
    "nextFollowUpDate"
  );

  const entry: B2bFeedbackEntry = {
    id: `fb_${crypto.randomUUID().slice(0, 8)}`,
    prospectName,
    vertical,
    channel,
    objectionCategory,
    rawFeedback,
    actionTaken,
    nextFollowUpDate,
    createdAt: new Date().toISOString()
  };

  store.externalFeedbackLogs.push(entry);
  return {
    entry,
    summary: getB2bFeedbackSummary(store)
  };
}

export interface W50OutreachPackItem {
  vertical: "toko-bangunan" | "klinik-gigi" | "distributor-grosir" | "ritel-cabang" | "fnb";
  label: string;
  recommendedTier: B2bOutreachTierName;
  monthlyPriceIdr: number;
  threeMonthFreeActivation: {
    upfrontMonths: number;
    monthlyPriceIdr: number;
    upfrontTotalIdr: number;
    freeActivation: boolean;
    activationFeeWaivedIdr: number;
    offerSummary: string;
  };
  demoUrl: string;
  roiCalculatorUrl: string;
  whatsappMessage: string;
  waMeUrl: string;
  objectionPreempt: string;
  feedbackCurlTemplate: string;
}

export interface W50OutreachPack {
  contract: "saif-w50-outreach-v1";
  shiddiqCompliant: true;
  targetFeedbackQuota: number;
  roiCalculatorUrl: string;
  demoIndexUrl: string;
  verticals: W50OutreachPackItem[];
}

const W50_VERTICAL_PRESETS: ReadonlyArray<{
  vertical: W50OutreachPackItem["vertical"];
  sampleBusinessPlaceholder: string;
  dailyWaChats: number;
  adminCount: number;
  painPoint: string;
  objectionPreempt: string;
  sampleFeedbackCategory: string;
  sampleObjectionText: string;
  sampleAction: string;
}> = [
  {
    vertical: "toko-bangunan",
    sampleBusinessPlaceholder: "Bapak/Ibu Pemilik Toko Bangunan",
    dailyWaChats: 110,
    adminCount: 3,
    painPoint:
      "admin sibuk melayani chat harga semen/besi/cat dan rawan terlewat saat jam sibuk atau malam hari",
    objectionPreempt:
      "Jika khawatir AI mengarang diskon atau stok: Box 2 otomatis mengirim tag [PERLU ADMIN] setiap ada kata nego, bukti transfer, atau barang non-katalog.",
    sampleFeedbackCategory: "trust_hallucination",
    sampleObjectionText: "Khawatir bot WA memberi potongan harga material tanpa izin mandor/owner",
    sampleAction: "Tunjukkan eskalasi [PERLU ADMIN] di /demo/toko-bangunan"
  },
  {
    vertical: "klinik-gigi",
    sampleBusinessPlaceholder: "Tim Admin Klinik Gigi",
    dailyWaChats: 60,
    adminCount: 2,
    painPoint:
      "calon pasien chat di luar jam praktik untuk jadwal scaling/tambal sementara front-office tidak standby 24 jam",
    objectionPreempt:
      "Tarif layanan dikunci 100% dari daftar resmi klinik; komplain nyeri atau permintaan refund langsung dieskalasi ke admin manusia.",
    sampleFeedbackCategory: "clinical_boundary",
    sampleObjectionText: "Keluhan nyeri pasien dan refund tidak boleh dijawab otomatis oleh AI",
    sampleAction: "Demo filter komplain -> [PERLU ADMIN] di /demo/klinik-gigi"
  },
  {
    vertical: "distributor-grosir",
    sampleBusinessPlaceholder: "Tim Sales & Gudang Distributor",
    dailyWaChats: 220,
    adminCount: 5,
    painPoint:
      "order karungan/karton menumpuk di chat campur konfirmasi transfer dan permintaan termin tempo",
    objectionPreempt:
      "Order katalog rutin langsung menghasilkan tiket [ORDER BARU] untuk gudang dengan total IDR presisi, sedangkan termin kredit dan bukti transfer masuk antrean admin.",
    sampleFeedbackCategory: "workflow_fit",
    sampleObjectionText: "Banyak pembeli campur pesan baru dengan kirim bukti transfer atau minta tempo",
    sampleAction: "Uji pemisahan [ORDER BARU] vs [PERLU ADMIN] di /demo/distributor-grosir"
  },
  {
    vertical: "ritel-cabang",
    sampleBusinessPlaceholder: "Tim Operasional Ritel Multi-Cabang",
    dailyWaChats: 250,
    adminCount: 5,
    painPoint:
      "cabang kewalahan sinkron pertanyaan stok & jam buka sehingga respons WA lambat dan potensi omzet terlewat",
    objectionPreempt:
      "Tidak memakai trik spam broadcast: menggunakan official queue/anti-ban throttling dan tetap terpisah bersih bila butuh integrasi ERP/Odoo sebagai add-on terpisah.",
    sampleFeedbackCategory: "ban_risk",
    sampleObjectionText: "Takut nomor WhatsApp utama cabang kena blokir saat traffic tinggi",
    sampleAction: "Uji anti-ban Official API mode di /demo/ritel-cabang + hitung ROI di /kalkulator-roi"
  },
  {
    vertical: "fnb",
    sampleBusinessPlaceholder: "Tim CS F&B & Katering",
    dailyWaChats: 120,
    adminCount: 3,
    painPoint:
      "pesanan partai/catering masuk bersamaan di jam makan siang dan rawan salah catat item menu maupun subtotal",
    objectionPreempt:
      "Bot hanya menghitung subtotal dari menu & satuan katalog terverifikasi; permintaan menu custom atau alergi langsung diserahkan ke admin.",
    sampleFeedbackCategory: "pricing",
    sampleObjectionText: "Perlu hitung balik modal biaya admin lembur vs retainer bulanan",
    sampleAction: "Coba simulasi order katering di /demo/fnb & hitung ROI di /kalkulator-roi"
  }
];

/**
 * Build an honest (Shiddiq / zero fabricated claims) 5-vertical W50 Indonesian B2B outreach pack.
 */
export function buildW50OutreachPack(): W50OutreachPack {
  const verticals: W50OutreachPackItem[] = W50_VERTICAL_PRESETS.map((preset) => {
    const proposal = draftB2bOutreachProposal({
      businessName: preset.sampleBusinessPlaceholder,
      vertical: preset.vertical,
      dailyWaChats: preset.dailyWaChats,
      adminCount: preset.adminCount,
      painPoint: preset.painPoint
    });

    const whatsappMessage = [
      `Assalamu'alaikum / Halo ${preset.sampleBusinessPlaceholder}, saya Ridlo dari SAIF AI.`,
      "",
      `Kami membantu bisnis ${proposal.verticalLabel} merapikan intake WhatsApp tanpa bot ngarang harga (${preset.painPoint}).`,
      "",
      `Dengan kontrak *SAIF 3-Box Anti-Halusinasi*:`,
      ...THREE_BOX_SCOPE_LOCK_ITEMS.map((item) => `• ${item}`),
      "",
      `Rekomendasi awal: paket *${proposal.recommendedTier} (${proposal.tierDetails.monthlyLabel})* — tersedia opsi komitmen 3 bulan di muka (${formatIdr(proposal.threeMonthBundle.upfrontTotalIdr)}) tanpa biaya aktivasi (${formatIdr(proposal.threeMonthBundle.activationFeeWaivedIdr)}).`,
      "",
      `Anda bisa cek langsung tanpa komitmen dulu:`,
      `• Demo Interaktif 3-Box: ${proposal.demoUrls.verticalDemo}`,
      `• Kalkulator Estimasi ROI: ${SAIF_DEMO_URLS.roiCalculator}`,
      "",
      `${preset.objectionPreempt} Jika berkenan, balas pesan ini dengan 5-10 SKU utama Anda untuk kami uji langsung.`
    ].join("\n");

    const curlPayload = JSON.stringify({
      prospectName: `Prospek ${proposal.verticalLabel}`,
      vertical: preset.vertical,
      channel: "WhatsApp",
      objectionCategory: preset.sampleFeedbackCategory,
      rawFeedback: preset.sampleObjectionText,
      actionTaken: preset.sampleAction,
      nextFollowUpDate: "2026-12-12"
    });

    const feedbackCurlTemplate =
      `curl -sS -X POST https://waflare.workers.dev/api/b2b/feedback ` +
      `-H 'Content-Type: application/json' -d '${curlPayload.replace(/'/g, "'\\''")}'`;

    return {
      vertical: preset.vertical,
      label: proposal.verticalLabel,
      recommendedTier: proposal.recommendedTier,
      monthlyPriceIdr: proposal.tierDetails.monthlyPriceIdr,
      threeMonthFreeActivation: proposal.threeMonthBundle,
      demoUrl: proposal.demoUrls.verticalDemo,
      roiCalculatorUrl: SAIF_DEMO_URLS.roiCalculator,
      whatsappMessage,
      waMeUrl: `https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`,
      objectionPreempt: preset.objectionPreempt,
      feedbackCurlTemplate
    };
  });

  return {
    contract: "saif-w50-outreach-v1",
    shiddiqCompliant: true,
    targetFeedbackQuota: W50_FEEDBACK_TARGET_COUNT,
    roiCalculatorUrl: SAIF_DEMO_URLS.roiCalculator,
    demoIndexUrl: SAIF_DEMO_URLS.liveDemo,
    verticals
  };
}
