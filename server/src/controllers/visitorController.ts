import crypto from "crypto";
import { Request, Response } from "express";
import { Op } from "sequelize";
import Visitor from "../models/Visitor";
import { hasValidStaffSession } from "../middlewares/rateLimitMiddleware";

const ALLOWED_TRANSPORT_MODES = new Set([
  "Yaya",
  "Toplu Taşıma",
  "Otomobil",
  "Taksi",
  "Motosiklet",
  "Servis",
  "Diğer",
]);

const ALLOWED_SOURCES = new Set([
  "QR – Ziyaretçi Kaydı",
  "Güvenlik – Manuel Kayıt",
]);

const MAX_PUBLIC_COMPANIONS = 15;
const MAX_STAFF_COMPANIONS = 49;

const FIELD_MAX_LENGTHS = {
  fullName: 150,
  company: 200,
  phone: 50,
  visitedPersonOrDept: 200,
  visitPurpose: 200,
  originProvince: 100,
  originDistrict: 100,
  licensePlate: 50,
  notes: 500,
} as const;

type StringParseResult =
  | { ok: true; value: string | null }
  | { ok: false; message: string };

const parseRequiredString = (
  val: unknown,
  label: string,
  maxLength: number,
): StringParseResult => {
  if (typeof val !== "string" || val.trim() === "") {
    return { ok: false, message: `${label} alanı zorunludur.` };
  }
  const trimmed = val.trim();
  if (trimmed.length > maxLength) {
    return {
      ok: false,
      message: `${label} alanı en fazla ${maxLength} karakter olabilir.`,
    };
  }
  return { ok: true, value: trimmed };
};

const parseOptionalString = (
  val: unknown,
  label: string,
  maxLength: number,
): StringParseResult => {
  if (val === undefined || val === null || val === "") {
    return { ok: true, value: null };
  }
  if (typeof val !== "string") {
    return { ok: false, message: `${label} alanı geçersiz formatta.` };
  }
  const trimmed = val.trim();
  if (trimmed === "") {
    return { ok: true, value: null };
  }
  if (trimmed.length > maxLength) {
    return {
      ok: false,
      message: `${label} alanı en fazla ${maxLength} karakter olabilir.`,
    };
  }
  return { ok: true, value: trimmed };
};

export interface ValidatedVisitorPayload {
  fullName: string;
  company: string | null;
  phone: string | null;
  visitedPersonOrDept: string;
  visitPurpose: string | null;
  originProvince: string;
  originDistrict: string;
  transportMode: string;
  vehiclePassengerCount: number | null;
  licensePlate: string | null;
  notes: string | null;
  source: string;
  kvkkApproved: boolean;
  companions: Array<{ fullName: string; phone: string | null }>;
}

