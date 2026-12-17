import { Request, Response } from "express";
import { Op } from "sequelize";
import { MesPartiLog, Operator, PartiActionType, PARTI_ACTION_LABELS } from "../models";

type StageKey = "tambir" | "ct1" | "kurutma" | "eritme";

const STAGE_DEFINITIONS: Array<{ key: StageKey; id: string; label: string }> = [
  { key: "tambir", id: "1", label: "Tambır" },
  { key: "ct1", id: "2", label: "Çt1" },
  { key: "kurutma", id: "3", label: "Kurutma" },
  { key: "eritme", id: "4", label: "Eritme" },
];

export interface SubPartyStageState {
  islemId: string;
  key: StageKey;
  label: string;
  status: "EMPTY" | "IN_PROGRESS" | "COMPLETED";
  isActive: boolean;
  isCompleted: boolean;
  isLocked: boolean;
  lockedReason: string | null;
  canStart: boolean;
  canFinish: boolean;
  startCount: number;
  endCount: number;
}

/**
 * Belirli bir (parti_no, alt_parti) için 4 aşamanın (Tambır -> Çt1 -> Kurutma -> Eritme)
 * güncel durumunu ve sıra/buton kilitlerini hesaplar.
 * - Önceki aşama tamamlanmadan (BİTTİ) sonraki aşama başlatılamaz.
 * - BAŞLA olmadan BİTİR yapılamaz.
 * - Zaten aktif (başlamış, bitmemiş) bir aşamaya tekrar BAŞLA yapılamaz.
 * - Tamamlanmış (BİTTİ) bir aşamaya tekrar BAŞLA yapılabilir (2. tur serbest).
 * - Eski kayıtlarda önceki aşama olmadan aktif kalmış bir aşama varsa BİTİR'e izin verilir (kilitlenmesin).
 */
const computeSubPartyStageStates = async (
  partiNo: string,
  altParti: string
): Promise<Record<string, SubPartyStageState>> => {
  const logs = await MesPartiLog.findAll({
    where: {
      parti_no: partiNo,
      alt_parti: altParti,
      action_type: {
        [Op.in]: [PartiActionType.BASLA, PartiActionType.BITIR],
      },
    },
    attributes: ["id", "islem_id", "action_type", "record_date"],
    order: [
      ["record_date", "ASC"],
      ["id", "ASC"],
    ],
    raw: true,
  });

  const byStage = new Map<string, Array<{ action_type: number }>>();
  for (const log of logs as unknown as Array<{ islem_id: string; action_type: number }>) {
    const id = String(log.islem_id).trim();
    if (!byStage.has(id)) byStage.set(id, []);
    byStage.get(id)!.push({ action_type: Number(log.action_type) });
  }

  const result: Record<string, SubPartyStageState> = {};
  let prevDef: (typeof STAGE_DEFINITIONS)[number] | null = null;
  let prevState: SubPartyStageState | null = null;

  for (const def of STAGE_DEFINITIONS) {
    const stageLogs = byStage.get(def.id) || [];
    const startCount = stageLogs.filter((l) => l.action_type === PartiActionType.BASLA).length;
    const endCount = stageLogs.filter((l) => l.action_type === PartiActionType.BITIR).length;
    const lastLog = stageLogs[stageLogs.length - 1] || null;

    const isActive = lastLog !== null && lastLog.action_type === PartiActionType.BASLA;
    const isCompleted = endCount > 0 && !isActive;
    const status: SubPartyStageState["status"] = isActive
      ? "IN_PROGRESS"
      : isCompleted
        ? "COMPLETED"
        : "EMPTY";

    const isLocked = prevDef !== null && prevState !== null && !prevState.isCompleted;
    const lockedReason =
      isLocked && prevDef ? `Önce ${prevDef.label} tamamlanmalı` : null;

    const canStart = !isLocked && !isActive;
    const canFinish = isActive;

    const state: SubPartyStageState = {
      islemId: def.id,
      key: def.key,
      label: def.label,
      status,
      isActive,
      isCompleted,
      isLocked,
      lockedReason,
      canStart,
      canFinish,
      startCount,
      endCount,
    };

    result[def.id] = state;
    prevDef = def;
    prevState = state;
  }

  return result;
};

