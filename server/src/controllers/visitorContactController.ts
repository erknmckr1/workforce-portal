import { Request, Response } from "express";
import { VisitorContact, Operator, Section, Department, JobTitle, Role, PhoneDirectory } from "../models";
import { Op } from "sequelize";

// Türkçe karakter ve boşluk içeren daha okunaklı bölüm adını tercih eder (örn. "Üretim" > "Uretim")
const readabilityScore = (name: string): number => {
  let score = 0;
  if (/[çğıİöşüÇĞÖŞÜ]/.test(name)) score += 3;
  if (/\s/.test(name)) score += 2;
  return score;
};

const pickReadableDeptName = (existing: string, candidate: string): string => {
  return readabilityScore(candidate) > readabilityScore(existing) ? candidate : existing;
};

// Bir bölümde aktif kayıt olup hiç varsayılan kalmadıysa ilk aktif kaydı varsayılan yapar
const ensureDepartmentHasDefault = async (deptName: string): Promise<void> => {
  const existingActiveDefault = await VisitorContact.findOne({
    where: { departmentName: deptName, isActive: true, isDefault: true },
  });
  if (existingActiveDefault) return;

  const firstActive = await VisitorContact.findOne({
    where: { departmentName: deptName, isActive: true },
    order: [
      ["sortOrder", "ASC"],
      ["fullName", "ASC"],
    ],
  });
  if (firstActive) {
    await firstActive.update({ isDefault: true });
  }
};

/**
 * 1. Tüm Ziyaretçi İletişim Kişilerini Getir (Ayarlar Ekranı İçin)
 * GET /api/visitor-contacts
 */
export const getAllContacts = async (req: Request, res: Response): Promise<Response> => {
  try {
    const contacts = await VisitorContact.findAll({
      order: [
        ["departmentName", "ASC"],
        ["isDefault", "DESC"],
        ["sortOrder", "ASC"],
        ["fullName", "ASC"],
      ],
    });

    // Benzersiz departman listesi
    const departments = Array.from(
      new Set(contacts.map((c) => c.departmentName))
    ).sort((a, b) => a.localeCompare(b, "tr"));

    return res.status(200).json({
      success: true,
      contacts,
      departments,
      totalCount: contacts.length,
    });
  } catch (error: unknown) {
    console.error("getAllContacts Hatası:", error);
    const msg = error instanceof Error ? error.message : "Görüşülecek kişiler yüklenemedi.";
    return res.status(500).json({ success: false, message: msg });
  }
};

/**
 * 2. Ziyaretçi Formları İçin Aktif Kişileri Getir (Public / Güvenlik Formu İçin)
 * GET /api/visitor-contacts/active
 */
export const getActiveContacts = async (req: Request, res: Response): Promise<Response> => {
  try {
    const contacts = await VisitorContact.findAll({
      where: { isActive: true },
      attributes: [
        "id",
        "departmentName",
        "fullName",
        "title",
        "phoneExtension",
        "isDefault",
        "sortOrder",
      ],
      order: [
        ["departmentName", "ASC"],
        ["isDefault", "DESC"],
        ["sortOrder", "ASC"],
        ["fullName", "ASC"],
      ],
    });

    // Departman listesi
    const departments = Array.from(
      new Set(contacts.map((c) => c.departmentName))
    ).sort((a, b) => a.localeCompare(b, "tr"));

    // Departman bazlı varsayılan kişi haritası
    const defaultByDepartment: Record<string, string> = {};
    for (const c of contacts) {
      if (c.isDefault && !defaultByDepartment[c.departmentName]) {
        defaultByDepartment[c.departmentName] = c.fullName;
      }
    }

    return res.status(200).json({
      success: true,
      contacts,
      departments,
      defaultByDepartment,
    });
  } catch (error: unknown) {
    console.error("getActiveContacts Hatası:", error);
    const msg = error instanceof Error ? error.message : "Aktif kişiler yüklenemedi.";
    return res.status(500).json({ success: false, message: msg });
  }
};

