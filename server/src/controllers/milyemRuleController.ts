import { Request, Response } from "express";
import { MilyemMaterialRule } from "../models";
import { INITIAL_MILYEM_MATERIAL_RULES } from "../data/milyemInitialRules";
import type { MilyemRuleType } from "../models/MilyemMaterialRule";

const getActorName = (req: Request): string => {
  const user = req.user;
  if (!user) return "Sistem";
  const full = `${user.name || ""} ${user.surname || ""}`.trim();
  return full || user.id_dec || "Kullanıcı";
};

const serializeRule = (row: MilyemMaterialRule) => ({
  id: String(row.id),
  materialNo: row.materialNo,
  materialDescription: row.materialDescription || "",
  ruleType: row.ruleType,
  minLimit: Number(row.minLimit),
  maxLimit: Number(row.maxLimit),
  isActive: Boolean(row.isActive),
  note: row.note || "",
  createdBy: row.createdBy || null,
  updatedBy: row.updatedBy || null,
  updatedAt: row.updatedAt ? row.updatedAt.toISOString() : new Date().toISOString(),
});

/**
 * Sunucu ilk başladığında milyem_material_rules tablosu boşsa
 * SAP MATNR/ZMIN/ZMAX listesindeki başlangıç malzeme sınırlarını ekler.
 */
export const seedInitialMilyemRulesIfEmpty = async (): Promise<void> => {
  try {
    // Varsa eski genel varsayılan (*) kaydını temizle (bu tablo yalnızca malzeme bazlı ZMIN/ZMAX tutar)
    await MilyemMaterialRule.destroy({ where: { materialNo: "*" } });

    const existingCount = await MilyemMaterialRule.count();
    if (existingCount > 0) {
      // Eski -0,3 / +1,5 (bant=1,8) seed kayıtlarını yeni -0,3 / +2,0 (bant=2,3) üst limitine yükselt
      // (Kullanıcı tarafından elle düzenlenmiş kayıtlara dokunmaz)
      const seedMap = new Map(
        INITIAL_MILYEM_MATERIAL_RULES.map((r) => [r.materialNo, r])
      );
      const seedRows = await MilyemMaterialRule.findAll({
        where: {
          createdBy: "Sistem (Seed)",
        },
      });

      let upgradedCount = 0;
      for (const row of seedRows) {
        const target = seedMap.get(row.materialNo);
        if (!target) continue;
        const currentBand = Number((row.maxLimit - row.minLimit).toFixed(4));
        if (
          Math.abs(row.minLimit - target.minLimit) < 0.001 &&
          Math.abs(currentBand - 1.8) < 0.001 &&
          row.maxLimit !== target.maxLimit
        ) {
          await row.update({
            maxLimit: target.maxLimit,
            note: "SAP MATNR/ZMIN/ZMAX tablosu (-0,3 / +2,0 bandına güncellendi).",
          });
          upgradedCount++;
        }
      }
      if (upgradedCount > 0) {
        console.log(
          `[MILYEM] ${upgradedCount} malzeme kuralının üst limiti (ZMAX) +2,0 bandına güncellendi.`
        );
      }
      return;
    }

    // MSSQL ignoreDuplicates seçeneğini desteklemez ve sorgu başına 2100 parametre sınırı vardır;
    // bu nedenle 50'şerli paketler halinde ekliyoruz.
    const CHUNK_SIZE = 50;
    for (let i = 0; i < INITIAL_MILYEM_MATERIAL_RULES.length; i += CHUNK_SIZE) {
      const chunk = INITIAL_MILYEM_MATERIAL_RULES.slice(i, i + CHUNK_SIZE);
      await MilyemMaterialRule.bulkCreate(chunk);
    }

    console.log(
      `[MILYEM] ${INITIAL_MILYEM_MATERIAL_RULES.length} başlangıç malzeme kuralı veritabanına aktarıldı.`
    );
  } catch (error) {
    console.error("[MILYEM] Başlangıç malzeme kuralları eklenirken hata:", error);
  }
};

// GET /api/milyem-rules
export const getAllMilyemRules = async (_req: Request, res: Response) => {
  try {
    const rows = await MilyemMaterialRule.findAll({
      order: [["materialNo", "ASC"]],
    });

    const filtered = rows
      .filter((r) => r.materialNo !== "*")
      .sort((a, b) => a.materialNo.localeCompare(b.materialNo));

    return res.status(200).json({
      success: true,
      data: filtered.map(serializeRule),
    });
  } catch (error) {
    console.error("getAllMilyemRules error:", error);
    return res.status(500).json({
      success: false,
      message: "Malzeme kuralları alınırken bir hata oluştu.",
    });
  }
};

