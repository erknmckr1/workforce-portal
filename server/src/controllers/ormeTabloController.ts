import { Request, Response } from "express";
import { Op, QueryTypes } from "sequelize";
import sequelize from "../config/database";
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

interface SapAcikSiparisRaw {
  SiparisNo: string;
  Isyeri: string;
  Mip: string;
  IsyeriAdi: string | null;
  Malzeme: string | null;
  MalzemeTanimi: string | null;
  MusteriSiparis: string | null;
  Kalem: string | null;
  Musteri: string | null;
  YaratmaTarihi: string | Date | null;
  PlanBaslama: string | Date | null;
  PlanBitis: string | Date | null;
  Hedef: number;
  Teslim: number;
  Kalan: number | null;
  IsyeriBakiye: number;
  BakiyeOrani: number | null;
  Birim: string | null;
  DoluIsyerleri: string | null;
  Aktif: boolean | number;
  IlkAktarim: string | Date | null;
  SonAktarim: string | Date | null;
}

function extractBaseKod(malzeme: string | null | undefined): string {
  if (!malzeme) return "";
  const trimmed = String(malzeme).trim().toUpperCase();
  if (!trimmed) return "";
  const dashIdx = trimmed.indexOf("-");
  if (dashIdx > 0) return trimmed.slice(0, dashIdx);
  return trimmed.slice(0, 8);
}

