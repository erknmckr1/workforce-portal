import { Request, Response } from "express";
import {
  SapOrder,
  MesProcess,
  MesRepairReason,
  MesStopReason,
  Status,
  Operator,
  Department,
  SectionParticipationLog,
  MesLabelPrintLog
} from "../models";
import { WorkLog } from "../models/WorkLog";
import { WorkLogPause } from "../models/WorkLogPause";
import { WorkLogRepair } from "../models/WorkLogRepair";
import { OperatorBreak } from "../models/OperatorBreak";
import ScrapMeasurement from "../models/ScrapMeasurement";
import { MesMachine } from "../models/MesMachine";
import { Measurement } from "../models/Measurement";
import { Op, QueryTypes } from "sequelize";
import sequelize from "../config/database";
import timecureSequelize from "../config/timecureDatabase";
import sapSequelize from "../config/mesDatabase";
import ExternalMovement from "../models/ExternalMovement";
import { sendScrapWeightWarningEmail } from "../services/emailService";
import fs from "fs";
import path from "path";
import os from "os";
import { execFile } from "child_process";

// Dosya listesi için basit bir cache yapısı
let fileCache: { files: string[]; lastUpdate: number } = {
  files: [],
  lastUpdate: 0,
};
const CACHE_DURATION = 5 * 60 * 1000; // 5 dakika

export const isOperatorOnBreak = async (operator_id: string) => {
  const activeBreak = await OperatorBreak.findOne({
    where: {
      operator_id: operator_id,
      status: 1, // Aktif mola
      end_date: { [Op.is]: null },
    },
  });
  return !!activeBreak;
};

export const getSapOrder = async (req: Request, res: Response) => {
  const { orderId } = req.params;

  try {
    const order = await SapOrder.findOne({
      where: {
        ORDER_ID: orderId,
      },
    });

    if (!order) {
      return res.status(404).json({ message: "Sipariş bulunamadı." });
    }

    return res.status(200).json(order);
  } catch (error: any) {
    console.error("SAP Sipariş sorgulama hatası:", error);
    return res
      .status(500)
      .json({ message: "Sipariş bilgileri çekilirken bir hata oluştu." });
  }
};

// Bölüme (area_name) göre proses listesini getir
export const getProcessesByArea = async (
  req: Request,
  res: Response,
): Promise<Response> => {
  const { areaName } = req.query;

  try {
    if (!areaName) {
      return res.status(400).json({ message: "Bölüm adı (areaName) gerekli." });
    }

    const processes = await MesProcess.findAll({
      where: {
        area_name: areaName as string,
      },
      order: [["process_name", "ASC"]],
    });

    return res.status(200).json(processes);
  } catch (error) {
    console.error("getProcessesByArea Error:", error);
    return res
      .status(500)
      .json({ message: "Prosesler getirilirken bir hata oluştu." });
  }
};

// Bölüme (area_name) göre tamir nedenlerini getir
export const getRepairReasonsByArea = async (
  req: Request,
  res: Response,
): Promise<Response | void> => {
  const { areaName, section } = req.query;

  try {
    if (!areaName || !section) {
      return res
        .status(400)
        .json({ message: "Bölüm (areaName) ve alt bölüm (section) gerekli." });
    }

    const reasons = await MesRepairReason.findAll({
      where: {
        area_name: areaName as string,
        section: section as string,
      },
    });

    return res.status(200).json(reasons);
  } catch (error) {
    console.error("Tamir nedenleri çekilirken hata:", error);
    return res
      .status(500)
      .json({ message: "Tamir nedenleri getirilirken bir hata oluştu." });
  }
};

// Bölüme (area_name) göre duruş (stop) nedenlerini getir
export const getStopReasonsByArea = async (req: Request, res: Response) => {
  const { areaName, section } = req.query;

  try {
    if (!areaName || !section) {
      return res
        .status(400)
        .json({ message: "Bölüm (areaName) ve alt bölüm (section) gerekli." });
    }

    const reasons = await MesStopReason.findAll({
      where: {
        area_name: areaName as string,
        section: section as string,
      },
    });

    return res.status(200).json(reasons);
  } catch (error) {
    console.error("Duruş nedenleri çekilirken hata:", error);
    return res
      .status(500)
      .json({ message: "Duruş nedenleri getirilirken bir hata oluştu." });
  }
};

export const startWork = async (req: Request, res: Response) => {
  try {
    const {
      operator_id,
      order_no,
      section_id,
      area_name,
      field,
      process_id,
      process_name,
      machine_name,
      material_no,
    } = req.body;

    // 1. Gerekli Alanların Kontrolü
    if (!operator_id || !order_no || !area_name || !process_id) {
      return res.status(400).json({
        message:
          "Eksik bilgi gönderildi (operator_id, order_no, area_name, process_id zorunludur).",
      });
    }

    // Operatör Geçerlilik Kontrolü
    const operator = await Operator.findOne({ where: { id_dec: operator_id } });
    if (!operator) {
      return res.status(404).json({
        message: `Geçersiz Operatör ID (${operator_id})! Lütfen sistemde kayıtlı bir ID giriniz.`,
      });
    }

    // 2. Mola Kontrolü
    const onBreak = await isOperatorOnBreak(operator_id);
    if (onBreak) {
      return res.status(403).json({
        message: "Moladayken iş başlatamazsınız. Lütfen önce molanızı bitirin.",
      });
    }

    // 3. İş Kuralları (Business Rules)

    // Kural A: Cila bölümünde aynı proseste zaten aktif bir iş var mı?
    if (area_name === "cila") {
      const activeCilaJob = await WorkLog.findOne({
        where: {
          area_name: "cila",
          process_id,
          operator_id,
          status: 1, // Sadece aktif olanları kontrol et
        },
      });
      if (activeCilaJob) {
        return res.status(400).json({
          message: "Cila bölümünde bu proseste zaten aktif bir işiniz var.",
        });
      }
    }

    // Kural B: Buzlama bölümü makine seçimi zorunludur ve aynı makinede aynı sipariş aktif olamaz
    if (area_name === "buzlama") {
      if (!machine_name) {
        return res
          .status(400)
          .json({ message: "Buzlama bölümünde makine seçimi zorunludur." });
      }
      const activeBuzlamaJob = await WorkLog.findOne({
        where: {
          area_name: "buzlama",
          machine_name,
          order_no,
          status: { [Op.in]: [1, 2] }, // Aktif veya Duraklatılmış
        },
      });
      if (activeBuzlamaJob) {
        return res.status(400).json({
          message: `${machine_name} makinesinde ${order_no} numaralı sipariş zaten başlatılmış.`,
        });
      }
    }

    // Kural C: Çekiç bölümünde makine alanındaysak katılım şartı aranmaz, diğerlerinde aranır
    if (area_name === "cekic") {
      if (!field) {
        return res.status(400).json({ message: "Çekiç bölümünde alt alan seçimi (Tezgah, Makine vb.) zorunludur." });
      }

      if (field !== "makine") {
        const activeLogs = await SectionParticipationLog.findAll({
          where: {
            operator_id,
            area_name: "cekic",
            field: field,
            exit_time: { [Op.is]: null }
          }
        });

        if (activeLogs.length === 0) {
          return res.status(400).json({ message: `"${field}" alt alanına katılım sağlamadan iş başlatamazsınız.` });
        }
      } else {
        // Makine alanındaysa ve makine seçilmişse
        if (machine_name) {
          const activeMachineJob = await WorkLog.findOne({
            where: {
              area_name: "cekic",
              machine_name,
              status: { [Op.in]: [1, 2, 5, 6] }, // Aktif, duraklatılmış, setup'ta veya setup'ı bitmiş işler
            },
          });
          if (activeMachineJob) {
            return res.status(400).json({
              message: `${machine_name} makinesinde zaten başka bir aktif iş veya setup var.`,
            });
          }
        }
      }
    }
    //       order_no,
    //       status: { [Op.in]: [1, 2] },
    //     },
    //   });
    //   if (activeKaliteJob) {
    //     return res.status(400).json({
    //       message: `Bu siparişin(${order_no})  kontrolü zaten başlatılmış.`,
    //     });
    //   }
    // }

    // 3. Yeni İşi Oluştur (work_logs tablosuna kayıt at)
    const isCekicMakine = area_name === "cekic" && field === "makine";
    const initialStatus = isCekicMakine ? 0 : 1; // Çekiç Makine alanında iş statü 0 (Beklemede) başlar

    const newWork = await WorkLog.create({
      operator_id,
      order_no,
      section_id: section_id || null,
      area_name,
      field: field || null,
      process_id,
      process_name,
      machine_name: machine_name || null,
      material_no: material_no || null,
      status: initialStatus,
      start_date: new Date(),
    });

    return res.status(201).json({
      message: "İş başarıyla başlatıldı.",
      data: newWork,
    });
  } catch (error) {
    console.error("startWork Error:", error);
    return res
      .status(500)
      .json({ message: "İş başlatılırken sunucu tarafında bir hata oluştu." });
  }
};

