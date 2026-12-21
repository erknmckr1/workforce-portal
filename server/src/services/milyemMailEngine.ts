import crypto from "crypto";
import { MilyemDeviationCase, MilyemMailLog } from "../models";
import type { MilyemCaseEvalStatus } from "../models/MilyemDeviationCase";
import type {
  MilyemMailKind,
  MilyemMailTriggerType,
} from "../models/MilyemMailLog";
import {
  sendMilyemDigestEmail,
  type MilyemDigestRowInput,
} from "./milyemEmailService";

export interface IncomingEvaluatedOrderItem {
  orderNo: string;
  materialNo: string;
  materialShortText?: string;
  readingTag?: string;
  productionDate?: string;
  analysisDate?: string | null;
  ayarlananMilyem: number;
  labMilyem: number | null;
  fark: number | null;
  evalStatus: "NORMAL" | "TOLERABLE" | "LOW" | "HIGH" | "PENDING_LAB" | "NO_RULE";
  appliedRuleSummary?: string;
  note?: string;
}

export interface MilyemMailRuntimeConfig {
  defaultTo: string[];
  defaultCc: string[];
  escalationCc: string[];
  replyTo: string;
  usesDedicatedSmtp: boolean;
  schedulerEnabled: boolean;
  scheduleHours: string[];
  reminderHours: number;
  maxReminders: number;
  escalationAfterReminders: number;
  startDate: string;
}

const parseAddressList = (raw?: string): string[] => {
  if (!raw) return [];
  return Array.from(
    new Set(
      raw
        .split(/[;,]/)
        .map((s) => s.trim())
        .filter(Boolean)
    )
  );
};

export const getMilyemMailConfig = (): MilyemMailRuntimeConfig => {
  const defaultTo = parseAddressList(process.env.MILYEM_MAIL_TO);
  const defaultCc = parseAddressList(process.env.MILYEM_MAIL_CC);
  const escalationCc = parseAddressList(process.env.MILYEM_MAIL_ESCALATION_CC);
  const replyTo = (process.env.MILYEM_MAIL_REPLY_TO || "").trim();
  const scheduleHours = parseAddressList(
    process.env.MILYEM_MAIL_SCHEDULE_HOURS || "08:00"
  );

  const reminderHoursRaw = Number(process.env.MILYEM_REMINDER_HOURS);
  const maxRemindersRaw = Number(process.env.MILYEM_MAX_REMINDERS);
  const escalationAfterRaw = Number(
    process.env.MILYEM_ESCALATION_AFTER_REMINDERS
  );

  return {
    defaultTo,
    defaultCc,
    escalationCc,
    replyTo,
    usesDedicatedSmtp: Boolean(process.env.MILYEM_EMAIL_USERNAME),
    schedulerEnabled: process.env.MILYEM_MAIL_SCHEDULER_ENABLED === "true",
    scheduleHours: scheduleHours.length > 0 ? scheduleHours : ["08:00"],
    reminderHours:
      Number.isFinite(reminderHoursRaw) && reminderHoursRaw > 0
        ? reminderHoursRaw
        : 24,
    maxReminders:
      Number.isFinite(maxRemindersRaw) && maxRemindersRaw >= 0
        ? maxRemindersRaw
        : 3,
    escalationAfterReminders:
      Number.isFinite(escalationAfterRaw) && escalationAfterRaw >= 1
        ? escalationAfterRaw
        : 2,
    startDate: (process.env.MILYEM_MAIL_START_DATE || "").trim(),
  };
};

export const buildDeviationFingerprint = (item: {
  orderNo: string;
  materialNo: string;
  labMilyem: number;
  analysisDate?: string | null;
}): string => {
  const cleanOrder = String(item.orderNo || "").trim().toUpperCase();
  const cleanMat = String(item.materialNo || "").trim().toUpperCase();
  const labStr = Number(item.labMilyem).toFixed(2);
  const dateStr = String(item.analysisDate || "-").slice(0, 10);
  return `${cleanOrder}|${cleanMat}|${labStr}|${dateStr}`;
};

