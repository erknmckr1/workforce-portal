import fs from "fs";
import path from "path";
import { QueryTypes } from "sequelize";
import mesSequelize from "../config/mesDatabase";

export interface MilyemDatasetQueryOptions {
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  days?: number; // Varsayılan: 90
}

export interface ParsedMb51Item {
  orderNo: string;
  materialCode: string;
  materialDescription: string;
  qty: number;
  hasQty: number;
  postingDate: string; // YYYY-MM-DD
}

export interface ParsedZlabReading {
  id: string;
  orderNo: string;
  department: string;
  materialNo: string;
  oldMaterialNo: string;
  materialShortText: string;
  carat: string;
  color: string;
  goldMilyem: number;
  silverMilyem: number;
  tag: string; // BAŞI, SONU, TEKRAR vb.
  note2: string; // Tekrar sütunu veya ek not
  analysisDate: string; // YYYY-MM-DD
}

export interface MilyemDatasetPayload {
  sourceLabel: string;
  loadedAt: string;
  files: {
    mb51File: string;
    zlabrFile: string;
  };
  stats: {
    mb51RowCount: number;
    mb51OrderCount: number;
    zlabrTotalRows: number;
    zlabrMatchedRows: number;
    dateMin: string;
    dateMax: string;
    lastSyncAt?: string | null;
    sourceType?: "mssql" | "folder" | "json";
  };
  mb51: ParsedMb51Item[];
  zlab: ParsedZlabReading[];
  coois: Array<{ orderNo: string; materialNo: string; materialShortText: string }>;
}

const getMilyemDataDir = (): string => {
  return (
    process.env.MILYEM_DATA_DIR ||
    path.join(process.env.USERPROFILE || "C:", "Desktop", "milyem")
  );
};

/**
 * SAP "Liste -> Dışa Aktar -> Yerel Dosya" çıktılarını (UTF-16LE BOM TSV veya UTF-8 TSV)
 * Türkçe karakterleri ve Türkçe sayı formatını bozmadan satır/sütun dizisine çevirir.
 */
const readSapTsvFile = (filePath: string): string[][] => {
  const buf = fs.readFileSync(filePath);
  let text: string;
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    text = buf.subarray(2).toString("utf16le");
  } else if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    text = buf.subarray(3).toString("utf8");
  } else {
    text = buf.toString("utf8");
  }

  return text
    .split(/\r?\n/)
    .map((line) => line.split("\t").map((cell) => cell.trim()))
    .filter((cols) => cols.some((c) => c !== ""));
};

const parseTurkishNumber = (raw: string | undefined): number => {
  if (!raw) return 0;
  const cleaned = raw.trim().replace(/\s+/g, "").replace(/\./g, "").replace(",", ".");
  const num = Number(cleaned);
  return Number.isNaN(num) ? 0 : num;
};

const parseTrDateToIso = (raw: string | undefined): string => {
  if (!raw) return "-";
  const trimmed = raw.trim();
  const dmy = trimmed.match(/^(\d{2})\.(\d{2})\.(\d{4})/);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  const ymd = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (ymd) return `${ymd[1]}-${ymd[2]}-${ymd[3]}`;
  return "-";
};

const normalizeHeader = (h: string): string => {
  return h
    .toLocaleLowerCase("tr-TR")
    .replace(/ş/g, "s")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/ı/g, "i")
    .replace(/İ/g, "i")
    .replace(/[^a-z0-9]/g, "");
};

const findColumnIndex = (headers: string[], candidates: string[]): number => {
  const normalized = headers.map(normalizeHeader);
  for (const cand of candidates) {
    const idx = normalized.findIndex((h) => h === cand || h.includes(cand));
    if (idx !== -1) return idx;
  }
  return -1;
};

