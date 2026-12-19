import * as XLSX from "xlsx";
import sequelize from "../config/database";
import OrmeTablo, { OrmeTabloCreationAttributes } from "../models/OrmeTablo";

const DEFAULT_EXCEL_PATH = "C:\\Users\\ecakir\\Desktop\\Örme İşyükü.XLS.xlsx";

function readCellText(ws: XLSX.WorkSheet, r: number, c: number): string | null {
  const addr = XLSX.utils.encode_cell({ r, c });
  const cell = ws[addr];
  if (!cell || cell.t === "e" || cell.v === undefined || cell.v === null) {
    return null;
  }
  const str = String(cell.v).trim();
  return str.length > 0 ? str : null;
}

function readCellInt(ws: XLSX.WorkSheet, r: number, c: number): number | null {
  const addr = XLSX.utils.encode_cell({ r, c });
  const cell = ws[addr];
  if (!cell || cell.t === "e" || cell.v === undefined || cell.v === null) {
    return null;
  }
  const str = String(cell.v).trim();
  if (!str) return null;
  const num = parseInt(str, 10);
  return Number.isFinite(num) ? num : null;
}

function readCellDecimal(
  ws: XLSX.WorkSheet,
  r: number,
  c: number
): { value: number | null; wasError: boolean; errorText?: string } {
  const addr = XLSX.utils.encode_cell({ r, c });
  const cell = ws[addr];
  if (!cell || cell.v === undefined || cell.v === null) {
    return { value: null, wasError: false };
  }
  if (cell.t === "e") {
    return {
      value: null,
      wasError: true,
      errorText: cell.w || String(cell.v),
    };
  }
  const num =
    typeof cell.v === "number"
      ? cell.v
      : parseFloat(String(cell.v).trim().replace(",", "."));
  if (!Number.isFinite(num)) {
    return { value: null, wasError: false };
  }
  return { value: Number(num.toFixed(4)), wasError: false };
}

async function run() {
  const filePath = process.argv[2] || DEFAULT_EXCEL_PATH;
  console.log("=== ÖRME TABLO VERİ AKTARIMI BAŞLADI ===");

  try {
    await sequelize.authenticate();
    console.log("✔ Veritabanı bağlantısı başarılı.");

    await OrmeTablo.sync();
    console.log("✔ orme_tablo tablosu doğrulandı / oluşturuldu.");

    console.log(`📖 Excel dosyası okunuyor: ${filePath}`);
    const workbook = XLSX.readFile(filePath);
    const sheetName = workbook.SheetNames.find(
      (n) => n.toLocaleLowerCase("tr-TR") === "örme tablo"
    );

    if (!sheetName) {
      throw new Error(
        `"Örme Tablo" sayfası bulunamadı. Mevcut sayfalar: ${workbook.SheetNames.join(", ")}`
      );
    }

    const ws = workbook.Sheets[sheetName];
    if (!ws["!ref"]) {
      throw new Error(`"${sheetName}" sayfası boş.`);
    }

    const range = XLSX.utils.decode_range(ws["!ref"]);
    console.log(
      `✔ Sayfa bulundu: "${sheetName}" (${range.e.r} veri satırı)`
    );

    const parsedRows: OrmeTabloCreationAttributes[] = [];
    const seenKods = new Set<string>();
    let errorDurationCount = 0;
    let emptyDurationCount = 0;
    let skippedDuplicateCount = 0;

    // Sütun eşleşmesi:
    // A(0): KOD | B(1): KOD* (atlanır) | C(2): MALZEME AÇIKLAMASI | D(3): ESKİ KOD
    // E(4): İşyeri No | F(5): Makine No | G(6): Yeni set No | H(7): Yeni Set Açıklama
    // I(8): Personel | J(9): Örme Süresi (dk-1000 gram) | K(10): + (atlanır)
    for (let r = 1; r <= range.e.r; r++) {
      const kod = readCellText(ws, r, 0);
      if (!kod) continue;

      if (seenKods.has(kod)) {
        skippedDuplicateCount++;
        continue;
      }
      seenKods.add(kod);

      const duration = readCellDecimal(ws, r, 9);
      if (duration.wasError) {
        errorDurationCount++;
      } else if (duration.value === null) {
        emptyDurationCount++;
      }

      parsedRows.push({
        kod,
        malzemeAciklamasi: readCellText(ws, r, 2),
        eskiKod: readCellText(ws, r, 3),
        isyeriNo: readCellText(ws, r, 4),
        makineNo: readCellText(ws, r, 5),
        yeniSetNo: readCellInt(ws, r, 6),
        yeniSetAciklama: readCellText(ws, r, 7),
        personel: readCellText(ws, r, 8),
        ormeSuresiDk1000gr: duration.value,
        isActive: true,
        createdBy: "excel-import",
        updatedBy: "excel-import",
      });
    }

    console.log(`✔ İşlenecek benzersiz KOD sayısı: ${parsedRows.length}`);
    console.log(
      `ℹ Örme süresinde NULL yapılan Excel hata hücresi: ${errorDurationCount}, boş hücre: ${emptyDurationCount}`
    );
    if (skippedDuplicateCount > 0) {
      console.log(`ℹ Mükerrer olduğu için atlanan satır: ${skippedDuplicateCount}`);
    }

    // Mevcut kodları çek (mevcut grup_adi/note değerlerini ezmeden yeni/güncel kayıtları ayır)
    const existingRecords = await OrmeTablo.findAll({
      attributes: ["kod"],
      raw: true,
    });
    const existingSet = new Set(existingRecords.map((r) => r.kod));

    const toInsert = parsedRows.filter((row) => !existingSet.has(row.kod));
    const toUpdate = parsedRows.filter((row) => existingSet.has(row.kod));

    const chunkSize = 150;
    let insertedCount = 0;

    if (toInsert.length > 0) {
      console.log(`🚀 Yeni kayıtlar ekleniyor (${toInsert.length} adet)...`);
      for (let i = 0; i < toInsert.length; i += chunkSize) {
        const chunk = toInsert.slice(i, i + chunkSize);
        await OrmeTablo.bulkCreate(chunk);
        insertedCount += chunk.length;
      }
    }

    let updatedCount = 0;
    if (toUpdate.length > 0) {
      console.log(
        `🔄 Mevcut kayıtlar güncelleniyor (${toUpdate.length} adet, grup_adi korunur)...`
      );
      for (const row of toUpdate) {
        await OrmeTablo.update(
          {
            malzemeAciklamasi: row.malzemeAciklamasi,
            eskiKod: row.eskiKod,
            isyeriNo: row.isyeriNo,
            makineNo: row.makineNo,
            yeniSetNo: row.yeniSetNo,
            yeniSetAciklama: row.yeniSetAciklama,
            personel: row.personel,
            ormeSuresiDk1000gr: row.ormeSuresiDk1000gr,
            updatedBy: "excel-import",
          },
          { where: { kod: row.kod } }
        );
        updatedCount++;
      }
    }

    const totalInDb = await OrmeTablo.count();
    console.log("================================================");
    console.log("✔ ÖRME TABLO AKTARIMI TAMAMLANDI!");
    console.log(`- Eklenen yeni kayıt: ${insertedCount}`);
    console.log(`- Güncellenen mevcut kayıt: ${updatedCount}`);
    console.log(`- Veritabanındaki toplam kayıt: ${totalInDb}`);
    console.log("================================================");
  } catch (error) {
    console.error("❌ Aktarım sırasında hata oluştu:", error);
    process.exitCode = 1;
  } finally {
    await sequelize.close().catch(() => undefined);
  }
}

run();
