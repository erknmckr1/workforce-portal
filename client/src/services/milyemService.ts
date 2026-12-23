import * as XLSX from "xlsx";
import apiClient from "@/lib/api";
import {
  DEFAULT_MILYEM_RULES,
  SAMPLE_MILYEM_DATASET,
} from "@/data/milyemSampleData";
import type {
  MilyemActionLog,
  MilyemCooisOrder,
  MilyemDataset,
  MilyemDeviationCase,
  MilyemEvalStatus,
  MilyemEvaluatedOrder,
  MilyemLabReading,
  MilyemMailConfig,
  MilyemMailLogRecord,
  MilyemMailPreviewData,
  MilyemMaterialRule,
  MilyemMb51Item,
  MilyemOrderOverride,
} from "@/types/milyem";

const STORAGE_KEYS = {
  RULES: "midas_milyem_rules_v1",
  OVERRIDES: "midas_milyem_overrides_v1",
  LOGS: "midas_milyem_action_logs_v1",
  DATASET: "midas_milyem_dataset_v1",
} as const;

// --- STORAGE HELPERS (Backend API gelince burası /api/milyem endpoint'lerine dönecek) ---

export function loadMilyemDataset(): MilyemDataset {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DATASET);
    if (!raw) return SAMPLE_MILYEM_DATASET;
    const parsed = JSON.parse(raw) as MilyemDataset;
    if (Array.isArray(parsed.mb51) && Array.isArray(parsed.coois)) {
      return parsed;
    }
  } catch {
    // ignore corrupted local storage
  }
  return SAMPLE_MILYEM_DATASET;
}

export function saveMilyemDataset(dataset: MilyemDataset): void {
  localStorage.setItem(STORAGE_KEYS.DATASET, JSON.stringify(dataset));
}

export function loadMilyemRules(): MilyemMaterialRule[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.RULES);
    if (!raw) return DEFAULT_MILYEM_RULES;
    const parsed = JSON.parse(raw) as MilyemMaterialRule[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // fallback
  }
  return DEFAULT_MILYEM_RULES;
}

export function saveMilyemRules(rules: MilyemMaterialRule[]): void {
  localStorage.setItem(STORAGE_KEYS.RULES, JSON.stringify(rules));
}

export function loadOrderOverrides(): Record<string, MilyemOrderOverride> {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.OVERRIDES);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, MilyemOrderOverride>;
  } catch {
    return {};
  }
}

export function saveOrderOverrides(
  overrides: Record<string, MilyemOrderOverride>
): void {
  localStorage.setItem(STORAGE_KEYS.OVERRIDES, JSON.stringify(overrides));
}

export function loadActionLogs(): MilyemActionLog[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.LOGS);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as MilyemActionLog[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveActionLogs(logs: MilyemActionLog[]): void {
  localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(logs));
}

export function resetAllMilyemDemoData(): void {
  localStorage.removeItem(STORAGE_KEYS.RULES);
  localStorage.removeItem(STORAGE_KEYS.OVERRIDES);
  localStorage.removeItem(STORAGE_KEYS.LOGS);
  localStorage.removeItem(STORAGE_KEYS.DATASET);
}

// --- CORE CALCULATION & EVALUATION ENGINE ---

// --- LIVE MSSQL API CLIENT (/api/milyem-rules & /api/milyem-data) ---

export interface MilyemDatasetFetchParams {
  startDate?: string;
  endDate?: string;
  days?: number;
}

export async function fetchMilyemDatasetFromApi(
  params?: MilyemDatasetFetchParams
): Promise<MilyemDataset> {
  const res = await apiClient.get<{
    success: boolean;
    data: MilyemDataset;
  }>("/milyem-data", {
    params: params
      ? {
          ...(params.startDate ? { startDate: params.startDate } : {}),
          ...(params.endDate ? { endDate: params.endDate } : {}),
          ...(params.days ? { days: params.days } : {}),
        }
      : undefined,
  });
  return res.data.data;
}

export type MilyemRuleUpsertPayload = {
  materialNo: string;
  materialDescription?: string;
  ruleType: "ABSOLUTE" | "DIFF";
  minLimit: number;
  maxLimit: number;
  isActive: boolean;
  note?: string;
};

export async function fetchMilyemRulesFromApi(): Promise<MilyemMaterialRule[]> {
  const res = await apiClient.get<{
    success: boolean;
    data: MilyemMaterialRule[];
  }>("/milyem-rules");
  return res.data.data || [];
}