const pickLatestMatchingFile = (dir: string, keyword: string): string | null => {
  if (!fs.existsSync(dir)) return null;
  const upperKey = keyword.toUpperCase();
  const entries = fs
    .readdirSync(dir)
    .filter((name) => {
      const upper = name.toUpperCase();
      return (
        upper.includes(upperKey) &&
        !name.startsWith("~$") &&
        (upper.endsWith(".XLS") || upper.endsWith(".TXT") || upper.endsWith(".TSV") || upper.endsWith(".CSV"))
      );
    })
    .map((name) => {
      const fullPath = path.join(dir, name);
      return { name, fullPath, mtimeMs: fs.statSync(fullPath).mtimeMs };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs);

  return entries.length > 0 ? entries[0].fullPath : null;
};

const formatIsoToTr = (iso: string): string => {
  if (!iso || iso === "-") return "-";
  const p = iso.split("-");
  return p.length === 3 ? `${p[2]}.${p[1]}.${p[0]}` : iso;
};

const resolveBundledJsonPath = (): string | null => {
  const candidates = [
    path.join(process.cwd(), "data", "milyemDataset.json"),
    path.join(process.cwd(), "server", "data", "milyemDataset.json"),
    path.join(__dirname, "../../data/milyemDataset.json"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
};

let cachedBundledDataset: MilyemDatasetPayload | null = null;

export const loadMilyemDatasetFromBundledJson = (): MilyemDatasetPayload => {
  if (cachedBundledDataset) return cachedBundledDataset;
  const jsonPath = resolveBundledJsonPath();
  if (!jsonPath) {
    throw new Error("Hazır milyemDataset.json dosyası bulunamadı.");
  }
  const parsed = JSON.parse(
    fs.readFileSync(jsonPath, "utf8")
  ) as MilyemDatasetPayload;
  cachedBundledDataset = parsed;
  return parsed;
};

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_LOOKBACK_DAYS = 90;

const toLocalYmd = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const resolveDateWindow = (
  options?: MilyemDatasetQueryOptions
): { startDate: string; endDate: string } => {
  const today = new Date();
  const endDate =
    options?.endDate && ISO_DATE_RE.test(options.endDate)
      ? options.endDate
      : toLocalYmd(today);

  if (options?.startDate && ISO_DATE_RE.test(options.startDate)) {
    return {
      startDate: options.startDate <= endDate ? options.startDate : endDate,
      endDate,
    };
  }

  const daysRaw = Number(options?.days);
  const lookbackDays =
    Number.isFinite(daysRaw) && daysRaw > 0
      ? Math.min(Math.floor(daysRaw), 730)
      : DEFAULT_LOOKBACK_DAYS;

  const start = new Date(today);
  start.setDate(start.getDate() - lookbackDays);
  return {
    startDate: toLocalYmd(start),
    endDate,
  };
};

/**
 * Yalnızca SK... bileşenlerinden (alaşım/bakır/çinko vb.) oluşan ve ZLABR'de
 * ölçüm kaydı bulunmayan siparişleri çıkarır (altın siparişlerindeki SK bileşenleri
 * Ayarlanan Milyem hesabı için korunur).
 */
const filterNonLabSkOnlyOrders = (
  mb51: ParsedMb51Item[],
  zlab: ParsedZlabReading[]
): { filteredMb51: ParsedMb51Item[]; orderCount: number } => {
  const zlabOrderSet = new Set(zlab.map((r) => r.orderNo));
  const mb51ByOrder = new Map<string, ParsedMb51Item[]>();
  for (const item of mb51) {
    const list = mb51ByOrder.get(item.orderNo);
    if (list) list.push(item);
    else mb51ByOrder.set(item.orderNo, [item]);
  }

  const excludedSkOnlyOrders = new Set<string>();
  for (const [orderNo, items] of mb51ByOrder.entries()) {
    if (zlabOrderSet.has(orderNo)) continue;
    const isOnlySk =
      items.length > 0 &&
      items.every((i) => i.materialCode.toUpperCase().startsWith("SK"));
    if (isOnlySk) {
      excludedSkOnlyOrders.add(orderNo);
    }
  }

  const filteredMb51 =
    excludedSkOnlyOrders.size > 0
      ? mb51.filter((item) => !excludedSkOnlyOrders.has(item.orderNo))
      : mb51;
  return {
    filteredMb51,
    orderCount: mb51ByOrder.size - excludedSkOnlyOrders.size,
  };
};

interface MdssapMb51Row {
  orderNo: string;
  materialCode: string;
  materialDescription: string;
  qty: number;
  hasQty: number;
  postingDate: string;
  lastSync: Date | string | null;
}

interface MdssapLabRow {
  tarih: string;
  kaziye: number;
  siraNo: number;
  orderNo: string;
  department: string;
  materialNo: string;
  oldMaterialNo: string;
  materialShortText: string;
  carat: string;
  color: string;
  goldMilyem: number;
  silverMilyem: number;
  tag: string;
  note2: string;
  lastSync: Date | string | null;
}

/**
 * Canlı MDSSAP veritabanından (MDSSAP.dbo.SAP_MB51 + MDSSAP.dbo.SAP_Laboratuvar)
 * Atölye Günlük Milyem Kontrolü (/GÜNLÜK ATMI · 1001/100/Y53) verisini çeker.
 */
export const loadMilyemDatasetFromMdssap = async (
  options?: MilyemDatasetQueryOptions
): Promise<MilyemDatasetPayload> => {
  const { startDate, endDate } = resolveDateWindow(options);

  const [mbRows, labRows] = await Promise.all([
    mesSequelize.query<MdssapMb51Row>(
      `
      SELECT
        LTRIM(RTRIM(SiparisNo)) AS orderNo,
        LTRIM(RTRIM(Malzeme)) AS materialCode,
        LTRIM(RTRIM(ISNULL(MalzemeTanimi, ''))) AS materialDescription,
        CASE WHEN BorcAlacak = 'S' THEN -CAST(Miktar AS float) ELSE CAST(Miktar AS float) END AS qty,
        CASE WHEN BorcAlacak = 'S' THEN -CAST(HasDegeri AS float) ELSE CAST(HasDegeri AS float) END AS hasQty,
        CONVERT(varchar(10), KayitTarihi, 23) AS postingDate,
        SonAktarim AS lastSync
      FROM MDSSAP.dbo.SAP_MB51 WITH (NOLOCK)
      WHERE UretimYeri = '1001'
        AND Depo = '100'
        AND HareketTuru = 'Y53'
        AND MalGrubu IN ('SH', 'SK', 'TK')
        AND IptalEdenBelge IS NULL
        AND SiparisNo IS NOT NULL
        AND LTRIM(RTRIM(SiparisNo)) <> ''
        AND KayitTarihi >= :startDate
        AND KayitTarihi <= :endDate
      ORDER BY KayitTarihi DESC, BelgeNo DESC, BelgeKalem ASC
      `,
      {
        replacements: { startDate, endDate },
        type: QueryTypes.SELECT,
      }
    ),
    mesSequelize.query<MdssapLabRow>(
      `
      WITH MbOrders AS (
        SELECT DISTINCT LTRIM(RTRIM(SiparisNo)) AS SiparisNo
        FROM MDSSAP.dbo.SAP_MB51 WITH (NOLOCK)
        WHERE UretimYeri = '1001'
          AND Depo = '100'
          AND HareketTuru = 'Y53'
          AND MalGrubu IN ('SH', 'SK', 'TK')
          AND IptalEdenBelge IS NULL
          AND SiparisNo IS NOT NULL
          AND LTRIM(RTRIM(SiparisNo)) <> ''
          AND KayitTarihi >= :startDate
          AND KayitTarihi <= :endDate
      )
      SELECT
        CONVERT(varchar(10), l.Tarih, 23) AS tarih,
        l.Kaziye AS kaziye,
        l.SiraNo AS siraNo,
        LTRIM(RTRIM(l.SiparisNo)) AS orderNo,
        LTRIM(RTRIM(ISNULL(l.Bolum, 'Atölye'))) AS department,
        UPPER(LTRIM(RTRIM(ISNULL(l.Malzeme, '')))) AS materialNo,
        LTRIM(RTRIM(ISNULL(l.EskiMalzemeNo, ''))) AS oldMaterialNo,
        LTRIM(RTRIM(ISNULL(l.MalzemeTanimi, ''))) AS materialShortText,
        LTRIM(RTRIM(ISNULL(l.Ayar, ''))) AS carat,
        UPPER(LTRIM(RTRIM(ISNULL(l.Renk, '')))) AS color,
        CAST(ISNULL(l.AltinSonuc, 0) AS float) AS goldMilyem,
        CAST(ISNULL(l.GumusSonuc, 0) AS float) AS silverMilyem,
        LTRIM(RTRIM(ISNULL(l.Aciklama, ''))) AS tag,
        LTRIM(RTRIM(ISNULL(l.Tekrar, ''))) AS note2,
        l.SonAktarim AS lastSync
      FROM MDSSAP.dbo.SAP_Laboratuvar l WITH (NOLOCK)
      INNER JOIN MbOrders m ON m.SiparisNo = LTRIM(RTRIM(l.SiparisNo))
      WHERE ISNULL(l.Silindi, 0) = 0
      ORDER BY l.Tarih ASC, l.Kaziye ASC, l.SiraNo ASC
      `,
      {
        replacements: { startDate, endDate },
        type: QueryTypes.SELECT,
      }
    ),
  ]);

  let dateMin = "";
  let dateMax = "";
  let maxSyncMs = 0;

  const trackSync = (val: Date | string | null | undefined) => {
    if (!val) return;
    const ms = new Date(val).getTime();
    if (!Number.isNaN(ms) && ms > maxSyncMs) maxSyncMs = ms;
  };

  const mb51: ParsedMb51Item[] = mbRows.map((r) => {
    const postingDate = r.postingDate || "-";
    if (postingDate !== "-") {
      if (!dateMin || postingDate < dateMin) dateMin = postingDate;
      if (!dateMax || postingDate > dateMax) dateMax = postingDate;
    }
    trackSync(r.lastSync);
    return {
      orderNo: r.orderNo,
      materialCode: r.materialCode,
      materialDescription: r.materialDescription,
      qty: Number(r.qty) || 0,
      hasQty: Number(r.hasQty) || 0,
      postingDate,
    };
  });

  const zlab: ParsedZlabReading[] = labRows.map((r) => {
    trackSync(r.lastSync);
    return {
      id: `zlab-${r.tarih}-${r.kaziye}-${r.siraNo}`,
      orderNo: r.orderNo,
      department: r.department || "Atölye",
      materialNo: r.materialNo,
      oldMaterialNo: r.oldMaterialNo,
      materialShortText: r.materialShortText,
      carat: r.carat,
      color: r.color,
      goldMilyem: Number(r.goldMilyem) || 0,
      silverMilyem: Number(r.silverMilyem) || 0,
      tag: r.tag,
      note2: r.note2,
      analysisDate: r.tarih || "-",
    };
  });

  const { filteredMb51, orderCount } = filterNonLabSkOnlyOrders(mb51, zlab);

  const effectiveMin = dateMin || startDate;
  const effectiveMax = dateMax || endDate;
  const rangeText = `${formatIsoToTr(effectiveMin)} – ${formatIsoToTr(effectiveMax)}`;

  return {
    sourceLabel: `Canlı SAP · MDSSAP (${rangeText})`,
    loadedAt: new Date().toISOString(),
    files: {
      mb51File: "MDSSAP.dbo.SAP_MB51",
      zlabrFile: "MDSSAP.dbo.SAP_Laboratuvar",
    },
    stats: {
      mb51RowCount: filteredMb51.length,
      mb51OrderCount: orderCount,
      zlabrTotalRows: zlab.length,
      zlabrMatchedRows: zlab.length,
      dateMin: effectiveMin,
      dateMax: effectiveMax,
      lastSyncAt: maxSyncMs > 0 ? new Date(maxSyncMs).toISOString() : null,
      sourceType: "mssql",
    },
    mb51: filteredMb51,
    zlab,
    coois: [],
  };
};

/**
 * Varsayılan olarak canlı MDSSAP (SAP_MB51 + SAP_Laboratuvar) veritabanından okur.
 * İstenirse MILYEM_DATA_SOURCE=folder veya json ile yerel dosya/JSON moduna alınabilir.
 */
export const getMilyemDataset = async (
  options?: MilyemDatasetQueryOptions
): Promise<MilyemDatasetPayload> => {
  const mode = (process.env.MILYEM_DATA_SOURCE || "mssql").trim().toLowerCase();

  if (mode === "json") {
    return loadMilyemDatasetFromBundledJson();
  }

  if (mode === "folder") {
    const dataDir = getMilyemDataDir();
    const hasMb51 = Boolean(pickLatestMatchingFile(dataDir, "MB51"));
    const hasZlab = Boolean(
      pickLatestMatchingFile(dataDir, "ZLABR") ||
        pickLatestMatchingFile(dataDir, "ZLAB")
    );
    if (hasMb51 && hasZlab) {
      return loadMilyemDatasetFromFolder();
    }
    return loadMilyemDatasetFromBundledJson();
  }

  return loadMilyemDatasetFromMdssap(options);
};

export const loadMilyemDatasetFromFolder = (): MilyemDatasetPayload => {
  const dataDir = getMilyemDataDir();
  const mb51Path = pickLatestMatchingFile(dataDir, "MB51");
  const zlabrPath = pickLatestMatchingFile(dataDir, "ZLABR") || pickLatestMatchingFile(dataDir, "ZLAB");

  if (!mb51Path || !zlabrPath) {
    throw new Error(
      `MB51 veya ZLABR dışa aktarım dosyası bulunamadı (${dataDir}). Dosya adlarında MB51 ve ZLABR geçmelidir.`
    );
  }

  // 1. MB51 Parse (Şipariş/Sipariş, Malzeme, Malzeme kısa metni, Miktar, Has değeri, Kayıt trh.)
  const mbRaw = readSapTsvFile(mb51Path);
  if (mbRaw.length < 2) {
    throw new Error("MB51 dosyasında okunabilir veri satırı bulunamadı.");
  }

  const mbHeaderIdx = mbRaw.findIndex((row) =>
    row.some((c) => {
      const n = normalizeHeader(c);
      return n.includes("siparis") || n.includes("malzeme");
    })
  );
  const mbHeader = mbRaw[mbHeaderIdx >= 0 ? mbHeaderIdx : 0];
  const mbOrderCol = findColumnIndex(mbHeader, ["siparis"]);
  const mbMatCol = findColumnIndex(mbHeader, ["malzeme"]);
  const mbDescCol = findColumnIndex(mbHeader, ["malzemekisametni", "malzemeaciklama", "kisamet"]);
  const mbQtyCol = findColumnIndex(mbHeader, ["miktar"]);
  const mbHasCol = findColumnIndex(mbHeader, ["hasdegeri", "hasmiktari", "has"]);
  const mbDateCol = findColumnIndex(mbHeader, ["kayittrh", "kayittarihi", "tarih"]);

  const mb51: ParsedMb51Item[] = [];
  const mbOrderSet = new Set<string>();
  let dateMin = "";
  let dateMax = "";

  for (let i = (mbHeaderIdx >= 0 ? mbHeaderIdx : 0) + 1; i < mbRaw.length; i++) {
    const row = mbRaw[i];
    const orderNo = (row[mbOrderCol] || "").trim();
    if (!/^\d+$/.test(orderNo)) continue;

    const postingDate = parseTrDateToIso(row[mbDateCol]);
    if (postingDate !== "-") {
      if (!dateMin || postingDate < dateMin) dateMin = postingDate;
      if (!dateMax || postingDate > dateMax) dateMax = postingDate;
    }

    mbOrderSet.add(orderNo);
    mb51.push({
      orderNo,
      materialCode: (row[mbMatCol] || "").trim(),
      materialDescription: (row[mbDescCol] || "").trim(),
      qty: parseTurkishNumber(row[mbQtyCol]),
      hasQty: parseTurkishNumber(row[mbHasCol]),
      postingDate,
    });
  }

  // 2. ZLABR Parse (yalnızca MB51'de bulunan siparişlerle eşleşen satırlar alınır)
  const zlRaw = readSapTsvFile(zlabrPath);
  if (zlRaw.length < 2) {
    throw new Error("ZLABR dosyasında okunabilir veri satırı bulunamadı.");
  }

  const zlHeaderIdx = zlRaw.findIndex((row) =>
    row.some((c) => {
      const n = normalizeHeader(c);
      return n.includes("siparis") || n.includes("urunkodu");
    })
  );
  const zlHeader = zlRaw[zlHeaderIdx >= 0 ? zlHeaderIdx : 0];
  const zlOrderCol = findColumnIndex(zlHeader, ["siparis"]);
  const zlDeptCol = findColumnIndex(zlHeader, ["bolum"]);
  const zlMatCol = findColumnIndex(zlHeader, ["urunkodu", "malzeme"]);
  const zlOldMatCol = findColumnIndex(zlHeader, ["eskiurunkodu", "eskimalzemeno"]);
  const zlDescCol = findColumnIndex(zlHeader, ["uruntanimi", "malzemekisametni"]);
  const zlCaratCol = findColumnIndex(zlHeader, ["ayar"]);
  const zlColorCol = findColumnIndex(zlHeader, ["renk"]);
  const zlGoldCol = findColumnIndex(zlHeader, ["altinsonu", "altin"]);
  const zlSilverCol = findColumnIndex(zlHeader, ["gumussonu", "gumus"]);
  const zlNotCol = findColumnIndex(zlHeader, ["not", "aciklama"]);
  const zlTekrarCol = findColumnIndex(zlHeader, ["tekrar", "aciklama1"]);
  const zlDateCol = findColumnIndex(zlHeader, ["tarih"]);

  const zlab: ParsedZlabReading[] = [];
  let seq = 1;

  for (let i = (zlHeaderIdx >= 0 ? zlHeaderIdx : 0) + 1; i < zlRaw.length; i++) {
    const row = zlRaw[i];
    const orderNo = (row[zlOrderCol] || "").trim();
    if (!mbOrderSet.has(orderNo)) continue;

    const noteVal = zlNotCol >= 0 ? (row[zlNotCol] || "").trim() : "";
    const tekrarVal = zlTekrarCol >= 0 ? (row[zlTekrarCol] || "").trim() : "";

    zlab.push({
      id: `zlab-${seq++}`,
      orderNo,
      department: zlDeptCol >= 0 ? (row[zlDeptCol] || "").trim() || "Atölye" : "Atölye",
      materialNo: zlMatCol >= 0 ? (row[zlMatCol] || "").trim().toUpperCase() : "",
      oldMaterialNo: zlOldMatCol >= 0 ? (row[zlOldMatCol] || "").trim() : "",
      materialShortText: zlDescCol >= 0 ? (row[zlDescCol] || "").trim() : "",
      carat: zlCaratCol >= 0 ? (row[zlCaratCol] || "").trim() : "",
      color: zlColorCol >= 0 ? (row[zlColorCol] || "").trim().toUpperCase() : "",
      goldMilyem: zlGoldCol >= 0 ? parseTurkishNumber(row[zlGoldCol]) : 0,
      silverMilyem: zlSilverCol >= 0 ? parseTurkishNumber(row[zlSilverCol]) : 0,
      tag: noteVal,
      note2: tekrarVal,
      analysisDate: parseTrDateToIso(row[zlDateCol]),
    });
  }

  // 3. Yalnızca SK... bileşenlerinden oluşan ve ZLABR'de kaydı olmayan siparişleri çıkar
  const { filteredMb51, orderCount: filteredOrderCount } =
    filterNonLabSkOnlyOrders(mb51, zlab);

  const rangeText =
    dateMin && dateMax
      ? `${formatIsoToTr(dateMin)} – ${formatIsoToTr(dateMax)}`
      : "Tarih Aralığı";

  return {
    sourceLabel: `SAP MB51 + ZLABR (${rangeText})`,
    loadedAt: new Date().toISOString(),
    files: {
      mb51File: path.basename(mb51Path),
      zlabrFile: path.basename(zlabrPath),
    },
    stats: {
      mb51RowCount: filteredMb51.length,
      mb51OrderCount: filteredOrderCount,
      zlabrTotalRows: zlRaw.length - (zlHeaderIdx >= 0 ? zlHeaderIdx : 0) - 1,
      zlabrMatchedRows: zlab.length,
      dateMin: dateMin || "-",
      dateMax: dateMax || "-",
    },
    mb51: filteredMb51,
    zlab,
    coois: [],
  };
};