export const cancelWork = async (req: Request, res: Response) => {
  try {
    const { workLogId, operatorId, cancelReasonId } = req.body;
    if (!workLogId || !operatorId) {
      return res
        .status(400)
        .json({ message: "Sipariş ID'si ve Operatör ID'si gerekli." });
    }

    // Operatör Geçerlilik Kontrolü
    const operator = await Operator.findOne({ where: { id_dec: operatorId } });
    if (!operator) {
      return res.status(404).json({
        message: `Geçersiz Operatör ID (${operatorId})! Lütfen sistemde kayıtlı bir ID giriniz.`,
      });
    }

    // Mola Kontrolü
    if (await isOperatorOnBreak(operatorId)) {
      return res.status(403).json({
        message: "Moladayken işlem yapamazsınız. Lütfen önce molanızı bitirin.",
      });
    }
    const workLog = await WorkLog.findOne({
      where: {
        id: workLogId,
      },
    });
    if (!workLog) {
      return res.status(404).json({ message: "İş günlüğü bulunamadı." });
    }
    await workLog.update({
      status: 3, // 3: İptal edildi (CANCELLED)
      cancelled_by: operatorId,
      cancelled_at: new Date(),
      cancel_reason_id: cancelReasonId || null,
      end_date: new Date(), // İşi sonlandırdığı için end_date'i de atıyoruz
    });
    return res.status(200).json({ message: "İş başarıyla iptal edildi." });
  } catch (error) {
    console.error("cancelWork Error:", error);
    return res.status(500).json({
      message: "İş iptal edilirken sunucu tarafında bir hata oluştu.",
    });
  }
};

export const stopWork = async (req: Request, res: Response) => {
  try {
    const { workLogId, operatorId, stopReasonId } = req.body;

    if (!workLogId || !operatorId || !stopReasonId) {
      return res
        .status(400)
        .json({ message: "Sipariş ID, Operatör ID ve Duruş Nedeni gerekli." });
    }

    // Operatör Geçerlilik Kontrolü
    const operator = await Operator.findOne({ where: { id_dec: operatorId } });
    if (!operator) {
      return res.status(404).json({
        message: `Geçersiz Operatör ID (${operatorId})! Lütfen sistemde kayıtlı bir ID giriniz.`,
      });
    }

    // Mola Kontrolü
    if (await isOperatorOnBreak(operatorId)) {
      return res.status(403).json({
        message: "Moladayken işlem yapamazsınız. Lütfen önce molanızı bitirin.",
      });
    }

    const workLog = await WorkLog.findOne({
      where: {
        id: workLogId,
        status: 1, // Sadece aktif olan iş durdurulabilir
      },
    });

    if (!workLog) {
      return res.status(404).json({
        message:
          "Durdurulacak aktif iş bulunamadı. (Sadece statüsü 'Başladı' olan işler durdurulabilir)",
      });
    }

    // Duruş kaydını logluyoruz
    await WorkLogPause.create({
      work_log_id: workLog.id,
      stop_reason_id: stopReasonId,
      operator_id: operatorId,
      pause_start: new Date(),
    });

    await workLog.update({
      status: 2, // 2: Durdurulan (Mola/Arıza vs)
    });

    return res.status(200).json({ message: "İş başarıyla durduruldu." });
  } catch (error) {
    console.error("stopWork Error:", error);
    return res
      .status(500)
      .json({ message: "İş durdurulurken sunucu tarafında bir hata oluştu." });
  }
};

export const getWorkLogs = async (req: Request, res: Response) => {
  try {
    const { areaName, operatorId } = req.query;

    if (!areaName) {
      return res.status(400).json({ message: "Bölüm adı (areaName) gerekli." });
    }

    let whereCondition: any = {
      area_name: areaName as string,
    };

    if (areaName === "buzlama" || areaName === "kurutiras") {
      // Buzlama ve Kurutiras alanları ortak bir havuzdur, tüm aktif/durdurulmuş işleri gösterir
      whereCondition.status = { [Op.in]: [1, 2, 9] };
    } else if (areaName === "cekic") {
      // Çekiç alanında 0, 5 ve 6 statüleri (Makine Setup iş akışı için) dahil edilir
      const orConditions: any[] = [{ status: { [Op.in]: [0, 2, 5, 6, 9] } }];

      if (operatorId && operatorId !== "undefined") {
        orConditions.push({ status: 1, operator_id: operatorId as string });
      }

      whereCondition[Op.or] = orConditions;
    } else {
      // Diğer alanlarda:
      // 1. Durdurulmuş (2) veya mola nedeniyle bekleyen (9) TÜM işler
      // 2. Sadece aktif kullanıcının (operatorId) devam eden (1) işleri
      const orConditions: any[] = [{ status: { [Op.in]: [2, 9] } }];

      if (operatorId && operatorId !== "undefined") {
        orConditions.push({ status: 1, operator_id: operatorId as string });
      }

      whereCondition[Op.or] = orConditions;
    }

    const workLogs = await WorkLog.findAll({
      where: whereCondition,
      include: [
        { model: Status, as: "StatusDetail" },
        { model: Operator, as: "Operator", attributes: ["name", "surname"] },
      ],
      order: [["start_date", "DESC"]],
    });

    return res.status(200).json(workLogs);
  } catch (error) {
    console.error("getWorkLogs Error:", error);
    return res
      .status(500)
      .json({ message: "İş günlükleri getirilirken bir hata oluştu." });
  }
};

export const restartWork = async (req: Request, res: Response) => {
  try {
    const { workLogId, operatorId } = req.body;
    if (!workLogId || !operatorId) {
      return res
        .status(400)
        .json({ message: "Sipariş ID'si ve Operatör ID'si gerekli." });
    }

    // Operatör Geçerlilik Kontrolü
    const operator = await Operator.findOne({ where: { id_dec: operatorId } });
    if (!operator) {
      return res.status(404).json({
        message: `Geçersiz Operatör ID (${operatorId})! Lütfen sistemde kayıtlı bir ID giriniz.`,
      });
    }

    // Mola Kontrolü
    if (await isOperatorOnBreak(operatorId)) {
      return res.status(403).json({
        message: "Moladayken iş başlatamazsınız. Lütfen önce molanızı bitirin.",
      });
    }

    const workLog = await WorkLog.findOne({
      where: {
        id: workLogId,
        status: { [Op.in]: [2, 9] }, // Hem durdurulmuş (2) hem de mola nedeniyle bekleyen (9) işler başlatılabilir
      },
    });

    if (!workLog) {
      return res
        .status(404)
        .json({ message: "Yeniden başlatılacak durdurulmuş iş bulunamadı." });
    }

    // --- DURUŞ KAYDINI KAPATMA (Ortak İşlem) ---
    const openPause = await WorkLogPause.findOne({
      where: {
        work_log_id: workLog.id,
        pause_end: null,
      },
      order: [["pause_start", "DESC"]],
    });

    if (openPause) {
      await openPause.update({ pause_end: new Date() });
    }

    // --- DEVİR KONTROLÜ VE İŞLEME ---
    if (String(workLog.operator_id) !== String(operatorId)) {
      // 1. Mevcut kaydı "Devredildi" (5) olarak kapat
      await workLog.update({
        status: 5, // 5: Devredildi (Handover)
        end_date: new Date(),
        finish_description: `${operatorId} kodlu operatöre devredildi.`,
      });

      // 2. Yeni Operatör için YENİ bir kayıt oluştur
      const newWork = await WorkLog.create({
        operator_id: operatorId,
        order_no: workLog.order_no,
        section_id: workLog.section_id,
        area_name: workLog.area_name,
        field: workLog.field,
        process_id: workLog.process_id,
        process_name: workLog.process_name,
        machine_name: workLog.machine_name,
        material_no: workLog.material_no,
        status: 1, // 1: Başladı
        start_date: new Date(),
      });

      return res.status(201).json({
        message: "İş devralındı ve yeni kayıt oluşturuldu.",
        data: newWork,
      });
    } else {
      // AYNI OPERATÖR DEVAM EDİYOR
      await workLog.update({
        status: 1, // 1: Başladı (STARTED)
      });

      return res
        .status(200)
        .json({ message: "İş başarıyla yeniden başlatıldı." });
    }
  } catch (error) {
    console.error("restartWork Error:", error);
    return res
      .status(500)
      .json({ message: "İş başlatılırken sunucu tarafında bir hata oluştu." });
  }
};