export async function createMilyemRuleApi(
  payload: MilyemRuleUpsertPayload
): Promise<MilyemMaterialRule> {
  const res = await apiClient.post<{
    success: boolean;
    data: MilyemMaterialRule;
  }>("/milyem-rules", payload);
  return res.data.data;
}

export async function updateMilyemRuleApi(
  id: string,
  payload: Partial<MilyemRuleUpsertPayload>
): Promise<MilyemMaterialRule> {
  const res = await apiClient.put<{
    success: boolean;
    data: MilyemMaterialRule;
  }>(`/milyem-rules/${id}`, payload);
  return res.data.data;
}

export async function toggleMilyemRuleApi(
  id: string,
  isActive: boolean
): Promise<MilyemMaterialRule> {
  const res = await apiClient.patch<{
    success: boolean;
    data: MilyemMaterialRule;
  }>(`/milyem-rules/${id}/toggle`, { isActive });
  return res.data.data;
}

export async function deleteMilyemRuleApi(id: string): Promise<void> {
  await apiClient.delete(`/milyem-rules/${id}`);
}

export async function bulkImportMilyemRulesApi(
  items: Array<{
    materialNo: string;
    minLimit: number;
    maxLimit: number;
    materialDescription?: string;
    ruleType?: "ABSOLUTE" | "DIFF";
    note?: string;
  }>
): Promise<{
  message: string;
  stats: { inserted: number; updated: number; skipped: number };
}> {
  const res = await apiClient.post("/milyem-rules/bulk-import", { items });
  return {
    message: res.data.message,
    stats: res.data.stats,
  };
}

// --- LIVE MSSQL MAIL & DEVIATION ENGINE API (/api/milyem-mail) ---

export async function fetchMilyemMailConfigApi(): Promise<MilyemMailConfig> {
  const res = await apiClient.get<{ success: boolean; data: MilyemMailConfig }>(
    "/milyem-mail/config"
  );
  return res.data.data;
}

export async function fetchMilyemDeviationCasesApi(
  status?: string
): Promise<MilyemDeviationCase[]> {
  const res = await apiClient.get<{
    success: boolean;
    data: MilyemDeviationCase[];
  }>("/milyem-mail/cases", {
    params: status ? { status } : undefined,
  });
  return res.data.data || [];
}

export async function fetchMilyemMailLogsApi(): Promise<MilyemMailLogRecord[]> {
  const res = await apiClient.get<{
    success: boolean;
    data: MilyemMailLogRecord[];
  }>("/milyem-mail/logs");
  return res.data.data || [];
}

export function mapEvaluatedOrderToMailPayload(o: MilyemEvaluatedOrder) {
  return {
    orderNo: o.orderNo,
    materialNo: o.materialNo,
    materialShortText: o.materialShortText,
    readingTag: o.readingTag,
    productionDate: o.productionDate,
    analysisDate: o.lastAnalysisDate,
    ayarlananMilyem: o.ayarlananMilyem,
    labMilyem: o.labMilyem,
    fark: o.fark,
    evalStatus: o.evalStatus,
    appliedRuleSummary: formatRuleSummary(o.appliedRule),
    note: o.note,
  };
}

export async function previewMilyemMailApi(
  orders: MilyemEvaluatedOrder[],
  includeAllOpenReminders = false
): Promise<MilyemMailPreviewData> {
  const res = await apiClient.post<{
    success: boolean;
    data: MilyemMailPreviewData;
  }>("/milyem-mail/preview", {
    orders: orders.map(mapEvaluatedOrderToMailPayload),
    includeAllOpenReminders,
  });
  return res.data.data;
}

export async function sendMilyemMailApi(payload: {
  selectedOrders?: MilyemEvaluatedOrder[];
  includeReminderCaseIds?: number[];
  includeDueReminders?: boolean;
  recipientsTo: string[];
  recipientsCc?: string[];
  replyTo?: string;
  subject: string;
  introMessage?: string;
}): Promise<{
  message: string;
  data: {
    batchId: string;
    deliveryStatus: "SENT" | "FAILED";
    initialCount: number;
    reminderCount: number;
    escalationApplied: boolean;
  };
}> {
  const res = await apiClient.post("/milyem-mail/send", {
    ...payload,
    selectedOrders: payload.selectedOrders?.map(mapEvaluatedOrderToMailPayload),
  });
  return {
    message: res.data.message,
    data: res.data.data,
  };
}

export async function resolveMilyemCaseApi(
  caseId: number,
  payload: { resolutionType: string; resolutionNote: string }
): Promise<{ message: string; data: MilyemDeviationCase }> {
  const res = await apiClient.post(`/milyem-mail/cases/${caseId}/resolve`, payload);
  return { message: res.data.message, data: res.data.data };
}