// POST /api/milyem-rules
export const createMilyemRule = async (req: Request, res: Response) => {
  try {
    const {
      materialNo,
      materialDescription,
      ruleType,
      minLimit,
      maxLimit,
      isActive,
      note,
    } = req.body;

    const cleanMaterialNo = String(materialNo || "")
      .trim()
      .toUpperCase();
    const parsedMin = Number(minLimit);
    const parsedMax = Number(maxLimit);
    const validType: MilyemRuleType =
      ruleType === "DIFF" ? "DIFF" : "ABSOLUTE";

    if (!cleanMaterialNo) {
      return res.status(400).json({
        success: false,
        message: "Malzeme kodu (MATNR) zorunludur.",
      });
    }
    if (Number.isNaN(parsedMin) || Number.isNaN(parsedMax)) {
      return res.status(400).json({
        success: false,
        message: "Alt limit (ZMIN) ve üst limit (ZMAX) sayısal olmalıdır.",
      });
    }
    if (parsedMin > parsedMax) {
      return res.status(400).json({
        success: false,
        message: "Alt limit (ZMIN), üst limitten (ZMAX) büyük olamaz.",
      });
    }

    const actor = getActorName(req);
    const existing = await MilyemMaterialRule.findOne({
      where: { materialNo: cleanMaterialNo },
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: `${cleanMaterialNo} için zaten kayıtlı bir tolerans kuralı var. Mevcut kuralı düzenleyebilirsiniz.`,
      });
    }

    const created = await MilyemMaterialRule.create({
      materialNo: cleanMaterialNo,
      materialDescription: materialDescription
        ? String(materialDescription).trim()
        : null,
      ruleType: validType,
      minLimit: parsedMin,
      maxLimit: parsedMax,
      isActive: isActive !== undefined ? Boolean(isActive) : true,
      note: note ? String(note).trim() : null,
      createdBy: actor,
      updatedBy: actor,
    });

    return res.status(201).json({
      success: true,
      message: `${cleanMaterialNo} tolerans kuralı kaydedildi.`,
      data: serializeRule(created),
    });
  } catch (error) {
    console.error("createMilyemRule error:", error);
    return res.status(500).json({
      success: false,
      message: "Malzeme kuralı kaydedilirken bir hata oluştu.",
    });
  }
};

// PUT /api/milyem-rules/:id
export const updateMilyemRule = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Geçersiz kural ID.",
      });
    }

    const rule = await MilyemMaterialRule.findByPk(id);
    if (!rule) {
      return res.status(404).json({
        success: false,
        message: "Kural kaydı bulunamadı.",
      });
    }

    const {
      materialDescription,
      ruleType,
      minLimit,
      maxLimit,
      isActive,
      note,
    } = req.body;

    const parsedMin =
      minLimit !== undefined ? Number(minLimit) : Number(rule.minLimit);
    const parsedMax =
      maxLimit !== undefined ? Number(maxLimit) : Number(rule.maxLimit);

    if (Number.isNaN(parsedMin) || Number.isNaN(parsedMax)) {
      return res.status(400).json({
        success: false,
        message: "Alt limit (ZMIN) ve üst limit (ZMAX) sayısal olmalıdır.",
      });
    }
    if (parsedMin > parsedMax) {
      return res.status(400).json({
        success: false,
        message: "Alt limit (ZMIN), üst limitten (ZMAX) büyük olamaz.",
      });
    }

    const validType: MilyemRuleType =
      rule.materialNo === "*"
        ? "DIFF"
        : ruleType === "DIFF" || ruleType === "ABSOLUTE"
          ? ruleType
          : rule.ruleType;

    await rule.update({
      materialDescription:
        materialDescription !== undefined
          ? String(materialDescription).trim() || null
          : rule.materialDescription,
      ruleType: validType,
      minLimit: parsedMin,
      maxLimit: parsedMax,
      isActive:
        rule.materialNo === "*"
          ? true
          : isActive !== undefined
            ? Boolean(isActive)
            : rule.isActive,
      note: note !== undefined ? String(note).trim() || null : rule.note,
      updatedBy: getActorName(req),
    });

    return res.status(200).json({
      success: true,
      message: `${rule.materialNo} kuralı güncellendi.`,
      data: serializeRule(rule),
    });
  } catch (error) {
    console.error("updateMilyemRule error:", error);
    return res.status(500).json({
      success: false,
      message: "Malzeme kuralı güncellenirken bir hata oluştu.",
    });
  }
};

