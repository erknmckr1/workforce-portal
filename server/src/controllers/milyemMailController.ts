import { Request, Response } from "express";
import { MilyemDeviationCase, MilyemMailLog } from "../models";
import {
  executeMilyemMailSend,
  getMilyemMailConfig,
  previewMilyemMailDigest,
  serializeDeviationCase,
  serializeMailLog,
  type IncomingEvaluatedOrderItem,
} from "../services/milyemMailEngine";

const getActorName = (req: Request): string => {
  const user = req.user;
  if (!user) return "Sistem";
  const full = `${user.name || ""} ${user.surname || ""}`.trim();
  return full || user.id_dec || "Kullanıcı";
};

const parseEmailList = (input: unknown): string[] => {
  if (Array.isArray(input)) {
    return Array.from(
      new Set(input.map((x) => String(x || "").trim()).filter(Boolean))
    );
  }
  if (typeof input === "string") {
    return Array.from(
      new Set(
        input
          .split(/[;,]/)
          .map((x) => x.trim())
          .filter(Boolean)
      )
    );
  }
  return [];
};

// GET /api/milyem-mail/config
export const getMilyemMailConfigHandler = async (
  _req: Request,
  res: Response
) => {
  try {
    return res.status(200).json({
      success: true,
      data: getMilyemMailConfig(),
    });
  } catch (error) {
    console.error("getMilyemMailConfigHandler error:", error);
    return res.status(500).json({
      success: false,
      message: "Mail yapılandırması alınırken hata oluştu.",
    });
  }
};

// GET /api/milyem-mail/cases
export const getMilyemDeviationCases = async (req: Request, res: Response) => {
  try {
    const statusFilter = String(req.query.status || "").trim().toUpperCase();
    const where: Record<string, unknown> = {};
    if (
      statusFilter === "OPEN" ||
      statusFilter === "RESOLVED_RETEST" ||
      statusFilter === "RESOLVED_MANUAL"
    ) {
      where.status = statusFilter;
    }

    const rows = await MilyemDeviationCase.findAll({
      where,
      order: [
        ["status", "ASC"],
        ["created_at", "DESC"],
      ],
      limit: 500,
    });

    return res.status(200).json({
      success: true,
      data: rows.map(serializeDeviationCase),
    });
  } catch (error) {
    console.error("getMilyemDeviationCases error:", error);
    return res.status(500).json({
      success: false,
      message: "Sapma takip kayıtları alınırken hata oluştu.",
    });
  }
};

// GET /api/milyem-mail/logs
export const getMilyemMailLogs = async (_req: Request, res: Response) => {
  try {
    const rows = await MilyemMailLog.findAll({
      order: [["created_at", "DESC"]],
      limit: 500,
    });

    return res.status(200).json({
      success: true,
      data: rows.map(serializeMailLog),
    });
  } catch (error) {
    console.error("getMilyemMailLogs error:", error);
    return res.status(500).json({
      success: false,
      message: "Mail gönderim logları alınırken hata oluştu.",
    });
  }
};

// POST /api/milyem-mail/preview
export const previewMilyemMailHandler = async (req: Request, res: Response) => {
  try {
    const orders: IncomingEvaluatedOrderItem[] = Array.isArray(req.body?.orders)
      ? req.body.orders
      : [];
    const includeAllOpenReminders = Boolean(req.body?.includeAllOpenReminders);

    const preview = await previewMilyemMailDigest(
      orders,
      includeAllOpenReminders
    );

    return res.status(200).json({
      success: true,
      data: preview,
    });
  } catch (error) {
    console.error("previewMilyemMailHandler error:", error);
    return res.status(500).json({
      success: false,
      message: "Mail önizlemesi hesaplanırken hata oluştu.",
    });
  }
};