export const finishWork = async (req: Request, res: Response) => {
  const {
    operator_id,
    work_log_id,
    produced_qty_gr,
    finish_description,
    additional_data,
  } = req.body;

  if (!operator_id || !work_log_id) {
    return res.status(400).json({ message: "Operatör ve iş kaydı gerekli." });
  }

  // Operatör Geçerlilik Kontrolü
  const operator = await Operator.findOne({ where: { id_dec: operator_id } });
  if (!operator) {
    return res.status(404).json({
      message: `Geçersiz Operatör ID (${operator_id})! Lütfen sistemde kayıtlı bir ID giriniz.`,
    });
  }

  // Mola Kontrolü
  if (await isOperatorOnBreak(operator_id)) {
    return res.status(403).json({
      message: "Moladayken iş bitiremezsiniz. Lütfen önce molanızı bitirin.",
    });
  }

  try {
    const workLog = await WorkLog.findOne({
      where: {
        id: work_log_id,
        status: [1, 2], // Hem aktif hem de duraklatılmış işler bitirilebilmeli
      },
    });

    if (!workLog) {
      return res.status(404).json({
        message: "Bitirilecek aktif veya duraklatılmış iş kaydı bulunamadı.",
      });
    }

    await workLog.update({
      status: 4, // 4: Tamamlandı
      end_date: new Date(),
      produced_qty_gr,
      finish_description,
      additional_data,
    });

    // --- YENİ: Tamir Detaylarını Ayrı Tabloya Kaydet ---
    if (
      additional_data?.repair_details &&
      Array.isArray(additional_data.repair_details)
    ) {
      const repairRows = additional_data.repair_details.map((repair: any) => ({
        work_log_id: workLog.id,
        repair_reason_id: repair.reasonId,
        repair_reason_name: repair.reasonName,
        qty: repair.qty,
        target_department: additional_data.target_department || null,
      }));

      if (repairRows.length > 0) {
        await WorkLogRepair.bulkCreate(repairRows);
      }
    }
    // --------------------------------------------------

    return res.status(200).json({ message: "İş başarıyla tamamlandı." });
  } catch (error) {
    console.error("finishWork Error:", error);
    return res.status(500).json({
      message: "İş sonlandırılırken sunucu tarafında bir hata oluştu.",
    });
  }
};

export const startBreak = async (req: Request, res: Response) => {
  try {
    const { operator_id, break_reason, area_name } = req.body;

    if (!operator_id || !break_reason) {
      return res
        .status(400)
        .json({ message: "Operatör ve mola nedeni gerekli." });
    }

    // Operatör Geçerlilik Kontrolü
    const operator = await Operator.findOne({ where: { id_dec: operator_id } });
    if (!operator) {
      return res.status(404).json({
        message: `Geçersiz Operatör ID (${operator_id})! Lütfen sistemde kayıtlı bir ID giriniz.`,
      });
    }

    // 1. Aktif bir mola var mı kontrol et
    const activeBreak = await OperatorBreak.findOne({
      where: { operator_id, status: 1 },
    });

    if (activeBreak) {
      return res
        .status(400)
        .json({ message: "Zaten aktif bir molanız bulunuyor." });
    }

    // 2. Molayı başlat
    const newBreak = await OperatorBreak.create({
      operator_id,
      break_reason,
      area_name, // Terminal bilgisi eklendi
      start_date: new Date(),
      status: 1,
    });

    // 3. Operatörün aktif (status=1) işlerini bul ve durumunu 9 (Mola) yap
    const activeWorkLogs = await WorkLog.findAll({
      where: {
        operator_id,
        status: 1,
      },
    });

    for (const log of activeWorkLogs) {
      // Her bir iş için otomatik duruş kaydı oluştur
      await WorkLogPause.create({
        work_log_id: log.id,
        stop_reason_id: "MOLA",
        operator_id,
        pause_start: new Date(),
      });

      await log.update({ status: 9 });
    }

    return res.status(200).json({
      message: "Mola başlatıldı ve aktif işleriniz duraklatıldı.",
      data: newBreak,
    });
  } catch (error) {
    console.error("startBreak Error:", error);
    return res.status(500).json({ message: "Mola başlatılırken hata oluştu." });
  }
};

export const endBreak = async (req: Request, res: Response) => {
  try {
    const { operator_id } = req.body;

    if (!operator_id) {
      return res.status(400).json({ message: "Operatör ID gerekli." });
    }

    const activeBreak = await OperatorBreak.findOne({
      where: { operator_id, status: 1 },
    });

    if (!activeBreak) {
      return res.status(400).json({ message: "Aktif mola kaydı bulunamadı." });
    }

    // 1. Molayı bitir
    await activeBreak.update({
      end_date: new Date(),
      status: 2, // Tamamlandı
    });

    // 2. Mola nedeniyle duran (status=9) işleri bul ve geri başlat
    const pausedWorkLogs = await WorkLog.findAll({
      where: {
        operator_id,
        status: 9,
      },
    });

    for (const log of pausedWorkLogs) {
      // Açık mola duruş kaydını kapat
      const openPause = await WorkLogPause.findOne({
        where: { work_log_id: log.id, pause_end: null },
        order: [["pause_start", "DESC"]],
      });

      if (openPause) {
        await openPause.update({ pause_end: new Date() });
      }

      await log.update({ status: 1 });
    }

    return res.status(200).json({
      message: "Mola bitti ve işleriniz kaldığı yerden devam ediyor.",
    });
  } catch (error) {
    console.error("endBreak Error:", error);
    return res.status(500).json({ message: "Moladan dönerken hata oluştu." });
  }
};

export const getActiveBreaks = async (req: Request, res: Response) => {
  try {
    const { areaName, operatorId } = req.query;

    const whereCondition: any = {
      status: 1,
    };

    const orConditions: any[] = [];
    if (areaName && areaName !== "undefined" && areaName !== "null") {
      orConditions.push({ area_name: String(areaName) });
    }
    if (operatorId && operatorId !== "undefined" && operatorId !== "null") {
      orConditions.push({ operator_id: String(operatorId) });
    }

    if (orConditions.length > 0) {
      whereCondition[Op.or] = orConditions;
    }

    const activeBreaks = await OperatorBreak.findAll({
      where: whereCondition,
      include: [
        {
          model: Operator,
          as: "Operator",
          attributes: ["name", "surname", "id_dec"],
        },
      ],
      order: [["start_date", "DESC"]],
    });

    return res.status(200).json(activeBreaks);
  } catch (error) {
    console.error("getActiveBreaks Error:", error);
    return res
      .status(500)
      .json({ message: "Mola verileri çekilirken hata oluştu." });
  }
};

export const getFactoryEntryTime = async (req: Request, res: Response) => {
  try {
    const { externalId } = req.query;

    if (!externalId) {
      return res.status(200).json({ entryTime: null });
    }

    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);

    // 1. Bugünkü en son giriş
    const lastEntry = await ExternalMovement.findOne({
      where: {
        KisiId: externalId,
        KabulGirisCikis: 1,
        Zaman: { [Op.gte]: todayStart },
      },
      order: [["Zaman", "DESC"]],
      attributes: ["Zaman"],
    });

    // 2. Bir önceki günün en son çıkışı (Bugünden küçük olan en son çıkış)
    const lastExit = await ExternalMovement.findOne({
      where: {
        KisiId: externalId,
        KabulGirisCikis: 2,
        Zaman: { [Op.lt]: todayStart },
      },
      order: [["Zaman", "DESC"]],
      attributes: ["Zaman"],
    });

    return res.status(200).json({
      entryTime: lastEntry ? lastEntry.Zaman : null,
      exitTime: lastExit ? lastExit.Zaman : null,
    });
  } catch (error) {
    console.error("getFactoryEntryTime Error:", error);
    return res
      .status(500)
      .json({ message: "Giriş saati alınırken hata oluştu." });
  }
};