export async function reopenMilyemCaseApi(
  caseId: number
): Promise<{ message: string; data: MilyemDeviationCase }> {
  const res = await apiClient.post(`/milyem-mail/cases/${caseId}/reopen`);
  return { message: res.data.message, data: res.data.data };
}

export async function parseToleranceExcelFile(
  file: File
): Promise<
  Array<{
    materialNo: string;
    minLimit: number;
    maxLimit: number;
    materialDescription?: string;
  }>
> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!firstSheet) {
    throw new Error("Excel dosyasında okunabilir sayfa bulunamadı.");
  }

  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
    firstSheet,
    { defval: "" }
  );

  const items: Array<{
    materialNo: string;
    minLimit: number;
    maxLimit: number;
    materialDescription?: string;
  }> = [];

  for (const row of rawRows) {
    const matRaw =
      row["MATNR"] ??
      row["matnr"] ??
      row["Malzeme"] ??
      row["Malzeme Kodu"] ??
      row["materialNo"] ??
      "";
    const minRaw =
      row["ZMIN"] ??
      row["zmin"] ??
      row["Alt Limit"] ??
      row["Min"] ??
      row["minLimit"] ??
      "";
    const maxRaw =
      row["ZMAX"] ??
      row["zmax"] ??
      row["Üst Limit"] ??
      row["Max"] ??
      row["maxLimit"] ??
      "";
    const descRaw =
      row["Açıklama"] ??
      row["Malzeme Açıklaması"] ??
      row["MAKTX"] ??
      "";

    const materialNo = String(matRaw).trim().toUpperCase();
    const minLimit = toNumber(minRaw);
    const maxLimit = toNumber(maxRaw);

    if (!materialNo || materialNo === "*" || minLimit <= 0 || maxLimit <= 0) {
      continue;
    }

    items.push({
      materialNo,
      minLimit,
      maxLimit,
      materialDescription: String(descRaw).trim() || undefined,
    });
  }

  if (items.length === 0) {
    throw new Error(
      "Geçerli MATNR, ZMIN, ZMAX satırı bulunamadı. Başlık satırının MATNR / ZMIN / ZMAX olduğundan emin olun."
    );
  }

  return items;
}

export function extractCaratColorFromMaterial(materialNo: string): {
  carat: string;
  color: string;
} {
  // Örn: YS000441-14Y -> carat: 14, color: Y | AR001219-08Y -> carat: 8, color: Y
  const match = materialNo.match(/-(\d{1,2})([A-ZÇĞİÖŞÜ])$/i);
  if (!match) return { carat: "-", color: "-" };
  const carat = String(parseInt(match[1], 10));
  const color = match[2].toUpperCase();
  return { carat, color };
}

/**
 * DB'de (milyem_material_rules) özel ZMIN–ZMAX kaydı olmayan malzemeler için
 * uygulanan standart tolerans kuralı (Lab Milyem − Ayarlanan Milyem: -0,3 / +2,0).
 */
export const STANDARD_TOLERANCE_RULE: MilyemMaterialRule = {
  id: "standard-tolerance",
  materialNo: "*",
  materialDescription: "Standart Tolerans (-0,3 / +2,0)",
  ruleType: "DIFF",
  minLimit: -0.3,
  maxLimit: 2.0,
  isActive: true,
  updatedAt: "",
};

/**
 * Malzeme bazlı ZMIN–ZMAX kuralları veritabanında ve yönetim ekranında tutulmaya devam eder,
 * ancak değerlendirme motorunda devre dışıdır: tüm malzemeler için Standart (-0,3 / +2,0) uygulanır.
 */
export const USE_MATERIAL_SPECIFIC_RULES = false;

export function resolveRuleForMaterial(
  materialNo: string,
  rules: MilyemMaterialRule[]
): { rule: MilyemMaterialRule; isCustom: boolean } {
  if (USE_MATERIAL_SPECIFIC_RULES) {
    const normalized = materialNo.trim().toUpperCase();
    const specific = rules.find(
      (r) =>
        r.isActive &&
        r.materialNo !== "*" &&
        r.materialNo.trim().toUpperCase() === normalized
    );
    if (specific) {
      return { rule: specific, isCustom: true };
    }
  }
  return {
    rule: STANDARD_TOLERANCE_RULE,
    isCustom: false,
  };
}

/** Standart dışı görünse bile |Lab − Ayarlanan| < 0,5 olan kayıtlar tolere edilebilir sayılır ve mail dışı kalır */
export const TOLERABLE_DIFF_THRESHOLD = 0.5;

