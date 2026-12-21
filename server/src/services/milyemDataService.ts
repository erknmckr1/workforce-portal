import fs from "fs";
import path from "path";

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

/**
 * Önce MILYEM_DATA_DIR (veya yerelde Desktop/milyem) klasöründe MB51+ZLABR dosyası varsa onu okur;
 * yoksa repo içinde gömülü server/data/milyemDataset.json dosyasını döner (tüm sunucularda çalışır).
 */
export const getMilyemDataset = (): MilyemDatasetPayload => {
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

  // 3. Yalnızca SK... bileşenlerinden (alaşım/bakır/çinko vb.) oluşan ve ZLABR'de
  // ölçüm kaydı bulunmayan siparişleri çıkar (altın siparişlerindeki SK bileşenleri
  // Ayarlanan Milyem hesabı için korunur).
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
  const filteredOrderCount = mbOrderSet.size - excludedSkOnlyOrders.size;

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