export const getProductFile = async (req: Request, res: Response) => {
  const { materialNo } = req.params;
  const BASE_PATH =
    process.env.PRODUCT_IMAGES_PATH ||
    "\\\\192.168.1.40\\montaj resimler\\Fason Resimleri";

  if (!materialNo) {
    return res.status(400).json({ message: "Malzeme numarası gerekli." });
  }

  try {
    const now = Date.now();
    let files = fileCache.files;

    // Cache kontrolü veya yenileme
    if (now - fileCache.lastUpdate > CACHE_DURATION) {
      if (fs.existsSync(BASE_PATH)) {
        files = fs.readdirSync(BASE_PATH);
        fileCache = { files, lastUpdate: now };
      } else {
        console.warn("Resim klasörüne erişilemiyor:", BASE_PATH);
        // Eğer klasöre erişilemiyorsa ama cache varsa eskiyi kullan, yoksa hata ver
        if (files.length === 0) {
          return res
            .status(500)
            .json({ message: "Resim sunucusuna erişilemedi." });
        }
      }
    }

    const searchKey = String(materialNo).trim().toLowerCase();

    // Dosya listesi içinde ara
    const foundFileName = files.find((file) => {
      const fileNameLower = file.toLowerCase();
      const hasExtension = [".jpg", ".jpeg", ".png", ".pdf"].some((ext) =>
        fileNameLower.endsWith(ext),
      );
      // Tam eşleşme veya malzeme numarasını içeren ilk dosyayı bul
      return fileNameLower.includes(searchKey) && hasExtension;
    });

    if (!foundFileName) {
      return res.status(404).json({ message: "Görsel bulunamadı." });
    }

    const fullPath = path.join(BASE_PATH, foundFileName);
    return res.sendFile(fullPath);
  } catch (error) {
    console.error("getProductFile Error:", error);
    return res
      .status(500)
      .json({ message: "Dosya sunucusunda bir hata oluştu." });
  }
};

// Personel Giriş-Çıkış Analiz Raporu
export const getPersonnelMovementReport = async (
  req: Request,
  res: Response,
) => {
  const { operatorId, startDate, endDate } = req.query;

  try {
    if (!operatorId || !startDate || !endDate) {
      return res.status(400).json({
        message: "Operator ID, başlangıç ve bitiş tarihleri gereklidir.",
      });
    }

    const start = new Date(startDate as string);
    start.setHours(0, 0, 0, 0);

    const end = new Date(endDate as string);
    end.setHours(23, 59, 59, 999);

    // 1. Önce operatörü bulup external_id'sini (Timecure ID) alalım
    const operator = await Operator.findOne({
      where: { id_dec: operatorId as string },
      attributes: ["external_id"],
    });

    if (!operator || !operator.external_id) {
      return res
        .status(404)
        .json({ message: "Operatörün Timecure ID'si bulunamadı." });
    }

    // 2. Ham verileri çek (Timecure ID ile)
    const movements = await ExternalMovement.findAll({
      where: {
        KisiId: operator.external_id,
        Zaman: {
          [Op.between]: [start, end],
        },
      },
      order: [["Zaman", "ASC"]],
    });

    // Gün bazlı gruplandırma
    const reportData: { [key: string]: any } = {};

    movements.forEach((mov: any) => {
      const dateKey = mov.Zaman.toISOString().split("T")[0]; // YYYY-MM-DD

      if (!reportData[dateKey]) {
        reportData[dateKey] = {
          date: dateKey,
          firstEntry: null,
          lastExit: null,
          totalHours: 0,
          movements: [],
        };
      }

      // KabulGirisCikis 1: Giriş, 2: Çıkış
      if (
        mov.KabulGirisCikis === 1 &&
        (!reportData[dateKey].firstEntry ||
          mov.Zaman < reportData[dateKey].firstEntry)
      ) {
        reportData[dateKey].firstEntry = mov.Zaman;
      }

      if (
        mov.KabulGirisCikis === 2 &&
        (!reportData[dateKey].lastExit ||
          mov.Zaman > reportData[dateKey].lastExit)
      ) {
        reportData[dateKey].lastExit = mov.Zaman;
      }

      reportData[dateKey].movements.push({
        time: mov.Zaman,
        type: mov.KabulGirisCikis,
      });
    });

    // Saat hesaplama
    const finalReport = Object.values(reportData).map((day: any) => {
      let hours = 0;
      if (day.firstEntry && day.lastExit && day.lastExit > day.firstEntry) {
        const diffMs = day.lastExit.getTime() - day.firstEntry.getTime();
        hours = Math.round((diffMs / (1000 * 60 * 60)) * 100) / 100; // 2 ondalıklı saat
      }

      return {
        ...day,
        totalHours: hours,
      };
    });

    return res.status(200).json(finalReport);
  } catch (error) {
    console.error("getPersonnelMovementReport Error:", error);
    return res
      .status(500)
      .json({ message: "Rapor verileri çekilirken bir hata oluştu." });
  }
};

/**
 * Günlük Geç Kalanlar Raporu (Toplu)
 * Belirli bir tarihte (varsayılan bugün) 07:45'ten sonra gelenleri listeler
 */
export const getLateArrivals = async (req: Request, res: Response) => {
  try {
    const { date, threshold } = req.query;
    const targetDate = date ? new Date(date as string) : new Date();
    const thresholdTime = (threshold as string) || "07:45";

    const startOfDay = new Date(targetDate);
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date(targetDate);
    endOfDay.setHours(23, 59, 59, 999);

    // 1. Tüm personellerin o günkü ilk girişlerini bulalım
    // Group By ile her personelin o günkü MIN(Zaman) bilgisini alıyoruz
    const lateArrivalsRaw = await ExternalMovement.findAll({
      attributes: [
        "KisiId",
        [
          timecureSequelize.fn("MIN", timecureSequelize.col("Zaman")),
          "firstEntry",
        ],
      ],
      where: {
        Zaman: {
          [Op.between]: [startOfDay, endOfDay],
        },
        KabulGirisCikis: 1, // Sadece Giriş hareketlerini baz al
      },
      group: ["KisiId"],
      raw: true,
    });

    // 2. 07:45'ten sonra olanları filtrele (UTC bazlı kesin karşılaştırma)
    const [tH, tM] = thresholdTime.split(":").map(Number);
    const thresholdInMinutes = tH * 60 + tM;

    const lateFiltered = lateArrivalsRaw.filter((arrival: any) => {
      const entryDate = new Date(arrival.firstEntry);
      // UTC saat ve dakikasını alıp dakikaya çeviriyoruz
      const entryInMinutes =
        entryDate.getUTCHours() * 60 + entryDate.getUTCMinutes();

      return entryInMinutes > thresholdInMinutes;
    });

    if (lateFiltered.length === 0) {
      return res.json([]);
    }

    // 3. Operatör bilgilerini çek
    const kisiIds = lateFiltered.map((l: any) => l.KisiId);
    const operators = await Operator.findAll({
      where: {
        external_id: { [Op.in]: kisiIds },
      },
      attributes: ["id_dec", "name", "surname", "external_id"],
      include: [{ model: Department, attributes: ["name"] }],
    });

    // 4. Verileri birleştir
    const report = lateFiltered.map((arrival: any) => {
      const op = operators.find((o) => o.external_id === arrival.KisiId);
      return {
        operatorId: op?.id_dec || "Bilinmiyor",
        name: op ? `${op.name} ${op.surname}` : `ID: ${arrival.KisiId}`,
        department: op?.Department?.name || "---",
        firstEntry: arrival.firstEntry,
      };
    });

    return res.json(report);
  } catch (error: any) {
    console.error("Geç kalanlar raporu hatası:", error);
    return res.status(500).json({ message: error.message });
  }
};

/**
 * FIRE (SCRAP) MEASUREMENT ENDPOINTS
 */

export const getScrapMeasurements = async (req: Request, res: Response) => {
  const { order_no, area_name } = req.query;

  if (!order_no) {
    return res.status(400).json({ message: "Sipariş numarası gerekli." });
  }

  try {
    const whereClause: Record<string, unknown> = {
      order_no: String(order_no),
      gold_setting: { [Op.ne]: null },
    };

    if (area_name && String(area_name).trim() !== "") {
      whereClause.area_name = String(area_name).trim();
    }

    const measurements = await Measurement.findAll({
      where: whereClause,
      include: [
        {
          model: Operator,
          as: "OperatorDetail",
          attributes: ["name", "surname"],
          required: false,
        }
      ],
      order: [["createdAt", "DESC"]],
    });

    return res.status(200).json(measurements);
  } catch (error) {
    console.error("getScrapMeasurements Error:", error);
    return res.status(500).json({ message: "Ölçüm verileri çekilemedi." });
  }
};

const toSafeFloat = (val: unknown, decimals = 4): number | null => {
  if (val === null || val === undefined || val === "") return null;
  const num = typeof val === "number" ? val : parseFloat(String(val));
  if (isNaN(num)) return null;
  return parseFloat(num.toFixed(decimals));
};