export function evaluateOrderStatus(
  labMilyem: number | null,
  fark: number | null,
  rule: MilyemMaterialRule | null
): MilyemEvalStatus {
  if (labMilyem === null || fark === null || Number.isNaN(labMilyem)) {
    return "PENDING_LAB";
  }

  if (!rule) {
    return "NO_RULE";
  }

  // Küçük floating point sapmalarını önlemek için 4 ondalığa yuvarla
  const roundedLab = Math.round(labMilyem * 10000) / 10000;
  const roundedDiff = Math.round(fark * 10000) / 10000;

  let rawStatus: "LOW" | "HIGH" | "NORMAL" = "NORMAL";
  if (rule.ruleType === "ABSOLUTE") {
    if (roundedLab < rule.minLimit) rawStatus = "LOW";
    else if (roundedLab > rule.maxLimit) rawStatus = "HIGH";
  } else {
    // DIFF mode
    if (roundedDiff < rule.minLimit) rawStatus = "LOW";
    else if (roundedDiff > rule.maxLimit) rawStatus = "HIGH";
  }

  if (
    rawStatus !== "NORMAL" &&
    Math.abs(roundedDiff) < TOLERABLE_DIFF_THRESHOLD
  ) {
    return "TOLERABLE";
  }

  return rawStatus;
}

/**
 * Her ZLAB ölçümünü tabloda bağımsız bir satır olarak değerlendirir.
 * Henüz ZLAB ölçümü gelmemiş siparişler için 1 adet PENDING_LAB satırı üretir.
 */