/**
 * 3. Yeni Ziyaretçi Muhatabı Ekle
 * POST /api/visitor-contacts
 */
export const createContact = async (req: Request, res: Response): Promise<Response> => {
  try {
    const {
      departmentName,
      fullName,
      title,
      phoneExtension,
      email,
      isDefault = false,
      isActive = true,
      sortOrder = 0,
    } = req.body;

    if (!departmentName || !departmentName.trim()) {
      return res.status(400).json({ success: false, message: "Lütfen Bölüm / Departman adını belirtiniz." });
    }

    if (!fullName || !fullName.trim()) {
      return res.status(400).json({ success: false, message: "Lütfen Görüşülecek Kişi Ad ve Soyadını belirtiniz." });
    }

    const rawDept = departmentName.trim();
    const trimmedName = fullName.trim();
    const normDept = normalizeText(rawDept);
    const normName = normalizeText(trimmedName);

    // Aynı bölüm farklı yazımla (örn. "Üretim" vs "Uretim") zaten tanımlıysa mevcut kanonik bölüm adına hizala
    const allExisting = await VisitorContact.findAll({
      attributes: ["id", "departmentName", "fullName"],
    });
    const matchedDeptRow = allExisting.find((c) => normalizeText(c.departmentName) === normDept);
    const trimmedDept = matchedDeptRow ? matchedDeptRow.departmentName : rawDept;

    // Aynı departmanda bu kişi zaten var mı? (normalize karşılaştırma)
    const duplicate = allExisting.find(
      (c) => normalizeText(c.departmentName) === normDept && normalizeText(c.fullName) === normName
    );

    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: `"${trimmedName}" zaten "${trimmedDept}" bölümünde tanımlı.`,
      });
    }

    const effectiveActive = Boolean(isActive);
    const activeCountInDept = await VisitorContact.count({
      where: { departmentName: trimmedDept, isActive: true },
    });
    // Pasif kişi varsayılan olamaz; aktif ve bölümdeki ilk aktif kişiyse otomatik varsayılan olur
    const shouldBeDefault = effectiveActive && (Boolean(isDefault) || activeCountInDept === 0);

    if (shouldBeDefault) {
      // O departmandaki diğer kişilerin varsayılan durumunu kaldır
      await VisitorContact.update(
        { isDefault: false },
        { where: { departmentName: trimmedDept } }
      );
    }

    const contact = await VisitorContact.create({
      departmentName: trimmedDept,
      fullName: trimmedName,
      title: title?.trim() || null,
      phoneExtension: phoneExtension?.trim() || null,
      email: email?.trim() || null,
      isDefault: shouldBeDefault,
      isActive: effectiveActive,
      sortOrder: Number(sortOrder) || 0,
    });

    return res.status(201).json({
      success: true,
      message: `"${contact.fullName}" başarıyla eklendi.`,
      contact,
    });
  } catch (error: unknown) {
    console.error("createContact Hatası:", error);
    const msg = error instanceof Error ? error.message : "Kişi eklenemedi.";
    return res.status(500).json({ success: false, message: msg });
  }
};

/**
 * 4. Ziyaretçi Muhatabını Güncelle
 * PUT /api/visitor-contacts/:id
 */