type ScrapExitParseResult =
  | {
      ok: true;
      exitMeasurement: string | null;
      weighedQty: number | null;
      weighedWt: number | null;
      calculatedWeight: number | null;
    }
  | {
      ok: false;
      message: string;
    };

// Fire / ölçüm çıkış verisini ayıklar, tartım alanlarını doğrular ve birim gramajı hesaplar
const parseScrapExitData = (formState: any): ScrapExitParseResult => {
  const rawExit = formState?.exitGramage;
  const exitMeasurement =
    rawExit !== null &&
    rawExit !== undefined &&
    String(rawExit).trim() !== "" &&
    String(rawExit).trim() !== "0"
      ? String(rawExit).trim()
      : null;

  if (!exitMeasurement) {
    return {
      ok: true,
      exitMeasurement: null,
      weighedQty: null,
      weighedWt: null,
      calculatedWeight: null,
    };
  }

  const weighedQty = parseInt(formState.weighedQuantity, 10);
  const weighedWt = toSafeFloat(formState.weighedWeight, 4);

  if (isNaN(weighedQty) || weighedQty <= 0 || weighedWt === null || weighedWt <= 0) {
    return {
      ok: false,
      message:
        "Tartılan Adet ve Tartılan Gram alanları doldurulmalıdır ve sıfırdan büyük olmalıdır.",
    };
  }

  const calculatedWeight = toSafeFloat(weighedWt / weighedQty, 4);
  if (calculatedWeight === null) {
    return {
      ok: false,
      message: "Sonuç gramaj hesaplanamadı.",
    };
  }

  return {
    ok: true,
    exitMeasurement,
    weighedQty,
    weighedWt,
    calculatedWeight,
  };
};

interface ScrapToleranceResult {
  materialNo: string;
  measureStatus: string | null;
  warningPayload: {
    orderId: string;
    materialNo: string;
    systemGram: number;
    calculatedWeight: number;
    percentDiff: number;
  } | null;
}

// SAP malzeme kodunu çözer ve çıkış gramajı varsa ±%5 tolerans kontrolü yapar
const evaluateScrapTolerance = async (
  orderId: string,
  calculatedWeight: number | null,
  fallbackStatus: string | null = null,
): Promise<ScrapToleranceResult> => {
  let materialNo = "";
  let measureStatus: string | null = fallbackStatus;
  let warningPayload: ScrapToleranceResult["warningPayload"] = null;

  try {
    const sapOrder = await SapOrder.findOne({ where: { ORDER_ID: orderId } });
    materialNo = sapOrder ? sapOrder.MATERIAL_NO : "";

    if (calculatedWeight !== null && materialNo) {
      const results: Array<{ weight_50cm: string | number }> = await sequelize.query(
        `
        SELECT weight_50cm 
        FROM mes.dbo.zincir_50cm_gr 
        WHERE materialCode = :materialNo
        `,
        {
          replacements: { materialNo },
          type: QueryTypes.SELECT,
        },
      );

      if (results && results.length > 0) {
        const systemGram = parseFloat(String(results[0].weight_50cm));
        if (!isNaN(systemGram) && systemGram > 0) {
          const percentDiff = ((calculatedWeight - systemGram) / systemGram) * 100;
          if (Math.abs(percentDiff) > 5) {
            measureStatus = "2";
            warningPayload = {
              orderId,
              materialNo,
              systemGram,
              calculatedWeight,
              percentDiff,
            };
          } else {
            measureStatus = "1";
          }
        }
      }
    }
  } catch (err) {
    console.error("Tolerans kontrolü sırasında hata:", err);
  }

  return { materialNo, measureStatus, warningPayload };
};

const notifyScrapToleranceWarning = (
  warningPayload: ScrapToleranceResult["warningPayload"],
) => {
  if (!warningPayload) return;
  sendScrapWeightWarningEmail(
    warningPayload.orderId,
    warningPayload.materialNo,
    warningPayload.systemGram,
    warningPayload.calculatedWeight,
    warningPayload.percentDiff,
  ).catch((err) => console.error("Uyarı e-postası gönderilirken hata:", err));
};

export const submitScrapMeasurement = async (req: Request, res: Response) => {
  const { formState, user_id, areaName } = req.body;

  try {
    // Operatör Geçerlilik Kontrolü
    const operator = await Operator.findOne({ where: { id_dec: user_id } });
    if (!operator) {
      return res.status(404).json({
        message: `Geçersiz Operatör ID (${user_id})! Lütfen sistemde kayıtlı bir ID giriniz.`,
      });
    }

    const exitData = parseScrapExitData(formState);
    if (!exitData.ok) {
      return res.status(400).json({ message: exitData.message });
    }

    const { exitMeasurement, weighedQty, weighedWt, calculatedWeight } = exitData;
    const { materialNo, measureStatus, warningPayload } = await evaluateScrapTolerance(
      formState.orderId,
      calculatedWeight,
      null,
    );

    const isDokum = String(areaName || "").trim().toLowerCase() === "dokum";

    const newMeasurement = await Measurement.create({
      order_no: formState.orderId,
      material_no: materialNo,
      operator: user_id,
      area_name: areaName,
      entry_measurement:
        formState.entryGramage !== null && formState.entryGramage !== undefined
          ? String(formState.entryGramage)
          : null,
      exit_measurement: exitMeasurement,
      entry_weight_50cm: null,
      exit_weight_50cm: null,
      description: formState.description || "Fire Girişi Kaydı",
      measurement_package: weighedQty,
      data_entry_date: new Date(),
      gold_setting: toSafeFloat(formState.goldSetting, 4) || 0,
      gold_pure_scrap: toSafeFloat(formState.gold_pure_scrap, 4) || 0,
      measurement_diff: toSafeFloat(formState.diffirence, 4) || 0,
      weighed_quantity: weighedQty,
      weighed_weight: weighedWt,
      result_weight: isDokum ? null : calculatedWeight, // daha sonra reaksiyon alınacak
      zimpara_gram: isDokum ? calculatedWeight : null,
      measure_status: measureStatus,
    });

    notifyScrapToleranceWarning(warningPayload);

    return res.status(200).json(newMeasurement);
  } catch (error) {
    console.error("submitScrapMeasurement Error:", error);
    return res.status(500).json({ message: "Ölçüm kaydedilemedi." });
  }
};

export const updateScrapMeasurement = async (req: Request, res: Response) => {
  const { formState, id } = req.body;

  try {
    const measurement = await Measurement.findByPk(id);
    if (!measurement) {
      return res
        .status(404)
        .json({ message: "Güncellenecek kayıt bulunamadı." });
    }

    const exitData = parseScrapExitData(formState);
    if (!exitData.ok) {
      return res.status(400).json({ message: exitData.message });
    }

    const { exitMeasurement, weighedQty, weighedWt, calculatedWeight } = exitData;

    let measureStatus: string | null = measurement.measure_status;
    let warningPayload: ScrapToleranceResult["warningPayload"] = null;

    if (exitMeasurement) {
      const toleranceResult = await evaluateScrapTolerance(
        measurement.order_no,
        calculatedWeight,
        measurement.measure_status,
      );
      measureStatus = toleranceResult.measureStatus;
      warningPayload = toleranceResult.warningPayload;
    }

    const isDokum =
      String(measurement.area_name || "").trim().toLowerCase() === "dokum";

    await measurement.update({
      entry_measurement:
        formState.entryGramage !== null && formState.entryGramage !== undefined
          ? String(formState.entryGramage)
          : null,
      exit_measurement: exitMeasurement,
      gold_setting: toSafeFloat(formState.goldSetting, 4) || 0,
      gold_pure_scrap: toSafeFloat(formState.gold_pure_scrap, 4) || 0,
      measurement_diff: toSafeFloat(formState.diffirence, 4) || 0,
      weighed_quantity: weighedQty,
      weighed_weight: weighedWt,
      result_weight: isDokum ? measurement.result_weight : calculatedWeight,
      zimpara_gram: isDokum ? calculatedWeight : measurement.zimpara_gram,
      measurement_package: weighedQty,
      measure_status: measureStatus,
    });

    notifyScrapToleranceWarning(warningPayload);

    return res.status(200).json({ message: "Kayıt güncellendi." });
  } catch (error) {
    console.error("updateScrapMeasurement Error:", error);
    return res.status(500).json({ message: "Güncelleme yapılamadı." });
  }
};

// ==========================================
// MAKİNE ve ÖLÇÜM (MEASUREMENT) METOTLARI
// ==========================================