export function evaluateMilyemOrders(
  dataset: MilyemDataset,
  rules: MilyemMaterialRule[],
  overrides: Record<string, MilyemOrderOverride>
): MilyemEvaluatedOrder[] {
  // 1. MB51 satırlarını sipariş bazlı grupla
  const mb51ByOrder = new Map<string, MilyemMb51Item[]>();
  for (const item of dataset.mb51) {
    const list = mb51ByOrder.get(item.orderNo) || [];
    list.push(item);
    mb51ByOrder.set(item.orderNo, list);
  }

  // 2. ZLAB ölçümlerini sipariş bazlı grupla
  const zlabByOrder = new Map<string, MilyemLabReading[]>();
  for (const reading of dataset.zlab) {
    const list = zlabByOrder.get(reading.orderNo) || [];
    list.push(reading);
    zlabByOrder.set(reading.orderNo, list);
  }

  // 3. COOIS ana listesini oluştur (COOIS boşsa MB51 benzersiz siparişlerinden türet)
  const baseOrders: MilyemCooisOrder[] =
    dataset.coois.length > 0
      ? dataset.coois
      : Array.from(mb51ByOrder.keys()).map((orderNo) => {
          const z = zlabByOrder.get(orderNo)?.[0];
          return {
            orderNo,
            materialNo: z?.materialNo || "-",
            materialShortText: z?.materialShortText || "-",
          };
        });

  const rows: MilyemEvaluatedOrder[] = [];

  for (const coois of baseOrders) {
    const mb51Items = mb51ByOrder.get(coois.orderNo) || [];
    const labReadings = zlabByOrder.get(coois.orderNo) || [];
    const override = overrides[coois.orderNo];

    const totalQty = mb51Items.reduce((sum, i) => sum + i.qty, 0);
    const totalHasQty = mb51Items.reduce((sum, i) => sum + i.hasQty, 0);

    const parsedMeta = extractCaratColorFromMaterial(coois.materialNo);
    const firstZ = labReadings[0];
    const isSilverOrder =
      coois.materialNo.toUpperCase().endsWith("-92G") ||
      (firstZ?.color || parsedMeta.color).toUpperCase() === "G" ||
      (labReadings.length > 0 &&
        labReadings.some((r) => r.goldMilyem === 0 && r.silverMilyem > 0));

    // Altın siparişlerde MB51 Has Değeri / Toplam Miktar * 1000;
    // Gümüş siparişlerde SAP Has Değerini 0 bıraktığı için SK000001 (1000 ayar gümüş) miktarından hesaplanır.
    let ayarlananMilyem = 0;
    if (totalQty !== 0) {
      if (Math.abs(totalHasQty) > 0.0001) {
        ayarlananMilyem = (totalHasQty / totalQty) * 1000;
      } else if (isSilverOrder) {
        const pureSilverQty = mb51Items
          .filter(
            (i) =>
              i.materialCode.toUpperCase() === "SK000001" ||
              i.materialDescription.toUpperCase().includes("1000 AYAR")
          )
          .reduce((sum, i) => sum + i.qty, 0);
        ayarlananMilyem =
          Math.abs(pureSilverQty) > 0.0001
            ? (pureSilverQty / totalQty) * 1000
            : 0;
      }
    }

    const { rule, isCustom } = resolveRuleForMaterial(coois.materialNo, rules);
    const productionDate = mb51Items[0]?.postingDate || "-";

    // Ölçümleri analiz tarihine göre kronolojik sırala (aynı tarihte orijinal kayıt sırası korunur)
    const sortedReadings = labReadings
      .map((reading, originalIdx) => ({ reading, originalIdx }))
      .sort((a, b) => {
        const dateCmp = (a.reading.analysisDate || "").localeCompare(
          b.reading.analysisDate || ""
        );
        return dateCmp !== 0 ? dateCmp : a.originalIdx - b.originalIdx;
      })
      .map((entry) => entry.reading);

    // Altın=0 ve Gümüş=0 olan satırlar (ör. Tekrar=TEKRAR, henüz sonucu girilmemiş) gerçek ölçüm değildir
    const validReadings = sortedReadings.filter(
      (r) => r.goldMilyem > 0 || r.silverMilyem > 0
    );

    if (validReadings.length === 0) {
      // Sadece SK... bileşenlerinden (alaşım/bakır/çinko vb.) oluşan ve laboratuvar
      // kaydı bulunmayan siparişler "Analiz Bekliyor" olarak gösterilmez;
      // altın siparişlerinin içindeki SK satırları ise Ayarlanan Milyem hesabı için korunur.
      const isOnlySkOrder =
        mb51Items.length > 0 &&
        mb51Items.every((i) => i.materialCode.toUpperCase().startsWith("SK"));
      if (isOnlySkOrder && sortedReadings.length === 0) {
        continue;
      }

      const hasTekrarPlaceholder = sortedReadings.some(
        (r) =>
          r.note2.toUpperCase().includes("TEKRAR") ||
          r.tag.toUpperCase().includes("TEKRAR")
      );
      const lastPlaceholder = sortedReadings[sortedReadings.length - 1];
      rows.push({
        rowKey: `${coois.orderNo}::pending`,
        orderNo: coois.orderNo,
        productionDate,
        materialNo: coois.materialNo,
        materialShortText: coois.materialShortText,
        carat: firstZ?.carat || parsedMeta.carat,
        color: firstZ?.color || parsedMeta.color,
        department: firstZ?.department || "Atölye",
        totalQty,
        totalHasQty,
        ayarlananMilyem,
        labMilyem: null,
        fark: null,
        evalStatus: "PENDING_LAB",
        appliedRule: rule,
        isCustomRule: isCustom,
        mb51Items,
        labReadings: sortedReadings,
        activeReading: lastPlaceholder || null,
        readingTag: hasTekrarPlaceholder ? "TEKRAR" : lastPlaceholder?.tag || "",
        readingIndex: 0,
        readingTotal: sortedReadings.length,
        hasMultipleReadings: sortedReadings.length > 1,
        isLatestReading: true,
        isSuperseded: false,
        hasResolvedPriorDeviation: false,
        priorDeviationLab: null,
        note: override?.note || "",
        lastMailedAt: override?.lastMailedAt || null,
        lastAnalysisDate: lastPlaceholder?.analysisDate || null,
      });
      continue;
    }

    const readingEvaluations = validReadings.map((reading) => {
      const labMilyem =
        isSilverOrder && reading.goldMilyem === 0
          ? reading.silverMilyem
          : reading.goldMilyem;
      const fark = labMilyem - ayarlananMilyem;
      const evalStatus = evaluateOrderStatus(labMilyem, fark, rule);
      return { reading, labMilyem, fark, evalStatus };
    });

    const latestEval = readingEvaluations[readingEvaluations.length - 1];
    const isLatestNormal =
      latestEval.evalStatus === "NORMAL" ||
      latestEval.evalStatus === "TOLERABLE";
    const priorDeviation = readingEvaluations
      .slice(0, -1)
      .reverse()
      .find((e) => e.evalStatus === "LOW" || e.evalStatus === "HIGH");

    readingEvaluations.forEach(({ reading, labMilyem, fark, evalStatus }, idx) => {
      const isLatestReading = idx === readingEvaluations.length - 1;
      const isSuperseded =
        !isLatestReading &&
        isLatestNormal &&
        (evalStatus === "LOW" || evalStatus === "HIGH");

      const combinedTag =
        reading.tag && reading.note2 && reading.tag.toUpperCase() !== reading.note2.toUpperCase()
          ? `${reading.tag} · ${reading.note2}`
          : reading.tag || reading.note2 || "";

      rows.push({
        rowKey: `${coois.orderNo}::${reading.id}`,
        orderNo: coois.orderNo,
        productionDate,
        materialNo: reading.materialNo || coois.materialNo,
        materialShortText: reading.materialShortText || coois.materialShortText,
        carat: reading.carat || parsedMeta.carat,
        color: reading.color || parsedMeta.color,
        department: reading.department || "Atölye",
        totalQty,
        totalHasQty,
        ayarlananMilyem,
        labMilyem,
        fark,
        evalStatus,
        appliedRule: rule,
        isCustomRule: isCustom,
        mb51Items,
        labReadings: sortedReadings,
        activeReading: reading,
        readingTag: combinedTag,
        readingIndex: idx + 1,
        readingTotal: validReadings.length,
        hasMultipleReadings: validReadings.length > 1,
        isLatestReading,
        isSuperseded,
        hasResolvedPriorDeviation: Boolean(
          isLatestReading && isLatestNormal && priorDeviation
        ),
        priorDeviationLab:
          isLatestReading && isLatestNormal && priorDeviation
            ? priorDeviation.labMilyem
            : null,
        note: override?.note || "",
        lastMailedAt: override?.lastMailedAt || null,
        lastAnalysisDate: reading.analysisDate || null,
      });
    });
  }

  // En yeni üretim tarihli siparişler en üstte görünsün
  rows.sort((a, b) => {
    const dateCmp = (b.productionDate || "").localeCompare(a.productionDate || "");
    if (dateCmp !== 0) return dateCmp;
    const ordCmp = b.orderNo.localeCompare(a.orderNo, undefined, { numeric: true });
    if (ordCmp !== 0) return ordCmp;
    return b.readingIndex - a.readingIndex;
  });

  return rows;
}