export const updateContact = async (req: Request, res: Response): Promise<Response> => {
  try {
    const { id } = req.params;
    const {
      departmentName,
      fullName,
      title,
      phoneExtension,
      email,
      isDefault,
      isActive,
      sortOrder,
    } = req.body;

    const contact = await VisitorContact.findByPk(Number(id));
    if (!contact) {
      return res.status(404).json({ success: false, message: "Kayıt bulunamadı." });
    }

    const oldDept = contact.departmentName;
    const rawTargetDept = departmentName !== undefined ? departmentName.trim() : oldDept;
    const nextFullName = fullName !== undefined ? fullName.trim() : contact.fullName;

    if (!rawTargetDept) {
      return res.status(400).json({ success: false, message: "Bölüm / Departman adı boş bırakılamaz." });
    }
    if (!nextFullName) {
      return res.status(400).json({ success: false, message: "Görüşülecek kişi adı boş bırakılamaz." });
    }

    const normTargetDept = normalizeText(rawTargetDept);
    const normNextName = normalizeText(nextFullName);

    const otherContacts = await VisitorContact.findAll({
      where: { id: { [Op.ne]: contact.id } },
      attributes: ["id", "departmentName", "fullName"],
    });

    // Farklı bölüm seçildiyse ve aynı normalize bölüm zaten varsa mevcut kanonik ada hizala
    const existingCanonicalDept = otherContacts.find(
      (c) => normalizeText(c.departmentName) === normTargetDept
    );
    const targetDept = existingCanonicalDept ? existingCanonicalDept.departmentName : rawTargetDept;

    // Mükerrer kayıt kontrolü (aynı bölüm + aynı kişi)
    const duplicate = otherContacts.find(
      (c) => normalizeText(c.departmentName) === normTargetDept && normalizeText(c.fullName) === normNextName
    );
    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: `"${nextFullName}" zaten "${targetDept}" bölümünde tanımlı.`,
      });
    }

    const nextActive = isActive !== undefined ? Boolean(isActive) : contact.isActive;
    // Pasif yapılan kayıt varsayılan kalamaz
    const nextDefault = nextActive
      ? (isDefault !== undefined ? Boolean(isDefault) : contact.isDefault)
      : false;

    // Eğer hedef bölümde varsayılan olacaksa diğer kayıtların varsayılanını sıfırla
    if (nextDefault) {
      await VisitorContact.update(
        { isDefault: false },
        {
          where: {
            departmentName: targetDept,
            id: { [Op.ne]: contact.id },
          },
        }
      );
    }

    await contact.update({
      departmentName: targetDept,
      fullName: nextFullName,
      title: title !== undefined ? (title?.trim() || null) : contact.title,
      phoneExtension: phoneExtension !== undefined ? (phoneExtension?.trim() || null) : contact.phoneExtension,
      email: email !== undefined ? (email?.trim() || null) : contact.email,
      isDefault: nextDefault,
      isActive: nextActive,
      sortOrder: sortOrder !== undefined ? Number(sortOrder) : contact.sortOrder,
    });

    // Eski bölüm (değiştiyse) ve hedef bölümde aktif kayıt varsa varsayılan eksikliğini otomatik tamamla
    if (oldDept !== targetDept) {
      await ensureDepartmentHasDefault(oldDept);
    }
    await ensureDepartmentHasDefault(targetDept);
    await contact.reload();

    return res.status(200).json({
      success: true,
      message: "Bilgiler başarıyla güncellendi.",
      contact,
    });
  } catch (error: unknown) {
    console.error("updateContact Hatası:", error);
    const msg = error instanceof Error ? error.message : "Güncelleme yapılamadı.";
    return res.status(500).json({ success: false, message: msg });
  }
};

/**
 * 5. Tek Tıkla Bu Kişiyi Departmanın Varsayılanı Yap
 * PATCH /api/visitor-contacts/:id/set-default
 */
export const setDefaultContact = async (req: Request, res: Response): Promise<Response> => {
  try {
    const { id } = req.params;
    const contact = await VisitorContact.findByPk(Number(id));
    if (!contact) {
      return res.status(404).json({ success: false, message: "Kayıt bulunamadı." });
    }

    // Aynı departmandaki herkesi default=false yap
    await VisitorContact.update(
      { isDefault: false },
      { where: { departmentName: contact.departmentName } }
    );

    // Bu kişiyi default=true yap
    await contact.update({ isDefault: true, isActive: true });

    return res.status(200).json({
      success: true,
      message: `"${contact.fullName}", ${contact.departmentName} bölümü için varsayılan muhatap olarak belirlendi.`,
      contact,
    });
  } catch (error: unknown) {
    console.error("setDefaultContact Hatası:", error);
    const msg = error instanceof Error ? error.message : "Varsayılan kişi ayarlanamadı.";
    return res.status(500).json({ success: false, message: msg });
  }
};