export const getMachines = async (req: Request, res: Response) => {
  try {
    const { area_name } = req.query;

    const whereClause: any = {};
    if (area_name) {
      whereClause.area_name = area_name;
    }

    const machines = await MesMachine.findAll({
      where: whereClause,
      order: [["machine_name", "ASC"]],
    });

    res.json(machines);
  } catch (error) {
    console.error("Makine listesi getirilirken hata:", error);
    res.status(500).json({ message: "Sunucu hatası." });
  }
};

export const getMeasurements = async (req: Request, res: Response) => {
  try {
    const { area_name, material_no } = req.query;

    if (!area_name || !material_no) {
      return res.status(400).json({ message: "Eksik parametre." });
    }

    const measurements = await Measurement.findAll({
      where: { area_name, material_no },
      include: [
        {
          model: Operator,
          as: "OperatorDetail",
          attributes: ["name", "surname"],
          required: false,
        },
      ],
      order: [["data_entry_date", "DESC"]],
    });

    res.json(measurements);
  } catch (error) {
    console.error("Ölçüm verileri getirilirken hata:", error);
    res.status(500).json({ message: "Sunucu hatası." });
  }
};

export const getMeasurementsByMaterial = async (req: Request, res: Response) => {
  try {
    const { material_no, page = 1, limit = 50 } = req.query;

    if (!material_no) {
      return res.status(400).json({ message: "Eksik parametre: material_no zorunludur." });
    }

    const pageNum = parseInt(page as string) || 1;
    const limitNum = parseInt(limit as string) || 50;
    const offset = (pageNum - 1) * limitNum;

    const { count, rows } = await Measurement.findAndCountAll({
      where: {
        material_no: {
          [Op.like]: `%${material_no}%`
        }
      },
      include: [
        {
          model: Operator,
          as: "OperatorDetail",
          attributes: ["name", "surname"],
          required: false,
        },
      ],
      order: [["data_entry_date", "DESC"]],
      limit: limitNum,
      offset: offset,
    });

    res.json({
      totalItems: count,
      totalPages: Math.ceil(count / limitNum),
      currentPage: pageNum,
      items: rows,
    });
  } catch (error) {
    console.error("Malzemeye göre ölçüm verileri getirilirken hata:", error);
    res.status(500).json({ message: "Sunucu hatası." });
  }
};

export const saveMeasurement = async (req: Request, res: Response) => {
  try {
    const {
      order_no,
      material_no,
      operator,
      area_name,
      entry_measurement,
      exit_measurement,
      entry_weight_50cm,
      exit_weight_50cm,
      description,
      measurement_package,
    } = req.body;

    // Operatör Geçerlilik Kontrolü
    const operatorCheck = await Operator.findOne({
      where: { id_dec: operator },
    });
    if (!operatorCheck) {
      return res.status(404).json({
        message: `Geçersiz Operatör ID (${operator})! Lütfen sistemde kayıtlı bir ID giriniz.`,
      });
    }

    const newMeasurement = await Measurement.create({
      order_no,
      material_no,
      operator,
      area_name,
      entry_measurement,
      exit_measurement,
      entry_weight_50cm,
      exit_weight_50cm,
      description,
      measurement_package,
      data_entry_date: new Date(),
    });

    res.json(newMeasurement);
  } catch (error) {
    console.error("Ölçüm verisi kaydedilirken hata:", error);
    res.status(500).json({ message: "Sunucu hatası." });
  }
};

export const updateMeasurement = async (req: Request, res: Response) => {
  try {
    const measurement = await Measurement.findByPk(String(req.params.id));
    if (!measurement) {
      return res.status(404).json({ message: "Ölçüm bulunamadı." });
    }

    const {
      order_no,
      material_no,
      operator,
      area_name,
      entry_measurement,
      exit_measurement,
      entry_weight_50cm,
      exit_weight_50cm,
      description,
      measurement_package,
    } = req.body;

    if (!order_no || !material_no || !operator || !area_name) {
      return res.status(400).json({ message: "Zorunlu ölçüm bilgileri eksik." });
    }

    const operatorCheck = await Operator.findOne({
      where: { id_dec: operator },
    });
    if (!operatorCheck) {
      return res.status(404).json({
        message: `Geçersiz Operatör ID (${operator})! Lütfen sistemde kayıtlı bir ID giriniz.`,
      });
    }

    await measurement.update({
      order_no,
      material_no,
      operator,
      area_name,
      entry_measurement: entry_measurement || null,
      exit_measurement: exit_measurement || null,
      entry_weight_50cm,
      exit_weight_50cm,
      description: description || null,
      measurement_package,
    });

    return res.json(measurement);
  } catch (error) {
    console.error("Ölçüm verisi güncellenirken hata:", error);
    return res.status(500).json({ message: "Sunucu hatası." });
  }
};

export const deleteMeasurement = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const measurement = await Measurement.findByPk(id as string);
    if (!measurement) {
      return res.status(404).json({ message: "Ölçüm bulunamadı." });
    }

    await measurement.destroy();
    res.json({ message: "Ölçüm başarıyla silindi." });
  } catch (error) {
    console.error("Ölçüm verisi silinirken hata:", error);
    res.status(500).json({ message: "Sunucu hatası." });
  }
};

export const getMeasureLimits = async (req: Request, res: Response) => {
  try {
    const rawMaterialNo = String(req.params.materialNo || "").trim();
    if (!rawMaterialNo) {
      return res.status(400).json({ message: "Malzeme kodu gerekli." });
    }

    type LimitRow = {
      materialCode: string;
      lowerLimit: number;
      upperLimit: number;
      weight_50cm: number;
    };

    // 1. Önce birebir eşleşme dene (örn: YZ002739-14Y)
    let rows = (await sequelize.query(
      `
      SELECT materialCode, lowerLimit, upperLimit, weight_50cm 
      FROM mes.dbo.zincir_50cm_gr 
      WHERE materialCode = :materialNo
      `,
      {
        replacements: { materialNo: rawMaterialNo },
        type: QueryTypes.SELECT,
      },
    )) as LimitRow[];

    // 2. Birebir eşleşme yoksa ayar eki öncesi kök kodla eşleştir (örn: YZ002739 -> YZ002739-%)
    if (!rows || rows.length === 0) {
      rows = (await sequelize.query(
        `
        SELECT materialCode, lowerLimit, upperLimit, weight_50cm 
        FROM mes.dbo.zincir_50cm_gr 
        WHERE materialCode LIKE :dashPrefix
        ORDER BY materialCode ASC
        `,
        {
          replacements: { dashPrefix: `${rawMaterialNo}-%` },
          type: QueryTypes.SELECT,
        },
      )) as LimitRow[];
    }

    // 3. Hâlâ bulunamadıysa genel önek eşleşmesi dene (örn: YZ002739-14 -> YZ002739-14%)
    if (!rows || rows.length === 0) {
      rows = (await sequelize.query(
        `
        SELECT materialCode, lowerLimit, upperLimit, weight_50cm 
        FROM mes.dbo.zincir_50cm_gr 
        WHERE materialCode LIKE :prefix
        ORDER BY materialCode ASC
        `,
        {
          replacements: { prefix: `${rawMaterialNo}%` },
          type: QueryTypes.SELECT,
        },
      )) as LimitRow[];
    }

    if (!rows || rows.length === 0) {
      return res.status(404).json({ message: "Limit bulunamadı." });
    }

    // Tüm limitleri standart gramaj üzerinden ±%5 ve 3 ondalık hane olarak tek kaynaktan hesapla
    const normalizedRows = rows.map((r) => {
      const weight = Number(r.weight_50cm);
      if (Number.isFinite(weight) && weight > 0) {
        return {
          materialCode: r.materialCode,
          weight_50cm: weight,
          lowerLimit: Number((weight * 0.95).toFixed(3)),
          upperLimit: Number((weight * 1.05).toFixed(3)),
        };
      }
      return {
        materialCode: r.materialCode,
        weight_50cm: Number(r.weight_50cm) || 0,
        lowerLimit: Number(r.lowerLimit) || 0,
        upperLimit: Number(r.upperLimit) || 0,
      };
    });

    const primary = normalizedRows[0];
    res.json({
      materialCode: primary.materialCode,
      lowerLimit: primary.lowerLimit,
      upperLimit: primary.upperLimit,
      weight_50cm: primary.weight_50cm,
      variants: normalizedRows,
    });
  } catch (error) {
    console.error("Limit getirilirken hata:", error);
    res.status(500).json({ message: "Sunucu hatası." });
  }
};