// --- FORMATTING HELPERS ---

export function formatMilyem(value: number | null, digits = 1): string {
  if (value === null || Number.isNaN(value)) return "—";
  return value.toLocaleString("tr-TR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatDiff(
  value: number | null,
  maxDigits = 2,
  minDigits = 1
): string {
  if (value === null || Number.isNaN(value)) return "—";
  const factor = Math.pow(10, maxDigits);
  const rounded = Math.round(value * factor) / factor;
  const safe = Math.abs(rounded) < 1e-9 ? 0 : rounded;
  const prefix = safe > 0 ? "+" : "";
  return `${prefix}${safe.toLocaleString("tr-TR", {
    minimumFractionDigits: Math.min(minDigits, maxDigits),
    maximumFractionDigits: maxDigits,
  })}`;
}

export function formatGram(value: number, digits = 2): string {
  return `${Math.abs(value).toLocaleString("tr-TR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })} g`;
}

export function formatRuleSummary(rule: MilyemMaterialRule | null): string {
  if (!rule) return "Standart (-0,3 / +2,0)";
  if (rule.ruleType === "ABSOLUTE") {
    return `${formatMilyem(rule.minLimit, 1)} – ${formatMilyem(rule.maxLimit, 1)} milyem`;
  }
  return `Standart (${formatDiff(rule.minLimit, 1)} / ${formatDiff(rule.maxLimit, 1)})`;
}

export function getColorLabel(color: string): string {
  switch (color.toUpperCase()) {
    case "Y":
      return "Yeşil";
    case "B":
      return "Beyaz";
    case "K":
      return "Kırmızı";
    case "G":
      return "Gümüş";
    default:
      return color || "-";
  }
}

// --- EXCEL PARSE & EXPORT ---

function toNumber(val: unknown): number {
  if (typeof val === "number") return val;
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return 0;
    // Handle Turkish formatting like -4.000,50 or -1333,5
    if (trimmed.includes(",") && trimmed.includes(".")) {
      return Number(trimmed.replace(/\./g, "").replace(",", ".")) || 0;
    }
    if (trimmed.includes(",")) {
      return Number(trimmed.replace(",", ".")) || 0;
    }
    return Number(trimmed) || 0;
  }
  return 0;
}

function toIsoDate(val: unknown): string {
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString().slice(0, 10);
  }
  if (typeof val === "number") {
    // Excel serial date
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed) {
      const m = String(parsed.m).padStart(2, "0");
      const d = String(parsed.d).padStart(2, "0");
      return `${parsed.y}-${m}-${d}`;
    }
  }
  const str = String(val || "").trim();
  if (!str) return "";
  // dd.mm.yyyy
  const trMatch = str.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (trMatch) {
    return `${trMatch[3]}-${trMatch[2].padStart(2, "0")}-${trMatch[1].padStart(2, "0")}`;
  }
  return str.slice(0, 10);
}

