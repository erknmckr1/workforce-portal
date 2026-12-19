import { Request, Response } from "express";
import { Op } from "sequelize";
import OrmeTablo from "../models/OrmeTablo";

function getActorLabel(req: Request): string {
  const u = req.user;
  if (!u) return "system";
  const full = `${u.name || ""} ${u.surname || ""}`.trim();
  return full || String(u.id_dec || "system");
}

function normalizeStr(val: unknown): string | null {
  if (val === undefined || val === null) return null;
  const s = String(val).trim();
  return s.length > 0 ? s : null;
}

function normalizeInt(val: unknown): number | null {
  if (val === undefined || val === null || String(val).trim() === "") return null;
  const n = parseInt(String(val).trim(), 10);
  return Number.isFinite(n) ? n : null;
}

function normalizeDecimal(val: unknown): number | null {
  if (val === undefined || val === null || String(val).trim() === "") return null;
  const n = parseFloat(String(val).trim().replace(",", "."));
  return Number.isFinite(n) ? Number(n.toFixed(4)) : null;
}

// GET /api/orme-tablo
export const getAllOrmeTablo = async (req: Request, res: Response) => {
  try {
    const { isyeriNo, personel, grupAdi, activeOnly } = req.query;
    const where: Record<string, unknown> = {};

    if (isyeriNo && String(isyeriNo).trim()) {
      where.isyeriNo = String(isyeriNo).trim();
    }
    if (personel && String(personel).trim()) {
      where.personel = String(personel).trim();
    }
    if (grupAdi && String(grupAdi).trim()) {
      where.grupAdi = String(grupAdi).trim();
    }
    if (activeOnly === "true") {
      where.isActive = true;
    }

    const rows = await OrmeTablo.findAll({
      where,
      order: [
        ["isyeri_no", "ASC"],
        ["yeni_set_no", "ASC"],
        ["kod", "ASC"],
      ],
    });

    return res.json({ data: rows });
  } catch (error) {
    console.error("getAllOrmeTablo Hatası:", error);
    return res
      .status(500)
      .json({ message: "Örme tablo kayıtları yüklenemedi." });
  }
};

// POST /api/orme-tablo
export const createOrmeTabloRow = async (req: Request, res: Response) => {
  try {
    const kod = normalizeStr(req.body.kod)?.toUpperCase();
    if (!kod) {
      return res.status(400).json({ message: "Malzeme KODU zorunludur." });
    }

    const existing = await OrmeTablo.findOne({ where: { kod } });
    if (existing) {
      return res
        .status(409)
        .json({ message: `"${kod}" kodu zaten tabloda mevcut.` });
    }

    const actor = getActorLabel(req);
    const created = await OrmeTablo.create({
      kod,
      malzemeAciklamasi: normalizeStr(req.body.malzemeAciklamasi),
      eskiKod: normalizeStr(req.body.eskiKod),
      isyeriNo: normalizeStr(req.body.isyeriNo)?.toUpperCase() || null,
      makineNo: normalizeStr(req.body.makineNo),
      yeniSetNo: normalizeInt(req.body.yeniSetNo),
      yeniSetAciklama: normalizeStr(req.body.yeniSetAciklama),
      personel: normalizeStr(req.body.personel),
      ormeSuresiDk1000gr: normalizeDecimal(req.body.ormeSuresiDk1000gr),
      grupAdi: normalizeStr(req.body.grupAdi),
      isActive: req.body.isActive !== undefined ? Boolean(req.body.isActive) : true,
      note: normalizeStr(req.body.note),
      createdBy: actor,
      updatedBy: actor,
    });

    return res.status(201).json({
      message: "Kayıt başarıyla eklendi.",
      data: created,
    });
  } catch (error) {
    console.error("createOrmeTabloRow Hatası:", error);
    return res.status(500).json({ message: "Kayıt eklenirken hata oluştu." });
  }
};