// POST /api/milyem-mail/send
export const sendMilyemMailHandler = async (req: Request, res: Response) => {
  try {
    const recipientsTo = parseEmailList(req.body?.recipientsTo);
    const recipientsCc = parseEmailList(req.body?.recipientsCc);
    const replyTo =
      typeof req.body?.replyTo === "string" ? req.body.replyTo.trim() : undefined;
    const subject = String(req.body?.subject || "").trim();
    const introMessage =
      typeof req.body?.introMessage === "string"
        ? req.body.introMessage.trim()
        : undefined;
    const selectedOrders: IncomingEvaluatedOrderItem[] | undefined = Array.isArray(
      req.body?.selectedOrders
    )
      ? req.body.selectedOrders
      : undefined;
    const includeReminderCaseIds: number[] = Array.isArray(
      req.body?.includeReminderCaseIds
    )
      ? req.body.includeReminderCaseIds
          .map((x: unknown) => Number(x))
          .filter((n: number) => Number.isInteger(n) && n > 0)
      : [];
    const includeDueReminders = Boolean(req.body?.includeDueReminders);

    if (recipientsTo.length === 0) {
      return res.status(400).json({
        success: false,
        message: "En az bir alıcı e-posta adresi (Kime) girilmelidir.",
      });
    }
    if (!subject) {
      return res.status(400).json({
        success: false,
        message: "Mail konusu boş olamaz.",
      });
    }

    const result = await executeMilyemMailSend({
      selectedOrders,
      includeReminderCaseIds,
      includeDueReminders,
      recipientsTo,
      recipientsCc,
      replyTo,
      subject,
      introMessage,
      triggerType: "MANUAL",
      sentBy: getActorName(req),
    });

    if (result.skipped) {
      return res.status(400).json({
        success: false,
        message: result.message,
      });
    }

    if (result.deliveryStatus === "FAILED") {
      return res.status(502).json({
        success: false,
        message: `SMTP gönderimi başarısız oldu (hata loglandı): ${result.errorMessage || "Bilinmeyen hata"}`,
        data: result,
      });
    }

    return res.status(200).json({
      success: true,
      message: `Mail gönderildi ve loglandı (${result.initialCount} yeni, ${result.reminderCount} hatırlatma).`,
      data: result,
    });
  } catch (error) {
    console.error("sendMilyemMailHandler error:", error);
    return res.status(500).json({
      success: false,
      message: "Mail gönderimi sırasında beklenmeyen bir hata oluştu.",
    });
  }
};

// POST /api/milyem-mail/cases/:id/resolve
export const resolveMilyemDeviationCase = async (
  req: Request,
  res: Response
) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Geçersiz kayıt ID.",
      });
    }

    const found = await MilyemDeviationCase.findByPk(id);
    if (!found) {
      return res.status(404).json({
        success: false,
        message: "Sapma kaydı bulunamadı.",
      });
    }

    const resolutionType = String(req.body?.resolutionType || "OTHER").trim();
    const resolutionNote = String(req.body?.resolutionNote || "").trim();

    if (!resolutionNote) {
      return res.status(400).json({
        success: false,
        message: "Netice / kapanış açıklaması zorunludur.",
      });
    }

    await found.update({
      status: "RESOLVED_MANUAL",
      resolutionType,
      resolutionNote,
      resolvedBy: getActorName(req),
      resolvedAt: new Date(),
    });

    return res.status(200).json({
      success: true,
      message: `#${found.orderNo} (${found.materialNo}) sapması sonuçlandırıldı ve hatırlatmadan çıkarıldı.`,
      data: serializeDeviationCase(found),
    });
  } catch (error) {
    console.error("resolveMilyemDeviationCase error:", error);
    return res.status(500).json({
      success: false,
      message: "Sapma kaydı kapatılırken hata oluştu.",
    });
  }
};

// POST /api/milyem-mail/cases/:id/reopen
export const reopenMilyemDeviationCase = async (
  req: Request,
  res: Response
) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Geçersiz kayıt ID.",
      });
    }

    const found = await MilyemDeviationCase.findByPk(id);
    if (!found) {
      return res.status(404).json({
        success: false,
        message: "Sapma kaydı bulunamadı.",
      });
    }

    await found.update({
      status: "OPEN",
      resolutionType: null,
      resolutionNote: null,
      resolvedBy: null,
      resolvedAt: null,
    });

    return res.status(200).json({
      success: true,
      message: `#${found.orderNo} sapması yeniden açık duruma alındı.`,
      data: serializeDeviationCase(found),
    });
  } catch (error) {
    console.error("reopenMilyemDeviationCase error:", error);
    return res.status(500).json({
      success: false,
      message: "Sapma kaydı yeniden açılırken hata oluştu.",
    });
  }
};