/**
 * 6. Ziyaretçi Muhatabını Sil
 * DELETE /api/visitor-contacts/:id
 */
export const deleteContact = async (req: Request, res: Response): Promise<Response> => {
  try {
    const { id } = req.params;
    const contact = await VisitorContact.findByPk(Number(id));
    if (!contact) {
      return res.status(404).json({ success: false, message: "Kayıt bulunamadı." });
    }

    const wasDefault = contact.isDefault;
    const dept = contact.departmentName;

    await contact.destroy();

    // Eğer silinen kişi varsayılan idiyse ve departmanda aktif başka kişi kaldıysa ilk aktif kişiyi default yap
    if (wasDefault) {
      await ensureDepartmentHasDefault(dept);
    }

    return res.status(200).json({
      success: true,
      message: `"${contact.fullName}" başarıyla silindi.`,
    });
  } catch (error: unknown) {
    console.error("deleteContact Hatası:", error);
    const msg = error instanceof Error ? error.message : "Kayıt silinemedi.";
    return res.status(500).json({ success: false, message: msg });
  }
};

function normalizeText(str: string): string {
  if (!str) return "";
  return str
    .replace(/\(.*?\)/g, "") // Parantez içindeki (mobil), (masa) vb. sil
    .replace(/İ/g, "i").replace(/I/g, "ı").replace(/ı/g, "i")
    .replace(/ğ/g, "g").replace(/Ğ/g, "g")
    .replace(/ü/g, "u").replace(/Ü/g, "u")
    .replace(/ş/g, "s").replace(/Ş/g, "s")
    .replace(/ö/g, "o").replace(/Ö/g, "o")
    .replace(/ç/g, "c").replace(/Ç/g, "c")
    .toLowerCase()
    .replace(/\s+/g, "") // Boşlukları temizle (Satın Alma === Satınalma)
    .trim();
}

function cleanPersonName(rawName: string): string {
  if (!rawName) return "";
  const withoutParens = rawName.replace(/\(.*?\)/g, "").trim();
  return withoutParens
    .split(/\s+/)
    .map((word) => {
      const lower = word.toLocaleLowerCase("tr-TR");
      return lower.charAt(0).toLocaleUpperCase("tr-TR") + lower.slice(1);
    })
    .join(" ");
}

/**
 * 7. Şirket Personeli & Bölüm Listesi Önerisi (Ayarlar Ekranında Hızlı Seçim İçin)
 * GET /api/visitor-contacts/suggestions
 */