export async function parseMilyemExcelFile(file: File): Promise<MilyemDataset> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array", cellDates: true });

  const findSheet = (candidates: string[]) => {
    const name = workbook.SheetNames.find((s) =>
      candidates.some((c) => s.toLowerCase().includes(c.toLowerCase()))
    );
    return name ? workbook.Sheets[name] : null;
  };

  const mb51Sheet = findSheet(["mb51"]);
  const zlabSheet = findSheet(["zlab"]);
  const cooisSheet = findSheet(["coois"]);

  if (!mb51Sheet) {
    throw new Error("Excel dosyasında 'MB51' sekmesi bulunamadı.");
  }

  // Parse MB51
  const mb51Raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(mb51Sheet, {
    defval: "",
  });
  const mb51: MilyemMb51Item[] = [];
  for (const row of mb51Raw) {
    const orderNo = String(row["Sipariş"] ?? row["Siparis"] ?? "").trim();
    if (!orderNo) continue;
    mb51.push({
      orderNo,
      materialCode: String(row["Malzeme"] ?? "").trim(),
      materialDescription: String(
        row["Malzeme açıklama"] ?? row["Malzeme kısa metni"] ?? ""
      ).trim(),
      qty: toNumber(row["Miktar"]),
      hasQty: toNumber(row["Has Miktarı"] ?? row["Has Miktar"]),
      postingDate: toIsoDate(row["Tarih"]),
    });
  }

  // Parse ZLAB (row array to preserve duplicate 'Açıklama' columns)
  const zlab: MilyemLabReading[] = [];
  if (zlabSheet) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(zlabSheet, {
      header: 1,
      defval: "",
    });
    const headerRowIndex = rows.findIndex((r) =>
      r.some((cell) => String(cell).trim().toLowerCase() === "sipariş")
    );
    if (headerRowIndex >= 0) {
      let counter = 1;
      for (let i = headerRowIndex + 1; i < rows.length; i++) {
        const r = rows[i];
        const orderNo = String(r[0] ?? "").trim();
        if (!orderNo) continue;
        const goldVal = toNumber(r[7]);
        if (goldVal <= 0) continue;
        zlab.push({
          id: `zlab-upload-${counter++}`,
          orderNo,
          department: String(r[1] ?? "Atölye").trim(),
          materialNo: String(r[2] ?? "").trim(),
          oldMaterialNo: String(r[3] ?? "").trim(),
          materialShortText: String(r[4] ?? "").trim(),
          carat: String(r[5] ?? "").trim(),
          color: String(r[6] ?? "").trim(),
          goldMilyem: goldVal,
          silverMilyem: toNumber(r[8]),
          tag: String(r[9] ?? "").trim(),
          note2: String(r[10] ?? "").trim(),
          analysisDate: toIsoDate(r[11]),
        });
      }
    }
  }

  // Parse COOIS
  const coois: MilyemCooisOrder[] = [];
  if (cooisSheet) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(cooisSheet, {
      header: 1,
      defval: "",
    });
    const headerRowIndex = rows.findIndex((r) =>
      r.some((cell) => String(cell).trim().toLowerCase() === "sipariş")
    );
    if (headerRowIndex >= 0) {
      for (let i = headerRowIndex + 1; i < rows.length; i++) {
        const r = rows[i];
        const orderNo = String(r[0] ?? "").trim();
        if (!orderNo) continue;
        coois.push({
          orderNo,
          materialNo: String(r[1] ?? "").trim(),
          materialShortText: String(r[2] ?? "").trim(),
        });
      }
    }
  }

  if (mb51.length === 0) {
    throw new Error("MB51 sekmesinde okunabilir sipariş verisi bulunamadı.");
  }

  return {
    sourceLabel: `Yüklenen Excel: ${file.name}`,
    loadedAt: new Date().toISOString(),
    mb51,
    zlab,
    coois,
  };
}

const EXCEL_EPOCH_UTC_MS = Date.UTC(1899, 11, 30);
const MS_PER_DAY = 86_400_000;

function parseIsoDateToExcelSerial(
  iso: string | null | undefined
): number | null {
  if (!iso || iso === "-") return null;
  const match = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return (Date.UTC(year, month - 1, day) - EXCEL_EPOCH_UTC_MS) / MS_PER_DAY;
}

function parseIsoDateTimeToExcelSerial(
  iso: string | null | undefined
): number | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const localAsUtcMs = Date.UTC(
    d.getFullYear(),
    d.getMonth(),
    d.getDate(),
    d.getHours(),
    d.getMinutes(),
    d.getSeconds()
  );
  return (localAsUtcMs - EXCEL_EPOCH_UTC_MS) / MS_PER_DAY;
}