// GET /api/orme-tablo/workload
// MDSSAP.dbo.SAP_AcikSiparis (Aktif=1) kayıtlarını dbo.orme_tablo ile eşleştirerek canlı işyükü döner
export const getOrmeWorkload = async (req: Request, res: Response) => {
  try {
    const includePassive = req.query.includePassive === "true";

    const [sapRows, ormeRows] = await Promise.all([
      sequelize.query<SapAcikSiparisRaw>(
        `
        SELECT
          SiparisNo,
          Isyeri,
          Mip,
          IsyeriAdi,
          Malzeme,
          MalzemeTanimi,
          MusteriSiparis,
          Kalem,
          Musteri,
          YaratmaTarihi,
          PlanBaslama,
          PlanBitis,
          Hedef,
          Teslim,
          Kalan,
          IsyeriBakiye,
          BakiyeOrani,
          Birim,
          DoluIsyerleri,
          Aktif,
          IlkAktarim,
          SonAktarim
        FROM MDSSAP.dbo.SAP_AcikSiparis
        ${includePassive ? "" : "WHERE Aktif = 1"}
        ORDER BY Hedef DESC, PlanBitis ASC
        `,
        { type: QueryTypes.SELECT }
      ),
      OrmeTablo.findAll({
        where: { isActive: true },
        raw: true,
      }),
    ]);

    const byKod = new Map<string, (typeof ormeRows)[number]>();
    // 347 fiziksel makine kataloğu (boş / dolu makine şeması için)
    const machineMap = new Map<
      string,
      {
        machineNo: string;
        isyeriSet: Set<string>;
        personelSet: Set<string>;
        setSummarySet: Set<string>;
        groupMachinesSet: Set<string>;
        totalDefinedYz: number;
        isMultiMachineGroup: boolean;
      }
    >();

    for (const row of ormeRows) {
      if (row.kod) {
        byKod.set(String(row.kod).trim().toUpperCase(), row);
      }

      if (row.makineNo) {
        const parts = String(row.makineNo)
          .split(/[-,/]+/)
          .map((p) => p.trim())
          .filter(Boolean);
        const isMulti = parts.length > 1;

        for (const m of parts) {
          let entry = machineMap.get(m);
          if (!entry) {
            entry = {
              machineNo: m,
              isyeriSet: new Set<string>(),
              personelSet: new Set<string>(),
              setSummarySet: new Set<string>(),
              groupMachinesSet: new Set<string>(),
              totalDefinedYz: 0,
              isMultiMachineGroup: false,
            };
            machineMap.set(m, entry);
          }
          entry.totalDefinedYz += 1;
          if (row.isyeriNo) entry.isyeriSet.add(String(row.isyeriNo).trim());
          if (row.personel) entry.personelSet.add(String(row.personel).trim());
          if (row.yeniSetAciklama && entry.setSummarySet.size < 6) {
            entry.setSummarySet.add(String(row.yeniSetAciklama).trim());
          }
          if (isMulti) {
            entry.isMultiMachineGroup = true;
            for (const gm of parts) entry.groupMachinesSet.add(gm);
          }
        }
      }
    }

    const machinesCatalog = Array.from(machineMap.values())
      .map((m) => ({
        machineNo: m.machineNo,
        isyeriNos: Array.from(m.isyeriSet).sort((a, b) => a.localeCompare(b, "tr")),
        personels: Array.from(m.personelSet).sort((a, b) => a.localeCompare(b, "tr")),
        setSummaries: Array.from(m.setSummarySet),
        totalDefinedYz: m.totalDefinedYz,
        isMultiMachineGroup: m.isMultiMachineGroup,
        groupMachines: Array.from(m.groupMachinesSet).sort(
          (a, b) => Number(a) - Number(b) || a.localeCompare(b, "tr")
        ),
      }))
      .sort((a, b) => {
        const na = Number(a.machineNo);
        const nb = Number(b.machineNo);
        if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
        return a.machineNo.localeCompare(b.machineNo, "tr");
      });

    let lastSyncAt: string | null = null;
    let lastSyncTs = 0;

    const orders = sapRows.map((s) => {
      const malzeme = s.Malzeme ? String(s.Malzeme).trim() : "";
      const baseKod = extractBaseKod(malzeme);
      const match =
        byKod.get(baseKod) ||
        byKod.get(malzeme.slice(0, 8).toUpperCase()) ||
        null;

      if (s.SonAktarim) {
        const dt = new Date(s.SonAktarim);
        if (!Number.isNaN(dt.getTime()) && dt.getTime() > lastSyncTs) {
          lastSyncTs = dt.getTime();
          lastSyncAt = dt.toISOString();
        }
      }

      const hedef = Number(s.Hedef) || 0;
      const teslim = Number(s.Teslim) || 0;
      const kalan = s.Kalan !== null && s.Kalan !== undefined ? Number(s.Kalan) : Math.max(hedef - teslim, 0);
      const isyeriBakiye = Number(s.IsyeriBakiye) || 0;
      const bakiyeOrani =
        s.BakiyeOrani !== null && s.BakiyeOrani !== undefined
          ? Number(s.BakiyeOrani)
          : null;
      const ormeSuresi =
        match && match.ormeSuresiDk1000gr !== null && match.ormeSuresiDk1000gr !== undefined
          ? Number(match.ormeSuresiDk1000gr)
          : null;

      return {
        siparisNo: String(s.SiparisNo || "").trim(),
        sapIsyeri: String(s.Isyeri || "").trim(),
        sapIsyeriAdi: s.IsyeriAdi ? String(s.IsyeriAdi).trim() : "",
        mip: String(s.Mip || "").trim(),
        malzeme,
        baseKod,
        malzemeTanimi: s.MalzemeTanimi ? String(s.MalzemeTanimi).trim() : "",
        musteriSiparis: s.MusteriSiparis ? String(s.MusteriSiparis).trim() : "",
        kalem: s.Kalem ? String(s.Kalem).trim() : "",
        musteri: s.Musteri ? String(s.Musteri).trim() : "",
        yaratmaTarihi: s.YaratmaTarihi,
        planBaslama: s.PlanBaslama,
        planBitis: s.PlanBitis,
        hedef,
        teslim,
        kalan,
        isyeriBakiye,
        bakiyeOrani,
        birim: s.Birim ? String(s.Birim).trim() : "GR",
        doluIsyerleri: s.DoluIsyerleri ? String(s.DoluIsyerleri).trim() : "",
        aktif: Boolean(s.Aktif),
        sonAktarim: s.SonAktarim,
        // orme_tablo eşleşmesi
        matched: Boolean(match && match.isyeriNo),
        ormeIsyeriNo: match?.isyeriNo ? String(match.isyeriNo).trim() : null,
        makineNo: match?.makineNo ? String(match.makineNo).trim() : null,
        yeniSetNo:
          match && match.yeniSetNo !== null && match.yeniSetNo !== undefined
            ? Number(match.yeniSetNo)
            : null,
        yeniSetAciklama: match?.yeniSetAciklama
          ? String(match.yeniSetAciklama).trim()
          : null,
        personel: match?.personel ? String(match.personel).trim() : null,
        grupAdi: match?.grupAdi ? String(match.grupAdi).trim() : null,
        ormeSuresiDk1000gr: ormeSuresi,
      };
    });

    return res.json({
      lastSyncAt,
      totalCount: orders.length,
      orders,
      machinesCatalog,
    });
  } catch (error) {
    console.error("getOrmeWorkload Hatası:", error);
    return res
      .status(500)
      .json({ message: "SAP açık sipariş iş yükü verisi yüklenemedi." });
  }
};