/**
 * @desc Belirli bir (parti_no, alt_parti) için aşama durumlarını ve kilit bilgilerini döner
 * @route GET /api/mes/parti-stage-status?parti_no=149&alt_parti=1
 */
export const getPartiStageStatus = async (req: Request, res: Response) => {
  try {
    const partiNo = String(req.query.parti_no || "").trim();
    const altParti = String(req.query.alt_parti || "").trim();

    if (!partiNo || !altParti) {
      return res.status(400).json({
        message: "parti_no ve alt_parti parametreleri zorunludur.",
      });
    }

    const stages = await computeSubPartyStageStates(partiNo, altParti);
    return res.status(200).json({
      parti_no: partiNo,
      alt_parti: altParti,
      stages,
    });
  } catch (error) {
    console.error("getPartiStageStatus Error:", error);
    return res.status(500).json({
      message: "Parti aşama durumu alınırken sunucu hatası oluştu.",
      error: error instanceof Error ? error.message : "Bilinmeyen hata",
    });
  }
};

/**
 * @desc Yeni bir parti işlemi log kaydı oluşturur (1: BAŞLA, 2: BİTİR vb.)
 * @route POST /api/mes/parti-logs
 */
export const createPartiLog = async (req: Request, res: Response) => {
  try {
    const {
      parti_no,
      alt_parti,
      islem_id,
      islem_label,
      action_type,
      action_label,
      operator_id,
      operator_name,
    } = req.body;

    // 1. Zorunlu Alan Kontrolleri
    if (!parti_no || String(parti_no).trim() === "") {
      return res.status(400).json({ message: "Parti numarası zorunludur." });
    }
    if (!alt_parti || String(alt_parti).trim() === "") {
      return res.status(400).json({ message: "Alt parti numarası zorunludur." });
    }
    if (!islem_id || String(islem_id).trim() === "") {
      return res.status(400).json({ message: "İşlem seçimi zorunludur." });
    }
    if (!operator_id || String(operator_id).trim() === "") {
      return res.status(400).json({ message: "Operatör ID bilgisi zorunludur." });
    }

    // 2. Action Type ID ve Label Dönüşümü (String veya Number esnekliği)
    let numericActionType: number;
    if (typeof action_type === "number") {
      numericActionType = action_type;
    } else if (String(action_type).toUpperCase() === "BASLA" || action_type === "1") {
      numericActionType = PartiActionType.BASLA;
    } else if (String(action_type).toUpperCase() === "BITIR" || action_type === "2") {
      numericActionType = PartiActionType.BITIR;
    } else if (String(action_type).toUpperCase() === "DURDUR" || action_type === "3") {
      numericActionType = PartiActionType.DURDUR;
    } else if (String(action_type).toUpperCase() === "IPTAL" || action_type === "4") {
      numericActionType = PartiActionType.IPTAL;
    } else {
      const parsed = parseInt(String(action_type), 10);
      if (isNaN(parsed)) {
        return res.status(400).json({
          message: "Geçerli bir işlem türü ID'si (1: BAŞLA, 2: BİTİR vb.) belirtilmelidir.",
        });
      }
      numericActionType = parsed;
    }

    const finalActionLabel =
      action_label ||
      PARTI_ACTION_LABELS[numericActionType] ||
      `Durum ${numericActionType}`;

    // 3. Operatör Doğrulama & İsim Zenginleştirme
    const cleanOpId = String(operator_id).trim();
    let finalOperatorId = cleanOpId;
    let finalOperatorName = operator_name;

    const opConditions: any[] = [
      { id_dec: cleanOpId },
      { id_hex: cleanOpId },
    ];

    if (/^[0-9a-fA-F]+$/.test(cleanOpId) && cleanOpId.length <= 16) {
      const parsedDec = parseInt(cleanOpId, 16);
      if (!isNaN(parsedDec) && parsedDec > 0) {
        opConditions.push({ id_dec: String(parsedDec) });
      }
    }

    const op = await Operator.findOne({
      where: {
        [Op.or]: opConditions,
      },
      attributes: ["id_dec", "name", "surname"],
    });

    if (op) {
      finalOperatorId = op.id_dec; // Her zaman standart id_dec kaydedilsin
      if (!finalOperatorName) {
        finalOperatorName = `${op.name} ${op.surname}`.trim();
      }
    }

    // 4. Varsayılan İşlem İsimlendirmesi
    const cleanPartiNo = String(parti_no).trim();
    const cleanAltParti = String(alt_parti).trim();
    const cleanIslemId = String(islem_id).trim();

    const defaultLabels: Record<string, string> = {
      "1": "Tambır",
      "2": "Çt1",
      "3": "Kurutma",
      "4": "Eritme",
    };
    const finalIslemLabel =
      islem_label || defaultLabels[cleanIslemId] || `İşlem ${cleanIslemId}`;

    // 4.5 Sıralı Aşama & Başla/Bitir Doğrulaması (Tambır -> Çt1 -> Kurutma -> Eritme)
    if (
      (numericActionType === PartiActionType.BASLA ||
        numericActionType === PartiActionType.BITIR) &&
      defaultLabels[cleanIslemId]
    ) {
      const stageStates = await computeSubPartyStageStates(cleanPartiNo, cleanAltParti);
      const currentStage = stageStates[cleanIslemId];

      if (numericActionType === PartiActionType.BASLA) {
        if (currentStage.isActive) {
          return res.status(400).json({
            message: `${cleanPartiNo} / ${cleanAltParti} - ${currentStage.label} zaten aktif (başlamış). Önce bitiriniz.`,
          });
        }
        if (currentStage.isLocked) {
          return res.status(400).json({
            message: `${cleanPartiNo} / ${cleanAltParti} için ${currentStage.label} başlatılamaz. ${currentStage.lockedReason}.`,
          });
        }
      } else if (numericActionType === PartiActionType.BITIR) {
        if (!currentStage.isActive) {
          return res.status(400).json({
            message: `${cleanPartiNo} / ${cleanAltParti} - ${currentStage.label} başlatılmadan bitirilemez.`,
          });
        }
      }
    }

    // 5. Veritabanına Kayıt
    const newLog = await MesPartiLog.create({
      parti_no: cleanPartiNo,
      alt_parti: cleanAltParti,
      islem_id: cleanIslemId,
      islem_label: finalIslemLabel,
      action_type: numericActionType,
      action_label: finalActionLabel,
      operator_id: finalOperatorId,
      operator_name: finalOperatorName || null,
      record_date: new Date(),
    });

    return res.status(201).json({
      message: `Parti işlemi başarıyla kaydedildi (${finalActionLabel}).`,
      data: newLog,
    });
  } catch (error) {
    console.error("createPartiLog Error:", error);
    return res.status(500).json({
      message: "Parti işlemi kaydedilirken sunucu hatası oluştu.",
      error: error instanceof Error ? error.message : "Bilinmeyen hata",
    });
  }
};