export function exportMilyemReportToExcel(
  orders: MilyemEvaluatedOrder[],
  datasetLabel: string
): void {
  const rows = orders.map((o) => ({
    Sipariş: o.orderNo,
    "Üretim Tarihi": o.productionDate === "-" ? "" : o.productionDate,
    "Analiz Tarihi": o.lastAnalysisDate || "Bekliyor",
    Malzeme: o.materialNo,
    "Malzeme Kısa Metni": o.materialShortText,
    Ayar: o.carat,
    Renk: getColorLabel(o.color),
    "Ayarlanan Milyem": Number(o.ayarlananMilyem.toFixed(2)),
    "Laboratuar Milyem":
      o.labMilyem !== null ? Number(o.labMilyem.toFixed(2)) : "Bekliyor",
    Ölçüm:
      o.readingTag ||
      (o.hasMultipleReadings ? `${o.readingIndex}/${o.readingTotal}` : ""),
    Fark:
      o.fark !== null
        ? Number(o.fark.toFixed(2)) === 0
          ? 0
          : Number(o.fark.toFixed(2))
        : "",
    Değerlendirme: o.isSuperseded
      ? "Giderildi (Son Ölçüm Normal)"
      : o.evalStatus === "LOW"
        ? "Standart Altı (Kırmızı)"
        : o.evalStatus === "HIGH"
          ? "Standart Üstü (Mavi)"
          : o.evalStatus === "TOLERABLE"
            ? "Tolere Edilebilir (Fark < 0,5)"
            : o.evalStatus === "PENDING_LAB"
              ? "Analiz Bekliyor"
              : o.evalStatus === "NO_RULE"
                ? "Kural Tanımsız"
                : o.hasResolvedPriorDeviation
                  ? "Normal (Önceki Sapma Giderildi)"
                  : "Normal",
    "Uygulanan Kural": o.isCustomRule
      ? `Malzeme Özel — ${formatRuleSummary(o.appliedRule)}`
      : formatRuleSummary(o.appliedRule),
    Açıklama: o.note,
    "Mail Bildirimi": o.lastMailedAt
      ? new Date(o.lastMailedAt).toLocaleString("tr-TR")
      : "",
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);

  // Tarih sütunlarını Excel'in gerçek Tarih (serial + numFmt) hücrelerine dönüştür
  orders.forEach((o, idx) => {
    const excelRowIdx = idx + 1; // 0: başlık satırı

    const prodSerial = parseIsoDateToExcelSerial(o.productionDate);
    if (prodSerial !== null) {
      const addr = XLSX.utils.encode_cell({ r: excelRowIdx, c: 1 });
      worksheet[addr] = { t: "n", v: prodSerial, z: "dd.mm.yyyy" };
    }

    const analysisSerial = parseIsoDateToExcelSerial(o.lastAnalysisDate);
    if (analysisSerial !== null) {
      const addr = XLSX.utils.encode_cell({ r: excelRowIdx, c: 2 });
      worksheet[addr] = { t: "n", v: analysisSerial, z: "dd.mm.yyyy" };
    }

    const mailSerial = parseIsoDateTimeToExcelSerial(o.lastMailedAt);
    if (mailSerial !== null) {
      const addr = XLSX.utils.encode_cell({ r: excelRowIdx, c: 14 });
      worksheet[addr] = { t: "n", v: mailSerial, z: "dd.mm.yyyy hh:mm" };
    }
  });

  worksheet["!cols"] = [
    { wch: 12 }, // Sipariş
    { wch: 14 }, // Üretim Tarihi
    { wch: 14 }, // Analiz Tarihi
    { wch: 16 }, // Malzeme
    { wch: 42 }, // Malzeme Kısa Metni
    { wch: 8 },  // Ayar
    { wch: 10 }, // Renk
    { wch: 16 }, // Ayarlanan Milyem
    { wch: 16 }, // Laboratuar Milyem
    { wch: 12 }, // Ölçüm
    { wch: 10 }, // Fark
    { wch: 24 }, // Değerlendirme
    { wch: 30 }, // Uygulanan Kural
    { wch: 38 }, // Açıklama
    { wch: 18 }, // Mail Bildirimi
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "FR.KL.76 Milyem Kontrol");

  const datePart = orders[0]?.productionDate || new Date().toISOString().slice(0, 10);
  const safeName = `Atolye_Gunluk_Milyem_Kontrol_${datePart}.xlsx`;
  XLSX.writeFile(workbook, safeName);
  void datasetLabel;
}