const passesStartDateGuard = (
  item: IncomingEvaluatedOrderItem,
  startDate: string
): boolean => {
  if (!startDate) return true;
  const effectiveDate = (item.analysisDate || item.productionDate || "").slice(
    0,
    10
  );
  if (!effectiveDate || effectiveDate === "-") return true;
  return effectiveDate >= startDate;
};

/**
 * Verilen sipariş özet listesini (her siparişin son ölçümü) MSSQL milyem_deviation_cases
 * tablosuyla senkronize eder:
 * - Son ölçümü NORMAL olan siparişin OPEN sapma kaydını otomatik RESOLVED_RETEST yapar.
 * - Son ölçümü LOW/HIGH olan siparişler için henüz kayıt yoksa OPEN case açar.
 */
export const syncDeviationCasesFromOrders = async (
  orders: IncomingEvaluatedOrderItem[]
): Promise<{
  autoResolvedCount: number;
  createdCount: number;
}> => {
  const cfg = getMilyemMailConfig();
  let autoResolvedCount = 0;
  let createdCount = 0;

  for (const item of orders) {
    const cleanOrder = String(item.orderNo || "").trim();
    if (!cleanOrder) continue;

    // 1. Siparişin son ölçümü NORMAL veya TOLERABLE (fark < 0,5) olduysa tüm OPEN sapmalarını otomatik kapat
    if (item.evalStatus === "NORMAL" || item.evalStatus === "TOLERABLE") {
      const openCases = await MilyemDeviationCase.findAll({
        where: { orderNo: cleanOrder, status: "OPEN" },
      });
      for (const openCase of openCases) {
        await openCase.update({
          status: "RESOLVED_RETEST",
          resolutionType: "RETEST_NORMAL",
          resolutionNote:
            item.evalStatus === "TOLERABLE"
              ? `Son ZLABR ölçümü (${Number(item.labMilyem ?? 0).toFixed(1)} milyem, fark < 0,5) tolere edilebilir sınırda olduğu için otomatik kapatıldı.`
              : `Son ZLABR ölçümü (${Number(item.labMilyem ?? 0).toFixed(1)} milyem) tolerans içi (Normal) geldiği için otomatik kapatıldı.`,
          resolvedBy:
            item.evalStatus === "TOLERABLE"
              ? "Sistem (ZLABR Tolere)"
              : "Sistem (ZLABR Normal)",
          resolvedAt: new Date(),
        });
        autoResolvedCount++;
      }
      continue;
    }

    // 2. Siparişin son ölçümü LOW veya HIGH ise case kaydını oluştur/güncelle
    if (
      (item.evalStatus === "LOW" || item.evalStatus === "HIGH") &&
      item.labMilyem !== null &&
      item.fark !== null
    ) {
      if (!passesStartDateGuard(item, cfg.startDate)) continue;

      const fingerprint = buildDeviationFingerprint({
        orderNo: cleanOrder,
        materialNo: item.materialNo,
        labMilyem: item.labMilyem,
        analysisDate: item.analysisDate,
      });

      const existing = await MilyemDeviationCase.findOne({
        where: { fingerprint },
      });

      if (!existing) {
        await MilyemDeviationCase.create({
          fingerprint,
          orderNo: cleanOrder,
          materialNo: String(item.materialNo || "-").trim().toUpperCase(),
          materialShortText: item.materialShortText || null,
          readingTag: item.readingTag || null,
          productionDate: item.productionDate || null,
          analysisDate: item.analysisDate || null,
          ayarlananMilyem: item.ayarlananMilyem,
          labMilyem: item.labMilyem,
          fark: item.fark,
          evalStatus: item.evalStatus as MilyemCaseEvalStatus,
          appliedRuleSummary: item.appliedRuleSummary || null,
          status: "OPEN",
          reminderCount: 0,
        });
        createdCount++;
      }
    }
  }

  return { autoResolvedCount, createdCount };
};