/**
 * @desc Parti işlem loglarını filtreli, sayfalı (paginated) ve sıralı olarak listeler
 * @route GET /api/mes/parti-logs
 */
export const getPartiLogs = async (req: Request, res: Response) => {
  try {
    const {
      parti_no,
      alt_parti,
      operator_id,
      islem_id,
      action_type,
      startDate,
      endDate,
      page = "1",
      limit = "20",
    } = req.query;

    const whereClause: any = {};

    if (parti_no) {
      whereClause.parti_no = String(parti_no).trim();
    }
    if (alt_parti) {
      whereClause.alt_parti = String(alt_parti).trim();
    }
    if (operator_id) {
      whereClause.operator_id = String(operator_id).trim();
    }
    if (islem_id) {
      whereClause.islem_id = String(islem_id).trim();
    }
    if (action_type) {
      const parsedAction = parseInt(String(action_type), 10);
      if (!isNaN(parsedAction)) {
        whereClause.action_type = parsedAction;
      }
    }

    // Tarih Aralığı Filtresi
    if (startDate && endDate) {
      whereClause.record_date = {
        [Op.between]: [
          new Date(`${startDate} 00:00:00`),
          new Date(`${endDate} 23:59:59`),
        ],
      };
    } else if (startDate) {
      whereClause.record_date = {
        [Op.gte]: new Date(`${startDate} 00:00:00`),
      };
    }

    const parsedPage = Math.max(parseInt(String(page), 10) || 1, 1);
    const parsedLimit = Math.min(Math.max(parseInt(String(limit), 10) || 20, 1), 200);
    const offset = (parsedPage - 1) * parsedLimit;

    const { count, rows } = await MesPartiLog.findAndCountAll({
      where: whereClause,
      order: [["record_date", "DESC"]],
      limit: parsedLimit,
      offset,
    });

    const totalPages = Math.ceil(count / parsedLimit) || 1;

    return res.status(200).json({
      totalCount: count,
      totalPages,
      currentPage: parsedPage,
      limit: parsedLimit,
      data: rows,
    });
  } catch (error) {
    console.error("getPartiLogs Error:", error);
    return res.status(500).json({
      message: "Parti kayıtları getirilirken sunucu hatası oluştu.",
      error: error instanceof Error ? error.message : "Bilinmeyen hata",
    });
  }
};

