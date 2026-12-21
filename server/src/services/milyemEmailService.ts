import nodemailer from "nodemailer";

export type MilyemEmailDeliveryResult =
  | { status: "SENT"; messageId?: string; accepted: string[]; rejected: string[] }
  | { status: "FAILED"; errorMessage: string };

export interface MilyemDigestRowInput {
  orderNo: string;
  materialNo: string;
  materialShortText?: string;
  readingTag?: string;
  productionDate?: string;
  analysisDate?: string;
  ayarlananMilyem: number;
  labMilyem: number;
  fark: number;
  evalStatus: "LOW" | "HIGH";
  appliedRuleSummary?: string;
  note?: string;
  /** Yalnızca Bölüm 2 (Hatırlatma) satırlarında dolu gelir */
  firstNotifiedAt?: string | null;
  reminderNumber?: number;
}

export interface SendMilyemDigestEmailParams {
  to: string[];
  cc?: string[];
  replyTo?: string;
  subject: string;
  introMessage?: string;
  initialItems: MilyemDigestRowInput[];
  reminderItems: MilyemDigestRowInput[];
  escalationApplied?: boolean;
  sentBy?: string;
}

const escapeHtml = (input: string | number | null | undefined): string => {
  return String(input ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
};

const fmtNum = (val: number, digits = 1): string => {
  return Number(val || 0).toLocaleString("tr-TR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
};

const fmtDiff = (val: number): string => {
  const num = Number(val || 0);
  const rounded = Math.round(num * 100) / 100;
  const safe = Math.abs(rounded) < 1e-9 ? 0 : rounded;
  const sign = safe > 0 ? "+" : "";
  return `${sign}${safe.toLocaleString("tr-TR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  })}`;
};

const fmtDateTr = (raw?: string | null): string => {
  if (!raw) return "—";
  const m = String(raw).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}.${m[2]}.${m[1]}`;
  const d = new Date(raw);
  if (!Number.isNaN(d.getTime())) {
    return d.toLocaleDateString("tr-TR");
  }
  return String(raw);
};

/**
 * İzin onayından bağımsız SMTP taşıyıcısı:
 * MILYEM_EMAIL_USERNAME tanımlıysa kendi hesabını kullanır,
 * değilse mevcut EMAIL_* SMTP ayarlarını yedek olarak kullanır.
 */
const createMilyemTransporter = () => {
  const useDedicated = Boolean(process.env.MILYEM_EMAIL_USERNAME);
  const host = useDedicated
    ? process.env.MILYEM_EMAIL_HOST || process.env.EMAIL_HOST || "smtp-mail.outlook.com"
    : process.env.EMAIL_HOST || "smtp-mail.outlook.com";
  const portRaw = useDedicated
    ? process.env.MILYEM_EMAIL_PORT || process.env.EMAIL_PORT
    : process.env.EMAIL_PORT;
  const port = portRaw ? parseInt(portRaw, 10) : 587;
  const user = useDedicated
    ? process.env.MILYEM_EMAIL_USERNAME
    : process.env.EMAIL_USERNAME;
  const pass = useDedicated
    ? process.env.MILYEM_EMAIL_PASSWORD
    : process.env.EMAIL_PASSWORD;

  return {
    transporter: nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
      tls: {
        ciphers: "SSLv3",
      },
    } as any),
    from:
      process.env.MILYEM_EMAIL_FROM ||
      (useDedicated ? process.env.MILYEM_EMAIL_USERNAME : undefined) ||
      process.env.EMAIL_FROM ||
      process.env.EMAIL_USERNAME ||
      "milyem-bildirim@midas.com.tr",
    usesDedicatedAccount: useDedicated,
  };
};

const renderTableRowsHtml = (
  items: MilyemDigestRowInput[],
  isReminderSection: boolean
): string => {
  return items
    .map((item) => {
      const isLow = item.evalStatus === "LOW";
      const rowBg = isLow ? "#fef2f2" : "#eff6ff";
      const badgeBg = isLow ? "#dc2626" : "#2563eb";
      const badgeText = isLow ? "STANDART ALTI" : "STANDART ÜSTÜ";
      const diffColor = isLow ? "#b91c1c" : "#1d4ed8";

      const reminderInfo = isReminderSection
        ? `<div style="font-size:11px;color:#92400e;margin-top:2px;font-weight:600;">${
            item.reminderNumber ? `${item.reminderNumber}. Hatırlatma` : "Hatırlatma"
          }${item.firstNotifiedAt ? ` · İlk: ${fmtDateTr(item.firstNotifiedAt)}` : ""}</div>`
        : "";

      return `
      <tr style="background-color:${rowBg};border-bottom:1px solid #e2e8f0;">
        <td style="padding:10px 10px;font-family:Consolas,monospace;font-weight:700;color:#0f172a;white-space:nowrap;">
          #${escapeHtml(item.orderNo)}
          ${item.readingTag ? `<span style="display:inline-block;margin-left:4px;padding:1px 5px;border-radius:4px;background:#fef3c7;color:#92400e;font-size:10px;">${escapeHtml(item.readingTag)}</span>` : ""}
          ${reminderInfo}
        </td>
        <td style="padding:10px 10px;font-family:Consolas,monospace;font-weight:700;color:#1e293b;white-space:nowrap;">
          ${escapeHtml(item.materialNo)}
          ${item.materialShortText ? `<div style="font-family:'Segoe UI',sans-serif;font-weight:400;font-size:11px;color:#64748b;max-width:210px;">${escapeHtml(item.materialShortText)}</div>` : ""}
        </td>
        <td style="padding:10px 8px;text-align:right;font-family:Consolas,monospace;color:#334155;">${fmtNum(item.ayarlananMilyem, 1)}</td>
        <td style="padding:10px 8px;text-align:right;font-family:Consolas,monospace;font-weight:700;color:#0f172a;">${fmtNum(item.labMilyem, 1)}</td>
        <td style="padding:10px 8px;text-align:right;font-family:Consolas,monospace;font-weight:700;color:${diffColor};">${fmtDiff(item.fark)}</td>
        <td style="padding:10px 8px;text-align:center;">
          <span style="display:inline-block;padding:3px 8px;border-radius:999px;background:${badgeBg};color:#ffffff;font-size:10px;font-weight:700;white-space:nowrap;">${badgeText}</span>
        </td>
        <td style="padding:10px 8px;font-size:11px;color:#475569;">${escapeHtml(item.appliedRuleSummary || "Standart (-0,3 / +2,0)")}</td>
        <td style="padding:10px 8px;font-size:11px;color:#334155;">${escapeHtml(item.note || "—")}</td>
      </tr>`;
    })
    .join("");
};

const renderSectionHtml = (
  title: string,
  subtitle: string,
  accentColor: string,
  items: MilyemDigestRowInput[],
  isReminderSection: boolean
): string => {
  if (items.length === 0) return "";
  return `
  <div style="margin-top:24px;">
    <div style="border-left:4px solid ${accentColor};padding-left:12px;margin-bottom:10px;">
      <div style="font-size:15px;font-weight:800;color:#0f172a;">${escapeHtml(title)} (${items.length})</div>
      <div style="font-size:12px;color:#64748b;margin-top:2px;">${escapeHtml(subtitle)}</div>
    </div>
    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid #cbd5e1;border-radius:8px;overflow:hidden;font-size:12px;">
      <thead>
        <tr style="background:#f1f5f9;color:#475569;text-transform:uppercase;font-size:10px;letter-spacing:0.4px;">
          <th style="padding:9px 10px;text-align:left;border-bottom:1px solid #cbd5e1;">Sipariş</th>
          <th style="padding:9px 10px;text-align:left;border-bottom:1px solid #cbd5e1;">Malzeme</th>
          <th style="padding:9px 8px;text-align:right;border-bottom:1px solid #cbd5e1;">Ayarlanan</th>
          <th style="padding:9px 8px;text-align:right;border-bottom:1px solid #cbd5e1;">Lab</th>
          <th style="padding:9px 8px;text-align:right;border-bottom:1px solid #cbd5e1;">Fark</th>
          <th style="padding:9px 8px;text-align:center;border-bottom:1px solid #cbd5e1;">Durum</th>
          <th style="padding:9px 8px;text-align:left;border-bottom:1px solid #cbd5e1;">Kural</th>
          <th style="padding:9px 8px;text-align:left;border-bottom:1px solid #cbd5e1;">Açıklama</th>
        </tr>
      </thead>
      <tbody>
        ${renderTableRowsHtml(items, isReminderSection)}
      </tbody>
    </table>
  </div>`;
};

export const buildMilyemDigestHtml = (params: SendMilyemDigestEmailParams): string => {
  const totalCount = params.initialItems.length + params.reminderItems.length;
  const lowCount = [...params.initialItems, ...params.reminderItems].filter(
    (x) => x.evalStatus === "LOW"
  ).length;
  const highCount = totalCount - lowCount;

  const introHtml = params.introMessage
    ? `<div style="margin-top:14px;padding:12px 14px;border-radius:10px;background:#f8fafc;border:1px solid #e2e8f0;font-size:13px;color:#334155;white-space:pre-line;">${escapeHtml(params.introMessage)}</div>`
    : "";

  const escalationBanner = params.escalationApplied
    ? `<div style="margin-top:14px;padding:10px 14px;border-radius:10px;background:#fffbeb;border:1px solid #f59e0b;font-size:12px;color:#92400e;font-weight:600;">Yönetici Eskalasyonu: Uzun süredir sonuçlandırılmamış açık sapma bulunduğu için üst yönetim CC'ye eklenmiştir.</div>`
    : "";

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
</head>
<body style="margin:0;padding:24px 12px;background:#f1f5f9;font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;color:#0f172a;">
  <div style="max-width:920px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 8px 24px rgba(15,23,42,0.06);">
    <div style="background:linear-gradient(135deg,#0f172a 0%,#1e3a8a 100%);padding:22px 28px;color:#ffffff;">
      <div style="font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#fbbf24;">FR.KL.76 · ATÖLYE GÜNLÜK MİLYEM KONTROLÜ</div>
      <div style="font-size:20px;font-weight:800;margin-top:4px;">Tolerans Dışı Milyem Bildirimi</div>
      <div style="font-size:12px;color:#cbd5e1;margin-top:6px;">
        Toplam <strong>${totalCount}</strong> sapmalı sipariş ·
        <span style="color:#fca5a5;">${lowCount} Standart Altı</span> ·
        <span style="color:#93c5fd;">${highCount} Standart Üstü</span>
      </div>
    </div>

    <div style="padding:22px 28px;">
      ${introHtml}
      ${escalationBanner}
      ${renderSectionHtml(
        "Bölüm 1 — Yeni Tespit Edilen Sapmalar",
        "İlk kez tolerans dışı olarak tespit edilen ve tekrar numune / değerlendirme gerektiren siparişler.",
        "#dc2626",
        params.initialItems,
        false
      )}
      ${renderSectionHtml(
        "Bölüm 2 — Önceki Günlerden Açık Kalanlar (Hatırlatma)",
        "Önceki günlerde bildirilmiş olup henüz Normal ZLABR ölçümü gelmemiş veya portalda sonuçlandırılmamış siparişler.",
        "#d97706",
        params.reminderItems,
        true
      )}

      <div style="margin-top:26px;padding-top:16px;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;line-height:1.6;">
        Bu bildirim <strong>Midas Portal — Atölye Günlük Milyem Kontrol Modülü</strong> tarafından oluşturulmuştur.<br/>
        Gönderen: <strong>${escapeHtml(params.sentBy || "Sistem")}</strong> · Tarih: <strong>${new Date().toLocaleString("tr-TR")}</strong>
      </div>
    </div>
  </div>
</body>
</html>`;
};

export const sendMilyemDigestEmail = async (
  params: SendMilyemDigestEmailParams
): Promise<MilyemEmailDeliveryResult> => {
  const cleanTo = params.to.map((e) => e.trim()).filter(Boolean);
  const cleanCc = (params.cc || []).map((e) => e.trim()).filter(Boolean);

  if (cleanTo.length === 0) {
    return {
      status: "FAILED",
      errorMessage: "En az bir alıcı e-posta adresi (TO) belirtilmelidir.",
    };
  }

  const { transporter, from } = createMilyemTransporter();
  const html = buildMilyemDigestHtml(params);

  try {
    const info = await transporter.sendMail({
      from,
      to: cleanTo.join(", "),
      cc: cleanCc.length > 0 ? cleanCc.join(", ") : undefined,
      replyTo: params.replyTo?.trim() || undefined,
      subject: params.subject,
      html,
    });

    const accepted = (info.accepted || []).map(String);
    const rejected = (info.rejected || []).map(String);

    if (accepted.length === 0) {
      return {
        status: "FAILED",
        errorMessage:
          rejected.length > 0
            ? `SMTP alıcıları reddetti: ${rejected.join(", ")}`
            : "SMTP gönderimi kabul etmedi.",
      };
    }

    console.log(
      `[MILYEM-MAIL] Özet mail gönderildi -> TO: ${cleanTo.join(", ")}${
        cleanCc.length > 0 ? ` | CC: ${cleanCc.join(", ")}` : ""
      }`
    );

    return {
      status: "SENT",
      messageId: info.messageId,
      accepted,
      rejected,
    };
  } catch (error) {
    console.error("[MILYEM-MAIL] Gönderim hatası:", error);
    return {
      status: "FAILED",
      errorMessage: error instanceof Error ? error.message : String(error),
    };
  }
};