export const validateCreateVisitorInput = (
  body: Record<string, unknown>,
  isStaffSession: boolean,
): { ok: true; data: ValidatedVisitorPayload } | { ok: false; message: string } => {
  const {
    fullName,
    company,
    phone,
    visitedPersonOrDept,
    visitPurpose,
    originProvince,
    originDistrict,
    transportMode,
    vehiclePassengerCount,
    licensePlate,
    notes,
    source,
    kvkkApproved,
    companions,
  } = body || {};

  // 1. Zorunlu metin alanları (tip + boşluk + uzunluk)
  const parsedFullName = parseRequiredString(fullName, "Ad Soyad", FIELD_MAX_LENGTHS.fullName);
  if (!parsedFullName.ok) return parsedFullName;

  const parsedVisited = parseRequiredString(
    visitedPersonOrDept,
    "Ziyaret Edilen Kişi / Bölüm",
    FIELD_MAX_LENGTHS.visitedPersonOrDept,
  );
  if (!parsedVisited.ok) return parsedVisited;

  const parsedProvince = parseRequiredString(
    originProvince,
    "Gelinen İl",
    FIELD_MAX_LENGTHS.originProvince,
  );
  if (!parsedProvince.ok) return parsedProvince;

  const parsedDistrict = parseRequiredString(
    originDistrict,
    "Gelinen İlçe",
    FIELD_MAX_LENGTHS.originDistrict,
  );
  if (!parsedDistrict.ok) return parsedDistrict;

  if (typeof transportMode !== "string" || !ALLOWED_TRANSPORT_MODES.has(transportMode.trim())) {
    return { ok: false, message: "Geçersiz ulaşım şekli seçildi." };
  }
  const cleanTransportMode = transportMode.trim();

  // 2. KVKK Onayı: Dış ziyaretçiler için kesinlikle true olmalı; güvenlik manuel kaydında false gönderilmedikçe izin verilir
  if (!isStaffSession && kvkkApproved !== true) {
    return { ok: false, message: "Lütfen KVKK Aydınlatma Metnini onaylayınız." };
  }
  if (isStaffSession && kvkkApproved === false) {
    return { ok: false, message: "KVKK onayı reddedilerek kayıt oluşturulamaz." };
  }

  // 3. Opsiyonel metin alanları
  const parsedCompany = parseOptionalString(company, "Firma / Kurum", FIELD_MAX_LENGTHS.company);
  if (!parsedCompany.ok) return parsedCompany;

  const parsedPhone = parseOptionalString(phone, "Telefon", FIELD_MAX_LENGTHS.phone);
  if (!parsedPhone.ok) return parsedPhone;

  const parsedPurpose = parseOptionalString(
    visitPurpose,
    "Ziyaret Amacı",
    FIELD_MAX_LENGTHS.visitPurpose,
  );
  if (!parsedPurpose.ok) return parsedPurpose;

  const parsedPlate = parseOptionalString(
    licensePlate,
    "Araç Plakası",
    FIELD_MAX_LENGTHS.licensePlate,
  );
  if (!parsedPlate.ok) return parsedPlate;

  const parsedNotes = parseOptionalString(notes, "Notlar", FIELD_MAX_LENGTHS.notes);
  if (!parsedNotes.ok) return parsedNotes;

  // 4. Yolcu sayısı ve ek yolcular (companions) sınırı
  const maxCompanions = isStaffSession ? MAX_STAFF_COMPANIONS : MAX_PUBLIC_COMPANIONS;
  const maxPassengers = maxCompanions + 1;

  let cleanPassengerCount: number | null = null;
  if (
    vehiclePassengerCount !== undefined &&
    vehiclePassengerCount !== null &&
    vehiclePassengerCount !== ""
  ) {
    const num = Number(vehiclePassengerCount);
    if (!Number.isInteger(num) || num < 1 || num > maxPassengers) {
      return {
        ok: false,
        message: `Araçtaki kişi sayısı 1 ile ${maxPassengers} arasında tam sayı olmalıdır.`,
      };
    }
    cleanPassengerCount = num;
  }

  const cleanCompanions: Array<{ fullName: string; phone: string | null }> = [];
  if (companions !== undefined && companions !== null) {
    if (!Array.isArray(companions)) {
      return { ok: false, message: "Beraberindeki yolcular bilgisi geçersiz formatta." };
    }
    if (companions.length > maxCompanions) {
      return {
        ok: false,
        message: `Tek seferde en fazla ${maxCompanions} ek yolcu kaydedilebilir.`,
      };
    }

    for (let i = 0; i < companions.length; i++) {
      const comp = companions[i];
      if (!comp || typeof comp !== "object") {
        return { ok: false, message: `${i + 2}. yolcu bilgisi geçersiz.` };
      }
      const compObj = comp as Record<string, unknown>;
      const parsedCompName = parseRequiredString(
        compObj.fullName,
        `${i + 2}. yolcu Ad Soyad`,
        FIELD_MAX_LENGTHS.fullName,
      );
      if (!parsedCompName.ok) return parsedCompName;

      const parsedCompPhone = parseOptionalString(
        compObj.phone,
        `${i + 2}. yolcu Telefon`,
        FIELD_MAX_LENGTHS.phone,
      );
      if (!parsedCompPhone.ok) return parsedCompPhone;

      cleanCompanions.push({
        fullName: parsedCompName.value!,
        phone: parsedCompPhone.value,
      });
    }
  }

  // 5. Kaynak (source) güvenliği: Dış ziyaretçi isteklerinde sabit "QR – Ziyaretçi Kaydı" zorlanır
  const cleanSource = isStaffSession
    ? typeof source === "string" && ALLOWED_SOURCES.has(source.trim())
      ? source.trim()
      : "Güvenlik – Manuel Kayıt"
    : "QR – Ziyaretçi Kaydı";

  return {
    ok: true,
    data: {
      fullName: parsedFullName.value!,
      company: parsedCompany.value,
      phone: parsedPhone.value,
      visitedPersonOrDept: parsedVisited.value!,
      visitPurpose: parsedPurpose.value,
      originProvince: parsedProvince.value!,
      originDistrict: parsedDistrict.value!,
      transportMode: cleanTransportMode,
      vehiclePassengerCount: cleanPassengerCount,
      licensePlate: parsedPlate.value ? parsedPlate.value.toUpperCase() : null,
      notes: parsedNotes.value,
      source: cleanSource,
      kvkkApproved: true,
      companions: cleanCompanions,
    },
  };
};

// 1. Ziyaretçileri Listele (İçeridekiler veya Geçmiş)
export const getVisitors = async (req: Request, res: Response) => {
  try {
    const { status, search, startDate, endDate } = req.query;

    const whereClause: any = {};

    // İçeridekiler (inside) veya Çıkış Yapanlar (exited)
    if (status === "inside") {
      whereClause.is_inside = true;
    } else if (status === "exited") {
      whereClause.is_inside = false;
    }

    // Arama (Ad Soyad, Plaka, Firma, Ziyaret Edilen, İl, İlçe)
    if (search && typeof search === "string" && search.trim() !== "") {
      const term = `%${search.trim()}%`;
      whereClause[Op.or] = [
        { full_name: { [Op.like]: term } },
        { license_plate: { [Op.like]: term } },
        { company: { [Op.like]: term } },
        { visited_person_or_dept: { [Op.like]: term } },
        { origin_province: { [Op.like]: term } },
        { origin_district: { [Op.like]: term } },
      ];
    }

    // Tarih Aralığı Filtresi (Opsiyonel)
    if (startDate && endDate) {
      whereClause.entry_time = {
        [Op.between]: [new Date(`${startDate} 00:00:00`), new Date(`${endDate} 23:59:59`)],
      };
    }

    const visitors = await Visitor.findAll({
      where: whereClause,
      order: [["entry_time", "DESC"]],
    });

    res.status(200).json(visitors);
  } catch (error) {
    console.error("Ziyaretçi listesi getirilirken hata:", error);
    res.status(500).json({ message: "Ziyaretçi listesi alınırken bir hata oluştu." });
  }
};