/**
 * @desc Belirli bir parti log kaydını siler (Opsiyonel / Yönetici)
 * @route DELETE /api/mes/parti-logs/:id
 */
export const deletePartiLog = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const log = await MesPartiLog.findByPk(Number(id));

    if (!log) {
      return res.status(404).json({ message: "Kayıt bulunamadı." });
    }

    await log.destroy();
    return res.status(200).json({ message: "Parti kaydı başarıyla silindi." });
  } catch (error) {
    console.error("deletePartiLog Error:", error);
    return res.status(500).json({ message: "Silme işlemi sırasında sunucu hatası oluştu." });
  }
};

interface RawLogEntry {
  id: number;
  action_type: number;
  action_label: string;
  operator_id: string;
  operator_name: string | null;
  record_date: string;
}

interface StageCell {
  islemId: string;
  label: string;
  startAt: string | null;
  endAt: string | null;
  durationSeconds: number | null;
  startOperator: string | null;
  endOperator: string | null;
  status: "COMPLETED" | "IN_PROGRESS" | "MISSING_START" | "EMPTY";
  logCount: number;
  hasAnomaly: boolean;
  anomalyReason: string | null;
  logs: RawLogEntry[];
}

const buildStageCell = (
  islemId: string,
  label: string,
  stageLogs: Array<{
    id: number;
    action_type: number;
    action_label: string | null;
    operator_id: string;
    operator_name: string | null;
    record_date: Date;
  }>
): StageCell => {
  const sorted = [...stageLogs].sort(
    (a, b) => new Date(a.record_date).getTime() - new Date(b.record_date).getTime()
  );

  const rawLogs: RawLogEntry[] = sorted.map((l) => ({
    id: l.id,
    action_type: Number(l.action_type),
    action_label:
      l.action_label || PARTI_ACTION_LABELS[Number(l.action_type)] || `Durum ${l.action_type}`,
    operator_id: l.operator_id,
    operator_name: l.operator_name || null,
    record_date: new Date(l.record_date).toISOString(),
  }));

  if (sorted.length === 0) {
    return {
      islemId,
      label,
      startAt: null,
      endAt: null,
      durationSeconds: null,
      startOperator: null,
      endOperator: null,
      status: "EMPTY",
      logCount: 0,
      hasAnomaly: false,
      anomalyReason: null,
      logs: [],
    };
  }

  const starts = sorted.filter((l) => Number(l.action_type) === PartiActionType.BASLA);
  const ends = sorted.filter((l) => Number(l.action_type) === PartiActionType.BITIR);

  const firstStart = starts[0] || null;
  let matchedEnd: (typeof sorted)[number] | null = null;

  if (firstStart) {
    const startMs = new Date(firstStart.record_date).getTime();
    const validEnds = ends.filter((e) => new Date(e.record_date).getTime() >= startMs);
    matchedEnd = validEnds[validEnds.length - 1] || null;
  } else if (ends.length > 0) {
    matchedEnd = ends[ends.length - 1];
  }

  let status: StageCell["status"] = "EMPTY";
  let durationSeconds: number | null = null;
  const anomalyReasons: string[] = [];

  if (firstStart && matchedEnd) {
    status = "COMPLETED";
    const diffMs =
      new Date(matchedEnd.record_date).getTime() -
      new Date(firstStart.record_date).getTime();
    durationSeconds = Math.max(0, Math.round(diffMs / 1000));
    if (durationSeconds < 60) {
      anomalyReasons.push("1 dakikadan kısa işlem süresi");
    }
  } else if (firstStart && !matchedEnd) {
    status = "IN_PROGRESS";
  } else if (!firstStart && matchedEnd) {
    status = "MISSING_START";
    anomalyReasons.push("Başlangıç (BAŞLADI) kaydı yok");
  }

  if (starts.length > 1) {
    anomalyReasons.push(`${starts.length} adet BAŞLADI kaydı`);
  }
  if (ends.length > 1) {
    anomalyReasons.push(`${ends.length} adet BİTTİ kaydı`);
  }

  return {
    islemId,
    label,
    startAt: firstStart ? new Date(firstStart.record_date).toISOString() : null,
    endAt: matchedEnd ? new Date(matchedEnd.record_date).toISOString() : null,
    durationSeconds,
    startOperator: firstStart?.operator_name || null,
    endOperator: matchedEnd?.operator_name || null,
    status,
    logCount: sorted.length,
    hasAnomaly: anomalyReasons.length > 0,
    anomalyReason: anomalyReasons.length > 0 ? anomalyReasons.join(" • ") : null,
    logs: rawLogs,
  };
};