export const getSuggestions = async (req: Request, res: Response): Promise<Response> => {
  try {
    // 1. Mevcut Sections listesi
    const sections = await Section.findAll({
      where: { is_active: true },
      attributes: ["id", "name"],
      order: [["name", "ASC"]],
    });

    // 2. Telefon Rehberi (Dahili Numaralar)
    const directoryEntries = await PhoneDirectory.findAll({
      attributes: ["name", "number", "department"],
    });

    // Rehberdeki temizlenmiş isimler ve dahili numaralar haritası
    const phoneMap = new Map<string, string>();
    for (const d of directoryEntries) {
      if (d.name && d.number) {
        const norm = normalizeText(d.name);
        if (norm && !phoneMap.has(norm)) {
          phoneMap.set(norm, d.number.trim());
        }
      }
    }

    // 3. Mevcut Operator listesi (Ad, Soyad, Bölüm, Unvan/Rol)
    const operators = await Operator.findAll({
      where: { is_active: 1 },
      attributes: ["id_dec", "name", "surname"],
      include: [
        { model: Section, attributes: ["id", "name"] },
        { model: Department, attributes: ["id", "name"] },
        { model: JobTitle, attributes: ["id", "name"], required: false },
        { model: Role, attributes: ["id", "name"], required: false },
      ],
      order: [
        ["name", "ASC"],
        ["surname", "ASC"],
      ],
      limit: 1000,
    });

    const staff: Array<{
      id: string;
      fullName: string;
      sectionName: string | null;
      departmentName: string | null;
      phoneExtension: string | null;
      title: string | null;
    }> = [];

    const addedNormNames = new Set<string>();

    for (const op of operators as any[]) {
      const fName = `${op.name} ${op.surname}`.trim();
      const norm = normalizeText(fName);
      const phoneExt = phoneMap.get(norm) || null;
      const roleName = op.Role?.name && op.Role.name !== "Personel" ? op.Role.name : null;
      const jobTitle = op.JobTitle?.name || roleName || null;
      addedNormNames.add(norm);

      staff.push({
        id: op.id_dec,
        fullName: fName,
        sectionName: op.Section?.name || null,
        departmentName: op.Department?.name || null,
        phoneExtension: phoneExt,
        title: jobTitle,
      });
    }

    // 4. Dahili rehberdeki kişileri de staff listesine ekle (zaten dahili numarası hazır!)
    for (const d of directoryEntries) {
      const rawName = d.name?.trim();
      if (!rawName) continue;

      const norm = normalizeText(rawName);
      if (!norm || addedNormNames.has(norm)) {
        // Zaten eklendiyse ve dahili no atanmamışsa güncelle
        if (norm && d.number) {
          const existing = staff.find((s) => normalizeText(s.fullName) === norm);
          if (existing && !existing.phoneExtension) {
            existing.phoneExtension = d.number.trim();
          }
        }
        continue;
      }

      addedNormNames.add(norm);
      const cleaned = cleanPersonName(rawName);
      const deptName = d.department ? cleanPersonName(d.department) : null;

      staff.push({
        id: `phone_${d.number || Math.random()}`,
        fullName: cleaned,
        sectionName: deptName,
        departmentName: deptName,
        phoneExtension: d.number ? d.number.trim() : null,
        title: null,
      });
    }

    // Departman isimleri listesi — normalize ederek tekilleştir (örn. "Üretim" vs "Uretim" çakışmasını önle)
    const sectionMapByNorm = new Map<string, string>();
    const addCanonicalSection = (raw: string | null | undefined) => {
      const trimmed = raw?.trim();
      if (!trimmed) return;
      const norm = normalizeText(trimmed);
      if (!norm) return;
      const prev = sectionMapByNorm.get(norm);
      sectionMapByNorm.set(norm, prev ? pickReadableDeptName(prev, trimmed) : trimmed);
    };

    for (const s of sections) {
      addCanonicalSection(s.name);
    }
    for (const d of directoryEntries) {
      if (d.department?.trim()) {
        addCanonicalSection(cleanPersonName(d.department.trim()));
      }
    }

    // İsme göre alfabetik sırala
    staff.sort((a, b) => a.fullName.localeCompare(b.fullName, "tr"));

    return res.status(200).json({
      success: true,
      sections: Array.from(sectionMapByNorm.values()).sort((a, b) => a.localeCompare(b, "tr")),
      staff,
    });
  } catch (error: unknown) {
    console.error("getSuggestions Hatası:", error);
    // Hata durumunda boş liste dön ki sayfa çökmesin
    return res.status(200).json({
      success: true,
      sections: [
        "Satınalma",
        "İnsan Kaynakları",
        "Muhasebe & Finans",
        "Kalite Güvence",
        "Bilgi İşlem (IT)",
        "Satış & Pazarlama",
        "Yönetim / Fabrika Müdürlüğü",
      ],
      staff: [],
    });
  }
};