export const getOperatorById = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    if (!id || !String(id).trim()) {
      return res.status(400).json({ message: "Operatör ID gereklidir." });
    }

    const cleanId = String(id).trim();

    // Hem decimal hem hex değerini içeren olası arama koşulları
    const orConditions: any[] = [
      { id_dec: cleanId },
      { id_hex: cleanId },
    ];

    // Eğer gelen değer geçerli bir hex ise, decimal karşılığını da ara
    if (/^[0-9a-fA-F]+$/.test(cleanId) && cleanId.length <= 16) {
      const parsedDec = parseInt(cleanId, 16);
      if (!isNaN(parsedDec) && parsedDec > 0) {
        orConditions.push({ id_dec: String(parsedDec) });
      }
    }

    // Eğer gelen değer numerik decimal ise, hex karşılığını da ara
    if (/^\d+$/.test(cleanId)) {
      const numVal = parseInt(cleanId, 10);
      if (!isNaN(numVal) && numVal > 0) {
        const hexVal = numVal.toString(16).toUpperCase();
        orConditions.push({ id_hex: hexVal });
      }
    }

    const operator = await Operator.findOne({
      where: {
        [Op.or]: orConditions,
      },
      attributes: ["id_dec", "id_hex", "name", "surname", "photo_url"],
    });

    if (!operator) {
      return res.status(404).json({ message: "Operatör bulunamadı." });
    }

    const isOnBreak = await isOperatorOnBreak(operator.id_dec);

    return res.status(200).json({
      ...operator.toJSON(),
      isOnBreak,
    });
  } catch (error) {
    console.error("getOperatorById Error:", error);
    return res.status(500).json({ message: "Sunucu hatası." });
  }
};

// ==========================================
// ALAN (FIELD) KATILIM İŞLEMLERİ
// ==========================================

export const joinField = async (req: Request, res: Response) => {
  const { operator_id, area_name, field, machine_name } = req.body;

  if (!operator_id || !area_name || !field) {
    return res.status(400).json({ message: "operator_id, area_name ve field zorunludur." });
  }

  try {
    const operator = await Operator.findOne({ where: { id_dec: operator_id } });
    if (!operator) {
      return res.status(404).json({ message: "Operatör bulunamadı." });
    }

    const existingLogs = await SectionParticipationLog.findAll({
      where: {
        operator_id,
        exit_time: { [Op.is]: null }
      }
    });

    const sameAreaSameField = existingLogs.find(
      (log) => log.area_name === area_name && log.field === field
    );

    if (sameAreaSameField && area_name !== "telcekme") {
      return res.status(400).json({ message: `"${area_name} / ${field}" alanına zaten katılmışsınız.` });
    }

    const isInCekicMakine = existingLogs.find(
      (log) => log.area_name === "cekic" && log.field === "makine"
    );

    const isInOtherCekicField = existingLogs.find(
      (log) => log.area_name === "cekic" && log.field !== "makine"
    );

    if (isInOtherCekicField) {
      return res.status(400).json({ message: `Başka bir alanda aktif katılımınız var (${isInOtherCekicField.field}). Önce çıkış yapın.` });
    }

    if (isInCekicMakine && area_name === "cekic" && field !== "makine") {
      // İzin ver, geçişe devam et
    } else if (existingLogs.length > 0 && area_name !== "telcekme") {
      return res.status(409).json({ message: `Başka bir alanda aktif katılımınız var (${existingLogs[0].area_name} / ${existingLogs[0].field}). Önce çıkış yapın.` });
    }

    // Yeni katılım kaydı oluştur
    const newLog = await SectionParticipationLog.create({
      operator_id,
      op_name: `${operator.name} ${operator.surname}`,
      section: operator.section ? operator.section.toString() : null,
      area_name,
      field,
      machine_name: machine_name || null,
      join_time: new Date(),
      status: "1"
    });

    return res.status(200).json({ message: "Alana başarıyla katılındı.", data: newLog });
  } catch (error) {
    console.error("joinField Hatası:", error);
    return res.status(500).json({ message: "Sunucu hatası." });
  }
};

export const leaveField = async (req: Request, res: Response) => {
  const { operator_id } = req.body;

  if (!operator_id) {
    return res.status(400).json({ message: "operator_id zorunludur." });
  }

  try {
    const updated = await SectionParticipationLog.update(
      { exit_time: new Date(), status: "0" },
      {
        where: {
          operator_id,
          exit_time: { [Op.is]: null }
        }
      }
    );

    if (updated[0] === 0) {
      return res.status(404).json({ message: "Aktif bir alan katılımı bulunamadı." });
    }

    return res.status(200).json({ message: "Alandan başarıyla çıkıldı." });
  } catch (error) {
    console.error("leaveField Hatası:", error);
    return res.status(500).json({ message: "Sunucu hatası." });
  }
};

export const getActiveFieldParticipants = async (req: Request, res: Response) => {
  const { areaName, field } = req.query;

  if (!areaName) {
    return res.status(400).json({ message: "areaName zorunludur." });
  }

  try {
    const whereClause: any = {
      area_name: areaName,
      exit_time: { [Op.is]: null }
    };

    if (field) {
      whereClause.field = field;
    }

    const participants = await SectionParticipationLog.findAll({
      where: whereClause,
      order: [["join_time", "DESC"]]
    });

    return res.status(200).json({ data: participants });
  } catch (error) {
    console.error("getActiveFieldParticipants Hatası:", error);
    return res.status(500).json({ message: "Sunucu hatası." });
  }
};

// ==========================================
// SETUP (HAZIRLIK) AŞAMASI METOTLARI
// ==========================================

export const startSetup = async (req: Request, res: Response) => {
  try {
    const { workIds, operator_id } = req.body;

    if (!workIds || !Array.isArray(workIds) || workIds.length === 0 || !operator_id) {
      return res.status(400).json({ message: "Geçerli iş ID listesi ve operatör ID gönderilmelidir." });
    }

    const onBreak = await isOperatorOnBreak(operator_id);
    if (onBreak) {
      return res.status(403).json({ message: "Moladayken setup başlatamazsınız." });
    }

    const updated = await WorkLog.update(
      {
        status: 5, // Setup Devam Ediyor
        setup_start_date: new Date(),
        setup_operator_id: operator_id,
      },
      {
        where: {
          id: { [Op.in]: workIds },
          status: 0, // Sadece beklemedeki işler setup'a alınabilir
        }
      }
    );

    if (updated[0] === 0) {
      return res.status(404).json({ message: "Setup başlatılabilecek uygun iş bulunamadı (Statüsü 'Beklemede' olmalı)." });
    }

    return res.status(200).json({ message: `Setup başarıyla başlatıldı. (${updated[0]} iş güncellendi)` });
  } catch (error) {
    console.error("startSetup Hatası:", error);
    return res.status(500).json({ message: "Sunucu hatası." });
  }
};

export const finishSetup = async (req: Request, res: Response) => {
  try {
    const { workIds, operator_id } = req.body;

    if (!workIds || !Array.isArray(workIds) || workIds.length === 0 || !operator_id) {
      return res.status(400).json({ message: "Geçerli iş ID listesi ve operatör ID gönderilmelidir." });
    }

    const onBreak = await isOperatorOnBreak(operator_id);
    if (onBreak) {
      return res.status(403).json({ message: "Moladayken setup bitiremezsiniz." });
    }

    const updated = await WorkLog.update(
      {
        status: 6, // Setup Tamamlandı
        setup_end_date: new Date(),
      },
      {
        where: {
          id: { [Op.in]: workIds },
          status: 5, // Sadece setup'ta olan işler
          setup_end_date: { [Op.is]: null },
        }
      }
    );

    if (updated[0] === 0) {
      return res.status(404).json({ message: "Setup'ı bitirilecek uygun iş bulunamadı." });
    }

    return res.status(200).json({ message: `Setup başarıyla bitirildi. (${updated[0]} iş güncellendi)` });
  } catch (error) {
    console.error("finishSetup Hatası:", error);
    return res.status(500).json({ message: "Sunucu hatası." });
  }
};

export const startProcessFromSetup = async (req: Request, res: Response) => {
  try {
    const { workIds, operator_id } = req.body;

    if (!workIds || !Array.isArray(workIds) || workIds.length === 0 || !operator_id) {
      return res.status(400).json({ message: "Geçerli iş ID listesi ve operatör ID gönderilmelidir." });
    }

    const onBreak = await isOperatorOnBreak(operator_id);
    if (onBreak) {
      return res.status(403).json({ message: "Moladayken proses başlatamazsınız." });
    }

    const updated = await WorkLog.update(
      {
        status: 1, // Proses Başladı (Aktif)
        start_date: new Date(), // Asıl üretim süresi şimdi başlar
        operator_id: operator_id, // Prosesi başlatan kişi olarak güncellenebilir
      },
      {
        where: {
          id: { [Op.in]: workIds },
          status: 6, // Sadece setup'ı bitmiş işler
        }
      }
    );

    if (updated[0] === 0) {
      return res.status(404).json({ message: "Proses başlatılabilecek uygun iş bulunamadı (Setup tamamlanmış olmalı)." });
    }

    return res.status(200).json({ message: `Proses başarıyla başlatıldı. (${updated[0]} iş güncellendi)` });
  } catch (error) {
    console.error("startProcessFromSetup Hatası:", error);
    return res.status(500).json({ message: "Sunucu hatası." });
  }
};