/**
 * @desc Parti x Alt Parti bazlı 4 aşamalı (Tambır, Çt1, Kurutma, Eritme) pivot süre raporu
 * @route GET /api/mes/parti-report
 */
export const getPartiReport = async (req: Request, res: Response) => {
  try {
    const {
      startDate,
      endDate,
      search,
      status = "ALL",
      operator_id,
    } = req.query;

    const whereClause: any = {};
    if (search && String(search).trim() !== "") {
      const rawSearch = String(search).trim().replace(/^#/, "").trim();
      if (rawSearch.includes("/")) {
        const [rawParti, rawAlt] = rawSearch.split("/");
        const partiPart = (rawParti || "").trim();
        const altPart = (rawAlt || "").trim();
        if (partiPart && altPart) {
          whereClause.parti_no = partiPart;
          whereClause.alt_parti = altPart;
        } else if (partiPart) {
          whereClause.parti_no = partiPart;
        } else if (altPart) {
          whereClause.alt_parti = altPart;
        }
      } else if (rawSearch !== "") {
        whereClause.parti_no = {
          [Op.like]: `%${rawSearch}%`,
        };
      }
    }

    const [allLogs, allOperatorRows] = await Promise.all([
      MesPartiLog.findAll({
        where: whereClause,
        order: [["record_date", "ASC"]],
        raw: true,
      }),
      MesPartiLog.findAll({
        attributes: ["operator_id", "operator_name"],
        group: ["operator_id", "operator_name"],
        raw: true,
      }),
    ]);

    // (parti_no, alt_parti) bazında grupla
    const rowMap = new Map<
      string,
      {
        parti_no: string;
        alt_parti: string;
        logs: any[];
      }
    >();

    // Her parti_no'nun en güncel aktivite zamanını tut (sıralama için)
    const partyLatestMs = new Map<string, number>();

    for (const log of allLogs) {
      const pNo = String(log.parti_no).trim();
      const altP = String(log.alt_parti).trim();
      const key = `${pNo}::${altP}`;
      if (!rowMap.has(key)) {
        rowMap.set(key, { parti_no: pNo, alt_parti: altP, logs: [] });
      }
      rowMap.get(key)!.logs.push(log);

      const tMs = new Date(log.record_date).getTime();
      const prevMax = partyLatestMs.get(pNo) || 0;
      if (tMs > prevMax) partyLatestMs.set(pNo, tMs);
    }

    let startBound =
      startDate && String(startDate).trim()
        ? new Date(`${String(startDate).trim()}T00:00:00+03:00`).getTime()
        : null;
    let endBound =
      endDate && String(endDate).trim()
        ? new Date(`${String(endDate).trim()}T23:59:59.999+03:00`).getTime()
        : null;

    if (startBound !== null && isNaN(startBound)) startBound = null;
    if (endBound !== null && isNaN(endBound)) endBound = null;
    // Başlangıç > Bitiş girilirse sessizce boş dönmek yerine aralığı normalize et
    if (startBound !== null && endBound !== null && startBound > endBound) {
      const startStr = String(endDate).trim();
      const endStr = String(startDate).trim();
      startBound = new Date(`${startStr}T00:00:00+03:00`).getTime();
      endBound = new Date(`${endStr}T23:59:59.999+03:00`).getTime();
    }

    const operatorFilter =
      operator_id && String(operator_id).trim() !== "" && String(operator_id) !== "ALL"
        ? String(operator_id).trim()
        : null;

    // Operatör listesi (parti aramasından bağımsız tüm kayıtlardan üretilir; hayalet operatör hatasını önler)
    const operatorMap = new Map<string, string>();
    for (const opRow of allOperatorRows as any[]) {
      if (opRow.operator_id && opRow.operator_name) {
        operatorMap.set(String(opRow.operator_id), String(opRow.operator_name));
      }
    }
    const availableOperators = Array.from(operatorMap.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, "tr"));

    // Satırları oluştur
    let rows = Array.from(rowMap.values()).map((entry) => {
      const stages: Record<StageKey, StageCell> = {
        tambir: buildStageCell(
          "1",
          "Tambır",
          entry.logs.filter((l) => String(l.islem_id) === "1")
        ),
        ct1: buildStageCell(
          "2",
          "Çt1",
          entry.logs.filter((l) => String(l.islem_id) === "2")
        ),
        kurutma: buildStageCell(
          "3",
          "Kurutma",
          entry.logs.filter((l) => String(l.islem_id) === "3")
        ),
        eritme: buildStageCell(
          "4",
          "Eritme",
          entry.logs.filter((l) => String(l.islem_id) === "4")
        ),
      };

      const stageList = [stages.tambir, stages.ct1, stages.kurutma, stages.eritme];
      const completedStages = stageList.filter((s) => s.status === "COMPLETED").length;
      const inProgressStages = stageList.filter((s) => s.status === "IN_PROGRESS").length;
      const hasAnomaly = stageList.some((s) => s.hasAnomaly);
      const totalDurationSeconds = stageList.reduce(
        (acc, s) => acc + (s.durationSeconds ?? 0),
        0
      );

      const timestamps = entry.logs.map((l) => new Date(l.record_date).getTime());
      const firstActivityMs = Math.min(...timestamps);
      const lastActivityMs = Math.max(...timestamps);
      const operators = Array.from(
        new Set(entry.logs.map((l) => String(l.operator_id)))
      );

      // Satırın seçili tarih aralığında gerçek bir aktivitesi veya aktif işleyen aşaması var mı?
      const nowMs = Date.now();
      const hasActivityInRange =
        startBound === null && endBound === null
          ? true
          : timestamps.some((tMs) => {
              if (startBound !== null && tMs < startBound) return false;
              if (endBound !== null && tMs > endBound) return false;
              return true;
            }) ||
            stageList.some((st) => {
              if (!st.startAt) return false;
              const sStart = new Date(st.startAt).getTime();
              const sEnd = st.endAt
                ? new Date(st.endAt).getTime()
                : st.status === "IN_PROGRESS"
                  ? Math.max(sStart, nowMs)
                  : sStart;
              if (startBound !== null && sEnd < startBound) return false;
              if (endBound !== null && sStart > endBound) return false;
              return true;
            });

      return {
        parti_no: entry.parti_no,
        alt_parti: entry.alt_parti,
        stages,
        completedStages,
        inProgressStages,
        hasAnomaly,
        totalDurationSeconds,
        firstActivityAt: new Date(firstActivityMs).toISOString(),
        lastActivityAt: new Date(lastActivityMs).toISOString(),
        _hasActivityInRange: hasActivityInRange,
        _partyLatestMs: partyLatestMs.get(entry.parti_no) || lastActivityMs,
        _operators: operators,
      };
    });

    // Tarih aralığı filtresi (aradaki boş günlerde işlem görmemiş partileri hariç tutar)
    if (startBound !== null || endBound !== null) {
      rows = rows.filter((r) => r._hasActivityInRange);
    }

    // Operatör filtresi
    if (operatorFilter) {
      rows = rows.filter((r) => r._operators.includes(operatorFilter));
    }

    // Durum filtresi (geriye dönük API uyumluluğu için; kart filtreleriyle aynı tanımı kullanır)
    const statusStr = String(status).toUpperCase();
    if (statusStr === "COMPLETED") {
      rows = rows.filter((r) => r.completedStages === 4);
    } else if (statusStr === "IN_PROGRESS") {
      rows = rows.filter((r) => r.inProgressStages > 0);
    } else if (statusStr === "ANOMALY") {
      rows = rows.filter((r) => r.hasAnomaly);
    }

    // Sıralama: En güncel parti üstte (parti bazlı gruplu), parti içinde alt parti 1 -> 2 -> 3 -> 4
    rows.sort((a, b) => {
      if (a.parti_no !== b.parti_no) {
        if (b._partyLatestMs !== a._partyLatestMs) {
          return b._partyLatestMs - a._partyLatestMs;
        }
        const numA = parseInt(a.parti_no, 10);
        const numB = parseInt(b.parti_no, 10);
        if (!isNaN(numA) && !isNaN(numB) && numA !== numB) return numB - numA;
        return b.parti_no.localeCompare(a.parti_no);
      }
      const altA = parseInt(a.alt_parti, 10);
      const altB = parseInt(b.alt_parti, 10);
      if (!isNaN(altA) && !isNaN(altB)) return altA - altB;
      return a.alt_parti.localeCompare(b.alt_parti);
    });

    // Özet istatistikler
    const distinctParties = new Set(rows.map((r) => r.parti_no)).size;
    const fullyCompletedSubParties = rows.filter((r) => r.completedStages === 4).length;
    const activeInProgressRows = rows.filter((r) => r.inProgressStages > 0).length;
    const anomalyRows = rows.filter((r) => r.hasAnomaly).length;

    const stageStats = STAGE_DEFINITIONS.map((def) => {
      const cells = rows.map((r) => r.stages[def.key]);
      const completedDurations = cells
        .filter((c) => c.status === "COMPLETED" && c.durationSeconds !== null)
        .map((c) => c.durationSeconds as number)
        .sort((a, b) => a - b);

      const inProgressCount = cells.filter((c) => c.status === "IN_PROGRESS").length;
      const missingStartCount = cells.filter((c) => c.status === "MISSING_START").length;
      const count = completedDurations.length;
      const avgSeconds =
        count > 0
          ? Math.round(completedDurations.reduce((a, b) => a + b, 0) / count)
          : 0;
      const medianSeconds =
        count > 0
          ? count % 2 === 1
            ? completedDurations[Math.floor(count / 2)]
            : Math.round(
                (completedDurations[count / 2 - 1] + completedDurations[count / 2]) / 2
              )
          : 0;

      return {
        key: def.key,
        id: def.id,
        label: def.label,
        completedCount: count,
        inProgressCount,
        missingStartCount,
        avgSeconds,
        medianSeconds,
      };
    });

    // İç yardımcı alanları temizle
    const cleanRows = rows.map(({ _hasActivityInRange, _partyLatestMs, _operators, ...rest }) => rest);

    return res.status(200).json({
      summary: {
        totalParties: distinctParties,
        totalSubParties: cleanRows.length,
        fullyCompletedSubParties,
        activeInProgressRows,
        anomalyRows,
      },
      stageStats,
      availableOperators,
      rows: cleanRows,
    });
  } catch (error) {
    console.error("getPartiReport Error:", error);
    return res.status(500).json({
      message: "Parti raporu oluşturulurken sunucu hatası oluştu.",
      error: error instanceof Error ? error.message : "Bilinmeyen hata",
    });
  }
};