// PATCH /api/milyem-rules/:id/toggle
export const toggleMilyemRuleActive = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ success: false, message: "Geçersiz ID." });
    }

    const rule = await MilyemMaterialRule.findByPk(id);
    if (!rule) {
      return res.status(404).json({ success: false, message: "Kural bulunamadı." });
    }
    if (rule.materialNo === "*") {
      return res.status(400).json({
        success: false,
        message: "Genel varsayılan kural pasife alınamaz.",
      });
    }

    const nextActive =
      req.body.isActive !== undefined ? Boolean(req.body.isActive) : !rule.isActive;

    await rule.update({
      isActive: nextActive,
      updatedBy: getActorName(req),
    });

    return res.status(200).json({
      success: true,
      data: serializeRule(rule),
    });
  } catch (error) {
    console.error("toggleMilyemRuleActive error:", error);
    return res.status(500).json({
      success: false,
      message: "Kural durumu değiştirilirken hata oluştu.",
    });
  }
};

// DELETE /api/milyem-rules/:id
export const deleteMilyemRule = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ success: false, message: "Geçersiz ID." });
    }

    const rule = await MilyemMaterialRule.findByPk(id);
    if (!rule) {
      return res.status(404).json({ success: false, message: "Kural bulunamadı." });
    }
    if (rule.materialNo === "*") {
      return res.status(400).json({
        success: false,
        message: "Genel varsayılan kural silinemez.",
      });
    }

    const code = rule.materialNo;
    await rule.destroy();

    return res.status(200).json({
      success: true,
      message: `${code} kuralı silindi.`,
    });
  } catch (error) {
    console.error("deleteMilyemRule error:", error);
    return res.status(500).json({
      success: false,
      message: "Kural silinirken hata oluştu.",
    });
  }
};

// POST /api/milyem-rules/bulk-import
export const bulkUpsertMilyemRules = async (req: Request, res: Response) => {
  try {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    if (items.length === 0) {
      return res.status(400).json({
        success: false,
        message: "İçe aktarılacak en az bir malzeme kuralı gönderilmelidir.",
      });
    }

    const actor = getActorName(req);
    let inserted = 0;
    let updated = 0;
    let skipped = 0;

    for (const raw of items) {
      const materialNo = String(raw.materialNo || raw.MATNR || "")
        .trim()
        .toUpperCase();
      const minLimit = Number(raw.minLimit ?? raw.ZMIN);
      const maxLimit = Number(raw.maxLimit ?? raw.ZMAX);
      const ruleType: MilyemRuleType =
        raw.ruleType === "DIFF" ? "DIFF" : "ABSOLUTE";

      if (
        !materialNo ||
        materialNo === "*" ||
        Number.isNaN(minLimit) ||
        Number.isNaN(maxLimit) ||
        minLimit > maxLimit
      ) {
        skipped++;
        continue;
      }

      const existing = await MilyemMaterialRule.findOne({
        where: { materialNo },
      });

      if (existing) {
        await existing.update({
          ruleType,
          minLimit,
          maxLimit,
          materialDescription:
            raw.materialDescription !== undefined
              ? String(raw.materialDescription).trim() || null
              : existing.materialDescription,
          note:
            raw.note !== undefined
              ? String(raw.note).trim() || null
              : existing.note,
          isActive: true,
          updatedBy: actor,
        });
        updated++;
      } else {
        await MilyemMaterialRule.create({
          materialNo,
          materialDescription: raw.materialDescription
            ? String(raw.materialDescription).trim()
            : null,
          ruleType,
          minLimit,
          maxLimit,
          isActive: true,
          note: raw.note
            ? String(raw.note).trim()
            : "Excel'den toplu aktarıldı.",
          createdBy: actor,
          updatedBy: actor,
        });
        inserted++;
      }
    }

    return res.status(200).json({
      success: true,
      message: `Toplu aktarım tamamlandı: ${inserted} yeni eklendi, ${updated} güncellendi${skipped > 0 ? `, ${skipped} satır atlandı` : ""}.`,
      stats: { inserted, updated, skipped },
    });
  } catch (error) {
    console.error("bulkUpsertMilyemRules error:", error);
    return res.status(500).json({
      success: false,
      message: "Toplu kural aktarımı sırasında bir hata oluştu.",
    });
  }
};