export const serializeDeviationCase = (c: MilyemDeviationCase) => {
  const rawCreated = (c as any).created_at || c.createdAt;
  return {
    id: c.id,
    fingerprint: c.fingerprint,
    orderNo: c.orderNo,
    materialNo: c.materialNo,
    materialShortText: c.materialShortText || "",
    readingTag: c.readingTag || "",
    productionDate: c.productionDate || "",
    analysisDate: c.analysisDate || "",
    ayarlananMilyem: Number(c.ayarlananMilyem),
    labMilyem: Number(c.labMilyem),
    fark: Number(c.fark),
    evalStatus: c.evalStatus,
    appliedRuleSummary: c.appliedRuleSummary || "",
    status: c.status,
    firstNotifiedAt: c.firstNotifiedAt ? c.firstNotifiedAt.toISOString() : null,
    lastNotifiedAt: c.lastNotifiedAt ? c.lastNotifiedAt.toISOString() : null,
    reminderCount: c.reminderCount,
    resolutionType: c.resolutionType || null,
    resolutionNote: c.resolutionNote || "",
    resolvedBy: c.resolvedBy || null,
    resolvedAt: c.resolvedAt ? c.resolvedAt.toISOString() : null,
    createdAt: rawCreated ? new Date(rawCreated).toISOString() : new Date().toISOString(),
  };
};

export const serializeMailLog = (l: MilyemMailLog) => {
  const rawCreated = (l as any).created_at || l.createdAt;
  return {
    id: l.id,
    batchId: l.batchId,
    caseId: l.caseId,
    orderNo: l.orderNo,
    materialNo: l.materialNo,
    materialShortText: l.materialShortText || "",
    readingTag: l.readingTag || "",
    productionDate: l.productionDate || "",
    analysisDate: l.analysisDate || "",
    ayarlananMilyem: l.ayarlananMilyem !== null ? Number(l.ayarlananMilyem) : null,
    labMilyem: l.labMilyem !== null ? Number(l.labMilyem) : null,
    fark: l.fark !== null ? Number(l.fark) : null,
    evalStatus: l.evalStatus,
    appliedRuleSummary: l.appliedRuleSummary || "",
    mailKind: l.mailKind,
    triggerType: l.triggerType,
    recipientsTo: l.recipientsTo,
    recipientsCc: l.recipientsCc || "",
    subject: l.subject,
    note: l.note || "",
    deliveryStatus: l.deliveryStatus,
    smtpMessageId: l.smtpMessageId || null,
    errorMessage: l.errorMessage || null,
    sentBy: l.sentBy,
    createdAt: rawCreated ? new Date(rawCreated).toISOString() : new Date().toISOString(),
  };
};

/**
 * Dry-Run / Önizleme:
 * Verilen sipariş listesine göre Bölüm 1 (Yeni Sapmalar) ve Bölüm 2 (Önceki Günlerden Hatırlatmalar)
 * kuyruklarını hesaplar; mail göndermez.
 */
export const previewMilyemMailDigest = async (
  orders: IncomingEvaluatedOrderItem[],
  includeAllOpenReminders = false
) => {
  const cfg = getMilyemMailConfig();
  const syncStats =
    orders.length > 0
      ? await syncDeviationCasesFromOrders(orders)
      : { autoResolvedCount: 0, createdCount: 0 };

  const openCases = await MilyemDeviationCase.findAll({
    where: { status: "OPEN" },
    order: [
      ["firstNotifiedAt", "ASC"],
      ["created_at", "ASC"],
    ],
  });

  const nowMs = Date.now();
  const reminderThresholdMs = cfg.reminderHours * 60 * 60 * 1000;

  const initialCases: MilyemDeviationCase[] = [];
  const reminderCases: MilyemDeviationCase[] = [];
  const waitingReminderCases: MilyemDeviationCase[] = [];

  for (const c of openCases) {
    if (!c.firstNotifiedAt) {
      initialCases.push(c);
      continue;
    }

    if (c.reminderCount >= cfg.maxReminders) {
      continue;
    }

    const lastMs = (c.lastNotifiedAt || c.firstNotifiedAt).getTime();
    const isDue = nowMs - lastMs >= reminderThresholdMs;
    if (isDue || includeAllOpenReminders) {
      reminderCases.push(c);
    } else {
      waitingReminderCases.push(c);
    }
  }

  const escalationTriggered = reminderCases.some(
    (c) => c.reminderCount + 1 >= cfg.escalationAfterReminders
  );

  return {
    config: cfg,
    syncStats,
    initialCases: initialCases.map(serializeDeviationCase),
    reminderCases: reminderCases.map(serializeDeviationCase),
    waitingReminderCases: waitingReminderCases.map(serializeDeviationCase),
    escalationTriggered,
  };
};