// 2. Yeni Ziyaretçi Kaydı (QR veya Güvenlik Manuel)
export const createVisitor = async (req: Request, res: Response) => {
  try {
    const isStaffSession = hasValidStaffSession(req);
    const validation = validateCreateVisitorInput(req.body, isStaffSession);

    if (!validation.ok) {
      return res.status(400).json({ message: validation.message });
    }

    const {
      fullName,
      company,
      phone,
      visitedPersonOrDept,
      visitPurpose,
      originProvince,
      originDistrict,
      transportMode,
      vehiclePassengerCount,
      licensePlate,
      notes,
      source,
      kvkkApproved,
      companions,
    } = validation.data;

    const hasCompanions = companions.length > 0;
    const groupId = hasCompanions ? crypto.randomUUID() : null;

    // Ana Ziyaretçi (Sürücü veya tekil ziyaretçi)
    const primaryVisitor = await Visitor.create({
      fullName,
      company,
      phone,
      visitedPersonOrDept,
      visitPurpose,
      originProvince,
      originDistrict,
      transportMode,
      vehiclePassengerCount,
      licensePlate,
      entryTime: new Date(),
      isInside: true,
      source,
      notes,
      kvkkApproved,
      groupId: groupId,
      isGroupPrimary: true,
    });

    // Araçla gelen beraberindeki ziyaretçiler
    const createdCompanions = [];
    if (hasCompanions) {
      for (const comp of companions) {
        const compRecord = await Visitor.create({
          fullName: comp.fullName,
          company,
          phone: comp.phone,
          visitedPersonOrDept,
          visitPurpose,
          originProvince,
          originDistrict,
          transportMode,
          vehiclePassengerCount,
          licensePlate,
          entryTime: primaryVisitor.entryTime,
          isInside: true,
          source,
          notes: notes
            ? `${notes} (Araç: ${primaryVisitor.fullName} ile)`
            : `Araç: ${primaryVisitor.fullName} ile`,
          kvkkApproved,
          groupId: groupId,
          isGroupPrimary: false,
        });
        createdCompanions.push(compRecord);
      }
    }

    res.status(201).json({
      primaryVisitor,
      companions: createdCompanions,
      totalCreated: 1 + createdCompanions.length,
    });
  } catch (error) {
    console.error("Ziyaretçi kaydı oluşturulurken hata:", error);
    res.status(500).json({ message: "Ziyaretçi kaydı oluşturulamadı." });
  }
};

// 3. Ziyaretçi Çıkış İşlemi
export const exitVisitor = async (req: Request, res: Response) => {
  try {
    const visitorId = Number(req.params.id);
    if (isNaN(visitorId)) {
      return res.status(400).json({ message: "Geçersiz ziyaretçi kimliği." });
    }

    const visitor = await Visitor.findByPk(visitorId);
    if (!visitor) {
      return res.status(404).json({ message: "Ziyaretçi kaydı bulunamadı." });
    }

    const { exitTime, companionIds, exitAllInGroup } = req.body;
    const finalExitTime = exitTime ? new Date(exitTime) : new Date();

    const targetIds: number[] = [visitorId];

    if (exitAllInGroup && visitor.groupId) {
      const groupVisitors = await Visitor.findAll({
        where: {
          groupId: visitor.groupId,
          isInside: true,
        },
        attributes: ["id"],
      });
      groupVisitors.forEach((gv) => {
        if (!targetIds.includes(gv.id)) {
          targetIds.push(gv.id);
        }
      });
    } else if (Array.isArray(companionIds) && companionIds.length > 0) {
      companionIds.forEach((cid: number | string) => {
        const num = Number(cid);
        if (!isNaN(num) && !targetIds.includes(num)) {
          targetIds.push(num);
        }
      });
    }

    await Visitor.update(
      {
        exitTime: finalExitTime,
        isInside: false,
      },
      {
        where: {
          id: { [Op.in]: targetIds },
        },
      }
    );

    const updatedVisitor = await Visitor.findByPk(visitorId);
    res.status(200).json({
      visitor: updatedVisitor,
      exitedCount: targetIds.length,
      exitedIds: targetIds,
    });
  } catch (error) {
    console.error("Ziyaretçi çıkış işlemi hatası:", error);
    res.status(500).json({ message: "Çıkış işlemi gerçekleştirilemedi." });
  }
};