export const printThermalLabel = async (req: Request, res: Response) => {
  try {
    const {
      materialNo = "",
      ayar = "",
      inputWeight = "",
      netWeight = "",
      qrValue = "",
      printerName = "MIDAS_BARKOD",
      leftOffsetMm = 27,
      topOffsetMm = 1.5,
      heightMm = 20,
      widthMm = 50,
      copies = 1,
      operatorId,
      operatorName,
    } = req.body;

    const currentOperatorId = String(operatorId || req.user?.id_dec || "").trim() || null;
    const currentOperatorName = String(
      operatorName ||
      (req.user ? `${req.user.name || ""} ${req.user.surname || ""}`.trim() : "")
    ).trim() || null;
    const copyCount = Math.max(1, Number(copies) || 1);

    // Sol ofset kalibrasyonu: Rulonun 50x20mm fiziksel yerleşimi için 13.0mm (104 dot)
    const rawLeft = Number(leftOffsetMm ?? 13.0);
    const calibratedLeftMm = rawLeft >= 24 ? 13.0 : rawLeft;
    const leftDots = Math.round(calibratedLeftMm * 8);
    const topDots = Math.round(Number(topOffsetMm ?? 1.5) * 8);
    const heightDots = Math.round(Number(heightMm ?? 20) * 8);

    const mat = String(materialNo || "").trim();
    const ay = String(ayar || "").trim();
    const brut = String(inputWeight || "").trim();
    const net = String(netWeight || "").trim();
    let qr = String(qrValue || "").trim();
    if (!qr) {
      if (mat && ay) {
        qr = `${mat} ${ay}`;
      } else if (mat) {
        qr = mat;
      } else if (ay) {
        qr = ay;
      } else {
        qr = "MZ332421 14Y";
      }
    }

    // Zebra ZD421 (203 DPI, 50x20mm rulo etiket) ZPL şablonu
    // ^MMT: Tear-off modu
    // ^MNY: Boşluklu (Gap) sensörü - etiketler arası boşluğu algılar, asla etiketi ikiye bölmez
    // ^CI28: UTF-8 Türkçe karakter desteği
    const zplLines = [
      "^XA",
      "^MMT",
      "^MNY",
      "^CI28",
      "^PW550",
      `^LL${heightDots}`,
      `^LH${leftDots},${topDots}`,
      // 1. Satır: Malzeme No (Uzun kodlar için dinamik genişlik) & Ayar (Sağa barkod tarafına yaklaştırıldı X=180)
      `^FO1,16^A0N,28,${mat.length > 8 ? 24 : 26}^FD${mat}^FS`,
      `^FO180,16^A0N,28,26^FD${ay}^FS`,
      // 2. Satır: Brüt g. & Değer (Sola yaklaştırıldı X=115, barkodla çakışmaz)
      `^FO1,68^A0N,24,20^FDBrüt g.^FS`,
      `^FO115,68^A0N,28,${brut.length > 6 ? 20 : 24}^FD${brut}^FS`,
      // 3. Satır: Net g. & Değer (Sola yaklaştırıldı X=115, barkodla çakışmaz)
      `^FO1,120^A0N,24,20^FDNet g.^FS`,
      `^FO115,120^A0N,28,${net.length > 6 ? 20 : 24}^FD${net}^FS`,
      // Sağ Bölüm: Orantılı Karekod (Dikey Y=16, X=250)
      `^FO250,16^BQN,2,5^FDQA,${qr}^FS`,
      `^PQ${Math.max(1, Number(copies) || 1)}`,
      "^XZ",
    ];

    const zplContent = zplLines.join("\n");

    const tempFilePath = path.join(
      os.tmpdir(),
      `zebra_label_${Date.now()}_${Math.random().toString(36).substring(7)}.zpl`
    );

    fs.writeFileSync(tempFilePath, zplContent, "utf8");

    const fallbackScriptPath = path.resolve(__dirname, "../scripts/sendZplToPrinter.ps1");
    const srcScriptPath = path.resolve(__dirname, "../../src/scripts/sendZplToPrinter.ps1");
    const scriptPath = fs.existsSync(fallbackScriptPath) ? fallbackScriptPath : srcScriptPath;

    execFile(
      "powershell",
      [
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        scriptPath,
        "-PrinterName",
        String(printerName || "MIDAS_BARKOD"),
        "-ZplFile",
        tempFilePath,
      ],
      (error, stdout, stderr) => {
        // Clean up temp file
        try {
          if (fs.existsSync(tempFilePath)) {
            fs.unlinkSync(tempFilePath);
          }
        } catch (cleanupErr) {
          console.warn("Geçici ZPL dosyası silinemedi:", cleanupErr);
        }

        if (error) {
          console.error("ZPL Yazdırma hatası:", error, stderr);
          // Hata kaydını sessizce mes_label_print_logs'a kaydet
          MesLabelPrintLog.create({
            operator_id: currentOperatorId,
            operator_name: currentOperatorName,
            material_no: mat,
            ayar: ay || null,
            brut_weight: brut || null,
            net_weight: net || null,
            qr_value: qr,
            copies: copyCount,
            status: "FAILED",
            error_message: String(stderr || error.message || "").slice(0, 1000),
          }).catch((logErr) => {
            console.warn("MesLabelPrintLog error save failed:", logErr);
          });

          return res.status(500).json({
            success: false,
            message: `Yazıcıya gönderilemedi: ${stderr || error.message}`,
          });
        }

        // Başarılı yazdırma kaydını mes_label_print_logs tablosuna kaydet
        MesLabelPrintLog.create({
          operator_id: currentOperatorId,
          operator_name: currentOperatorName,
          material_no: mat,
          ayar: ay || null,
          brut_weight: brut || null,
          net_weight: net || null,
          qr_value: qr,
          copies: copyCount,
          status: "SUCCESS",
        }).catch((logErr) => {
          console.warn("MesLabelPrintLog create error:", logErr);
        });

        return res.status(200).json({
          success: true,
          message: "Etiket başarıyla Zebra ZD421 yazıcıya gönderildi.",
          output: stdout.trim(),
        });
      }
    );
  } catch (err: unknown) {
    console.error("printThermalLabel error:", err);
    return res.status(500).json({
      success: false,
      message: err instanceof Error ? err.message : "Sunucu hatası",
    });
  }
};

export const getRecentLabelPrintLogs = async (req: Request, res: Response) => {
  try {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const logs = await MesLabelPrintLog.findAll({
      order: [["createdAt", "DESC"]],
      limit,
    });
    return res.status(200).json({ success: true, logs });
  } catch (err: unknown) {
    console.error("getRecentLabelPrintLogs error:", err);
    return res.status(500).json({ success: false, message: "Kayıtlar alınamadı." });
  }
};

export const recordLabelPrintLog = async (req: Request, res: Response) => {
  try {
    const {
      materialNo = "",
      ayar = "",
      inputWeight = "",
      netWeight = "",
      qrValue = "",
      copies = 1,
      status = "SUCCESS",
      errorMessage = null,
      operatorId,
      operatorName,
    } = req.body;

    const currentOperatorId = String(operatorId || req.user?.id_dec || "").trim() || null;
    const currentOperatorName = String(
      operatorName ||
      (req.user ? `${req.user.name || ""} ${req.user.surname || ""}`.trim() : "")
    ).trim() || null;

    const log = await MesLabelPrintLog.create({
      operator_id: currentOperatorId,
      operator_name: currentOperatorName,
      material_no: String(materialNo || "").trim(),
      ayar: String(ayar || "").trim() || null,
      brut_weight: String(inputWeight || "").trim() || null,
      net_weight: String(netWeight || "").trim() || null,
      qr_value: String(qrValue || "").trim() || null,
      copies: Math.max(1, Number(copies) || 1),
      status: String(status || "SUCCESS"),
      error_message: errorMessage ? String(errorMessage).slice(0, 1000) : null,
    });

    return res.status(200).json({ success: true, log });
  } catch (err: unknown) {
    console.error("recordLabelPrintLog error:", err);
    return res.status(500).json({ success: false, message: "Log kaydedilemedi." });
  }
};