export interface ExecuteMailSendInput {
  /** Manuel seçilen sipariş listesi (varsa bunlar Bölüm 1 / Manuel olarak değerlendirilir) */
  selectedOrders?: IncomingEvaluatedOrderItem[];
  /** Önceki günlerden açık kalmış hatırlatma case ID'leri (opsiyonel) */
  includeReminderCaseIds?: number[];
  /** Otomatik veya manuel özet gönderiminde açık tüm vadesi gelen hatırlatmaları ekle */
  includeDueReminders?: boolean;
  recipientsTo: string[];
  recipientsCc?: string[];
  replyTo?: string;
  subject: string;
  introMessage?: string;
  triggerType: MilyemMailTriggerType;
  sentBy: string;
}

/**
 * Gerçek SMTP gönderimini yapar, her satırı milyem_mail_logs tablosuna yazar
 * ve gönderim başarılıysa milyem_deviation_cases bildirim sayaçlarını günceller.
 */
export const executeMilyemMailSend = async (input: ExecuteMailSendInput) => {
  const cfg = getMilyemMailConfig();

  // Seçilen siparişler geldiyse önce case kayıtlarını senkronize et
  if (input.selectedOrders && input.selectedOrders.length > 0) {
    await syncDeviationCasesFromOrders(input.selectedOrders);
  }

  const initialRows: Array<{
    row: MilyemDigestRowInput;
    caseModel: MilyemDeviationCase | null;
    mailKind: MilyemMailKind;
  }> = [];

  const reminderRows: Array<{
    row: MilyemDigestRowInput;
    caseModel: MilyemDeviationCase;
    mailKind: MilyemMailKind;
  }> = [];

  const includedCaseIds = new Set<number>();

  // 1. Seçilen siparişleri (veya otomatik modda ilk kez bildirilecekleri) topla
  if (input.selectedOrders && input.selectedOrders.length > 0) {
    for (const item of input.selectedOrders) {
      if (item.labMilyem === null || item.fark === null) continue;
      if (item.evalStatus !== "LOW" && item.evalStatus !== "HIGH") continue;

      const fingerprint = buildDeviationFingerprint({
        orderNo: item.orderNo,
        materialNo: item.materialNo,
        labMilyem: item.labMilyem,
        analysisDate: item.analysisDate,
      });

      const foundCase = await MilyemDeviationCase.findOne({
        where: { fingerprint },
      });

      if (foundCase) {
        includedCaseIds.add(foundCase.id);
      }

      const isAlreadyNotified = Boolean(foundCase?.firstNotifiedAt);
      const digestRow: MilyemDigestRowInput = {
        orderNo: item.orderNo,
        materialNo: item.materialNo,
        materialShortText: item.materialShortText,
        readingTag: item.readingTag,
        productionDate: item.productionDate,
        analysisDate: item.analysisDate || undefined,
        ayarlananMilyem: item.ayarlananMilyem,
        labMilyem: item.labMilyem,
        fark: item.fark,
        evalStatus: item.evalStatus,
        appliedRuleSummary: item.appliedRuleSummary,
        note: item.note,
        firstNotifiedAt: foundCase?.firstNotifiedAt?.toISOString() || null,
        reminderNumber: isAlreadyNotified
          ? (foundCase?.reminderCount || 0) + 1
          : undefined,
      };

      if (isAlreadyNotified && foundCase && input.triggerType === "AUTO") {
        reminderRows.push({
          row: digestRow,
          caseModel: foundCase,
          mailKind: "REMINDER",
        });
      } else {
        initialRows.push({
          row: digestRow,
          caseModel: foundCase,
          mailKind: isAlreadyNotified ? "MANUAL" : "INITIAL",
        });
      }
    }
  } else {
    // Otomatik veya doğrudan kuyruk gönderimi: henüz bildirilmemiş OPEN case'ler
    const unnotified = await MilyemDeviationCase.findAll({
      where: { status: "OPEN", firstNotifiedAt: null },
      order: [["created_at", "ASC"]],
    });

    for (const c of unnotified) {
      includedCaseIds.add(c.id);
      initialRows.push({
        caseModel: c,
        mailKind: "INITIAL",
        row: {
          orderNo: c.orderNo,
          materialNo: c.materialNo,
          materialShortText: c.materialShortText || undefined,
          readingTag: c.readingTag || undefined,
          productionDate: c.productionDate || undefined,
          analysisDate: c.analysisDate || undefined,
          ayarlananMilyem: Number(c.ayarlananMilyem),
          labMilyem: Number(c.labMilyem),
          fark: Number(c.fark),
          evalStatus: c.evalStatus,
          appliedRuleSummary: c.appliedRuleSummary || undefined,
        },
      });
    }
  }

  // 2. Önceki günlerden açık kalan hatırlatma kayıtlarını ekle
  const reminderCaseIds = input.includeReminderCaseIds || [];
  if (reminderCaseIds.length > 0 || input.includeDueReminders) {
    const openNotified = await MilyemDeviationCase.findAll({
      where: { status: "OPEN" },
      order: [["firstNotifiedAt", "ASC"]],
    });

    const nowMs = Date.now();
    const thresholdMs = cfg.reminderHours * 60 * 60 * 1000;

    for (const c of openNotified) {
      if (!c.firstNotifiedAt) continue;
      if (includedCaseIds.has(c.id)) continue;

      const explicitlySelected = reminderCaseIds.includes(c.id);
      const isDue =
        Boolean(input.includeDueReminders) &&
        c.reminderCount < cfg.maxReminders &&
        nowMs - (c.lastNotifiedAt || c.firstNotifiedAt).getTime() >= thresholdMs;

      if (!explicitlySelected && !isDue) continue;

      includedCaseIds.add(c.id);
      reminderRows.push({
        caseModel: c,
        mailKind: "REMINDER",
        row: {
          orderNo: c.orderNo,
          materialNo: c.materialNo,
          materialShortText: c.materialShortText || undefined,
          readingTag: c.readingTag || undefined,
          productionDate: c.productionDate || undefined,
          analysisDate: c.analysisDate || undefined,
          ayarlananMilyem: Number(c.ayarlananMilyem),
          labMilyem: Number(c.labMilyem),
          fark: Number(c.fark),
          evalStatus: c.evalStatus,
          appliedRuleSummary: c.appliedRuleSummary || undefined,
          firstNotifiedAt: c.firstNotifiedAt.toISOString(),
          reminderNumber: c.reminderCount + 1,
        },
      });
    }
  }

  const totalItems = initialRows.length + reminderRows.length;
  if (totalItems === 0) {
    return {
      skipped: true,
      message: "Gönderilecek yeni sapma veya vadesi gelmiş hatırlatma bulunamadı.",
      batchId: null,
      deliveryStatus: null,
      initialCount: 0,
      reminderCount: 0,
    };
  }

  // Eskalasyon kontrolü: hatırlatma sayısı eşiği aşan kayıt varsa yönetici CC'ye eklenir
  const escalationTriggered = reminderRows.some(
    (r) => r.caseModel.reminderCount + 1 >= cfg.escalationAfterReminders
  );

  const finalTo = Array.from(
    new Set(
      (input.recipientsTo.length > 0 ? input.recipientsTo : cfg.defaultTo)
        .map((e) => e.trim())
        .filter(Boolean)
    )
  );

  const mergedCc = [
    ...(input.recipientsCc || cfg.defaultCc),
    ...(escalationTriggered ? cfg.escalationCc : []),
  ];
  const finalCc = Array.from(
    new Set(
      mergedCc
        .map((e) => e.trim())
        .filter((e) => e && !finalTo.includes(e))
    )
  );

  const replyTo = (input.replyTo ?? cfg.replyTo).trim() || undefined;
  const batchId = `MILYEM-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;

  const delivery = await sendMilyemDigestEmail({
    to: finalTo,
    cc: finalCc,
    replyTo,
    subject: input.subject,
    introMessage: input.introMessage,
    initialItems: initialRows.map((x) => x.row),
    reminderItems: reminderRows.map((x) => x.row),
    escalationApplied: escalationTriggered && cfg.escalationCc.length > 0,
    sentBy: input.sentBy,
  });

  const now = new Date();
  const toStr = finalTo.join(", ");
  const ccStr = finalCc.join(", ") || null;

  // Her sapmalı satır için malzeme & sipariş bazlı log kaydı oluştur
  const allEntries = [...initialRows, ...reminderRows];
  for (const entry of allEntries) {
    await MilyemMailLog.create({
      batchId,
      caseId: entry.caseModel ? entry.caseModel.id : null,
      orderNo: entry.row.orderNo,
      materialNo: entry.row.materialNo,
      materialShortText: entry.row.materialShortText || null,
      readingTag: entry.row.readingTag || null,
      productionDate: entry.row.productionDate || null,
      analysisDate: entry.row.analysisDate || null,
      ayarlananMilyem: entry.row.ayarlananMilyem,
      labMilyem: entry.row.labMilyem,
      fark: entry.row.fark,
      evalStatus: entry.row.evalStatus,
      appliedRuleSummary: entry.row.appliedRuleSummary || null,
      mailKind: entry.mailKind,
      triggerType: input.triggerType,
      recipientsTo: toStr,
      recipientsCc: ccStr,
      subject: input.subject,
      note: entry.row.note || input.introMessage || null,
      deliveryStatus: delivery.status,
      smtpMessageId: delivery.status === "SENT" ? delivery.messageId || null : null,
      errorMessage: delivery.status === "FAILED" ? delivery.errorMessage : null,
      sentBy: input.sentBy,
    });

    // Gönderim başarılıysa case bildirim tarihlerini ve hatırlatma sayacını güncelle
    if (delivery.status === "SENT" && entry.caseModel) {
      if (!entry.caseModel.firstNotifiedAt) {
        await entry.caseModel.update({
          firstNotifiedAt: now,
          lastNotifiedAt: now,
        });
      } else if (entry.mailKind === "REMINDER") {
        await entry.caseModel.update({
          lastNotifiedAt: now,
          reminderCount: entry.caseModel.reminderCount + 1,
        });
      } else {
        await entry.caseModel.update({
          lastNotifiedAt: now,
        });
      }
    }
  }

  return {
    skipped: false,
    batchId,
    deliveryStatus: delivery.status,
    errorMessage: delivery.status === "FAILED" ? delivery.errorMessage : null,
    smtpMessageId: delivery.status === "SENT" ? delivery.messageId || null : null,
    initialCount: initialRows.length,
    reminderCount: reminderRows.length,
    escalationApplied: escalationTriggered && cfg.escalationCc.length > 0,
    recipientsTo: finalTo,
    recipientsCc: finalCc,
  };
};

/**
 * Zamanlayıcı (08:00 otomatik) tarafından çağrılan ana özet gönderim turu.
 */
export const runScheduledMilyemMailDigest = async () => {
  const cfg = getMilyemMailConfig();
  if (cfg.defaultTo.length === 0) {
    console.warn(
      "[MILYEM-SCHEDULER] MILYEM_MAIL_TO tanımlı olmadığı için otomatik gönderim atlandı."
    );
    return;
  }

  const todayLabel = new Date().toLocaleDateString("tr-TR");
  const result = await executeMilyemMailSend({
    includeDueReminders: true,
    recipientsTo: cfg.defaultTo,
    recipientsCc: cfg.defaultCc,
    replyTo: cfg.replyTo,
    subject: `[FR.KL.76] Atölye Günlük Milyem Sapma Özeti — ${todayLabel}`,
    introMessage:
      "Sabah otomatik milyem kontrol özetidir. Aşağıdaki siparişler için tekrar numune veya inceleme neticesi beklenmektedir.",
    triggerType: "AUTO",
    sentBy: "Sistem (Otomatik 08:00)",
  });

  if (result.skipped) {
    console.log("[MILYEM-SCHEDULER] Gönderilecek yeni sapma veya hatırlatma yok.");
  } else {
    console.log(
      `[MILYEM-SCHEDULER] Tur tamamlandı (${result.deliveryStatus}) — Yeni: ${result.initialCount}, Hatırlatma: ${result.reminderCount}`
    );
  }
};