// PUT /api/orme-tablo/:id
export const updateOrmeTabloRow = async (req: Request, res: Response) => {
  try {
    const id = parseInt(String(req.params.id), 10);
    if (!Number.isFinite(id)) {
      return res.status(400).json({ message: "Geçersiz kayıt ID." });
    }

    const record = await OrmeTablo.findByPk(id);
    if (!record) {
      return res.status(404).json({ message: "Kayıt bulunamadı." });
    }

    const nextKod = normalizeStr(req.body.kod)?.toUpperCase();
    if (!nextKod) {
      return res.status(400).json({ message: "Malzeme KODU zorunludur." });
    }

    if (nextKod !== record.kod) {
      const dup = await OrmeTablo.findOne({
        where: { kod: nextKod, id: { [Op.ne]: id } },
      });
      if (dup) {
        return res
          .status(409)
          .json({ message: `"${nextKod}" kodu başka bir kayıtta kullanılıyor.` });
      }
    }

    const actor = getActorLabel(req);
    await record.update({
      kod: nextKod,
      malzemeAciklamasi: normalizeStr(req.body.malzemeAciklamasi),
      eskiKod: normalizeStr(req.body.eskiKod),
      isyeriNo: normalizeStr(req.body.isyeriNo)?.toUpperCase() || null,
      makineNo: normalizeStr(req.body.makineNo),
      yeniSetNo: normalizeInt(req.body.yeniSetNo),
      yeniSetAciklama: normalizeStr(req.body.yeniSetAciklama),
      personel: normalizeStr(req.body.personel),
      ormeSuresiDk1000gr: normalizeDecimal(req.body.ormeSuresiDk1000gr),
      grupAdi: normalizeStr(req.body.grupAdi),
      isActive:
        req.body.isActive !== undefined
          ? Boolean(req.body.isActive)
          : record.isActive,
      note: normalizeStr(req.body.note),
      updatedBy: actor,
    });

    return res.json({
      message: "Kayıt güncellendi.",
      data: record,
    });
  } catch (error) {
    console.error("updateOrmeTabloRow Hatası:", error);
    return res.status(500).json({ message: "Kayıt güncellenemedi." });
  }
};

// PATCH /api/orme-tablo/bulk-workcenter
// Bir İşyeri No'ya bağlı tüm kayıtlarda makineNo, personel veya grupAdi toplu güncelleme
export const bulkUpdateWorkcenter = async (req: Request, res: Response) => {
  try {
    const isyeriNo = normalizeStr(req.body.isyeriNo)?.toUpperCase();
    if (!isyeriNo) {
      return res.status(400).json({ message: "İşyeri No zorunludur." });
    }

    const updatePayload: Record<string, unknown> = {
      updatedBy: getActorLabel(req),
    };

    if (req.body.makineNo !== undefined) {
      updatePayload.makineNo = normalizeStr(req.body.makineNo);
    }
    if (req.body.personel !== undefined) {
      updatePayload.personel = normalizeStr(req.body.personel);
    }
    if (req.body.grupAdi !== undefined) {
      updatePayload.grupAdi = normalizeStr(req.body.grupAdi);
    }

    const [affectedCount] = await OrmeTablo.update(updatePayload, {
      where: { isyeriNo },
    });

    return res.json({
      message: `${isyeriNo} işyerindeki ${affectedCount} kayıt güncellendi.`,
      affectedCount,
    });
  } catch (error) {
    console.error("bulkUpdateWorkcenter Hatası:", error);
    return res
      .status(500)
      .json({ message: "İşyeri toplu güncelleme sırasında hata oluştu." });
  }
};

// DELETE /api/orme-tablo/:id
export const deleteOrmeTabloRow = async (req: Request, res: Response) => {
  try {
    const id = parseInt(String(req.params.id), 10);
    if (!Number.isFinite(id)) {
      return res.status(400).json({ message: "Geçersiz kayıt ID." });
    }

    const record = await OrmeTablo.findByPk(id);
    if (!record) {
      return res.status(404).json({ message: "Kayıt bulunamadı." });
    }

    await record.destroy();
    return res.json({ message: `"${record.kod}" kaydı silindi.` });
  } catch (error) {
    console.error("deleteOrmeTabloRow Hatası:", error);
    return res.status(500).json({ message: "Kayıt silinemedi." });
  }
};
