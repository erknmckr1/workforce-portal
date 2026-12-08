import type {
  MilyemDataset,
  MilyemMaterialRule,
} from "@/types/milyem";

/**
 * 10.12.2025 tarihli örnek FR.KL.76 Excel dosyasından alınan statik veri seti.
 * Canlı SAP / MES veritabanı entegrasyonu tamamlandığında bu kaynak
 * backend API (/api/milyem/...) ile değiştirilecektir.
 */
export const SAMPLE_MILYEM_DATASET: MilyemDataset = {
  sourceLabel: "Örnek Excel Verisi (10.12.2025 — FR.KL.76)",
  loadedAt: "2025-12-15T09:00:00.000Z",
  mb51: [
    { orderNo: "1617402", materialCode: "SH000002", materialDescription: "24 AYAR ALTIN KÜLÇE (9999)", qty: -800, hasQty: -799.92, postingDate: "2025-12-10" },
    { orderNo: "1617402", materialCode: "SK000287", materialDescription: "LEGOR(C14VN)", qty: -567.38, hasQty: 0, postingDate: "2025-12-10" },

    { orderNo: "1617400", materialCode: "SH000001", materialDescription: "24 AYAR ALTIN KÜLÇE (9950)", qty: -500, hasQty: -497.5, postingDate: "2025-12-10" },
    { orderNo: "1617400", materialCode: "SK000001", materialDescription: "GÜMÜŞ 1000 AYAR (GRAM)", qty: -52.58, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617400", materialCode: "SK000002", materialDescription: "BAKIR YUV.TEL 8MM OF-TAVLI(GR)", qty: -139.39, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617400", materialCode: "SK000029", materialDescription: "SARI", qty: -150.38, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617400", materialCode: "SK000181", materialDescription: "ALPHAPLUS BAKIR ALAŞIMI 1", qty: -6.38, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617400", materialCode: "SK000196", materialDescription: "(%90 CU + %10 Si)", qty: -1.7, hasQty: 0, postingDate: "2025-12-10" },

    { orderNo: "1617399", materialCode: "SH000001", materialDescription: "24 AYAR ALTIN KÜLÇE (9950)", qty: -2000, hasQty: -1990, postingDate: "2025-12-10" },
    { orderNo: "1617399", materialCode: "SK000001", materialDescription: "GÜMÜŞ 1000 AYAR (GRAM)", qty: -92.5, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617399", materialCode: "SK000243", materialDescription: "14 YEŞİL DÖKÜM ÇUBUĞU İÇİN", qty: -1309.2, hasQty: 0, postingDate: "2025-12-10" },

    { orderNo: "1617398", materialCode: "SH000002", materialDescription: "24 AYAR ALTIN KÜLÇE (9999)", qty: -4000, hasQty: -3999.6, postingDate: "2025-12-10" },
    { orderNo: "1617398", materialCode: "SK000001", materialDescription: "GÜMÜŞ 1000 AYAR (GRAM)", qty: -560, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617398", materialCode: "SK000002", materialDescription: "BAKIR YUV.TEL 8MM OF-TAVLI(GR)", qty: -1038.96, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617398", materialCode: "SK000029", materialDescription: "SARI", qty: -909.64, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617398", materialCode: "SK000181", materialDescription: "ALPHAPLUS BAKIR ALAŞIMI 1", qty: -68, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617398", materialCode: "SK000184", materialDescription: "TERA  ( % 99,5 Cu + % 0,5 Ru )", qty: -272, hasQty: 0, postingDate: "2025-12-10" },

    { orderNo: "1617397", materialCode: "SH000002", materialDescription: "24 AYAR ALTIN KÜLÇE (9999)", qty: -4000, hasQty: -3999.6, postingDate: "2025-12-10" },
    { orderNo: "1617397", materialCode: "SK000001", materialDescription: "GÜMÜŞ 1000 AYAR (GRAM)", qty: -560, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617397", materialCode: "SK000002", materialDescription: "BAKIR YUV.TEL 8MM OF-TAVLI(GR)", qty: -1038.96, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617397", materialCode: "SK000029", materialDescription: "SARI", qty: -909.64, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617397", materialCode: "SK000181", materialDescription: "ALPHAPLUS BAKIR ALAŞIMI 1", qty: -68, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617397", materialCode: "SK000184", materialDescription: "TERA  ( % 99,5 Cu + % 0,5 Ru )", qty: -272, hasQty: 0, postingDate: "2025-12-10" },

    { orderNo: "1617396", materialCode: "SH000002", materialDescription: "24 AYAR ALTIN KÜLÇE (9999)", qty: -4000, hasQty: -3999.6, postingDate: "2025-12-10" },
    { orderNo: "1617396", materialCode: "SK000001", materialDescription: "GÜMÜŞ 1000 AYAR (GRAM)", qty: -560, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617396", materialCode: "SK000002", materialDescription: "BAKIR YUV.TEL 8MM OF-TAVLI(GR)", qty: -1038.96, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617396", materialCode: "SK000029", materialDescription: "SARI", qty: -909.64, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617396", materialCode: "SK000181", materialDescription: "ALPHAPLUS BAKIR ALAŞIMI 1", qty: -68, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617396", materialCode: "SK000184", materialDescription: "TERA  ( % 99,5 Cu + % 0,5 Ru )", qty: -272, hasQty: 0, postingDate: "2025-12-10" },

    { orderNo: "1617395", materialCode: "SH000002", materialDescription: "24 AYAR ALTIN KÜLÇE (9999)", qty: -4000, hasQty: -3999.6, postingDate: "2025-12-10" },
    { orderNo: "1617395", materialCode: "SK000001", materialDescription: "GÜMÜŞ 1000 AYAR (GRAM)", qty: -560, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617395", materialCode: "SK000002", materialDescription: "BAKIR YUV.TEL 8MM OF-TAVLI(GR)", qty: -1038.96, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617395", materialCode: "SK000029", materialDescription: "SARI", qty: -909.64, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617395", materialCode: "SK000181", materialDescription: "ALPHAPLUS BAKIR ALAŞIMI 1", qty: -68, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617395", materialCode: "SK000184", materialDescription: "TERA  ( % 99,5 Cu + % 0,5 Ru )", qty: -272, hasQty: 0, postingDate: "2025-12-10" },

    { orderNo: "1617393", materialCode: "SH000002", materialDescription: "24 AYAR ALTIN KÜLÇE (9999)", qty: -100, hasQty: -99.99, postingDate: "2025-12-10" },

    { orderNo: "1617392", materialCode: "SH000002", materialDescription: "24 AYAR ALTIN KÜLÇE (9999)", qty: -300, hasQty: -299.97, postingDate: "2025-12-10" },
    { orderNo: "1617392", materialCode: "SK000001", materialDescription: "GÜMÜŞ 1000 AYAR (GRAM)", qty: -17.09, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617392", materialCode: "SK000002", materialDescription: "BAKIR YUV.TEL 8MM OF-TAVLI(GR)", qty: -31.71, hasQty: 0, postingDate: "2025-12-10" },

    { orderNo: "1617391", materialCode: "SH000002", materialDescription: "24 AYAR ALTIN KÜLÇE (9999)", qty: -250, hasQty: -249.97, postingDate: "2025-12-10" },
    { orderNo: "1617391", materialCode: "SK000001", materialDescription: "GÜMÜŞ 1000 AYAR (GRAM)", qty: -65.27, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617391", materialCode: "SK000002", materialDescription: "BAKIR YUV.TEL 8MM OF-TAVLI(GR)", qty: -127.17, hasQty: 0, postingDate: "2025-12-10" },

    { orderNo: "1617389", materialCode: "SH000002", materialDescription: "24 AYAR ALTIN KÜLÇE (9999)", qty: -150, hasQty: -149.99, postingDate: "2025-12-10" },
    { orderNo: "1617389", materialCode: "SK000001", materialDescription: "GÜMÜŞ 1000 AYAR (GRAM)", qty: -60, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617389", materialCode: "SK000002", materialDescription: "BAKIR YUV.TEL 8MM OF-TAVLI(GR)", qty: -169.71, hasQty: 0, postingDate: "2025-12-10" },

    { orderNo: "1617388", materialCode: "SH000002", materialDescription: "24 AYAR ALTIN KÜLÇE (9999)", qty: -1000, hasQty: -999.9, postingDate: "2025-12-10" },
    { orderNo: "1617388", materialCode: "SK000001", materialDescription: "GÜMÜŞ 1000 AYAR (GRAM)", qty: -282.12, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617388", materialCode: "SK000002", materialDescription: "BAKIR YUV.TEL 8MM OF-TAVLI(GR)", qty: -888.73, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617388", materialCode: "SK000029", materialDescription: "SARI", qty: -708, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617388", materialCode: "SK000181", materialDescription: "ALPHAPLUS BAKIR ALAŞIMI 1", qty: -30.15, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617388", materialCode: "SK000184", materialDescription: "TERA  ( % 99,5 Cu + % 0,5 Ru )", qty: -121, hasQty: 0, postingDate: "2025-12-10" },

    { orderNo: "1617386", materialCode: "SH000001", materialDescription: "24 AYAR ALTIN KÜLÇE (9950)", qty: -1852, hasQty: -1842.74, postingDate: "2025-12-10" },
    { orderNo: "1617386", materialCode: "SK000286", materialDescription: "14 YEŞİL ALAŞIM", qty: -1299.882, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617386", materialCode: "TK000010-14Y", materialDescription: "14 AYAR YEŞİL İÇİBOŞ NORMAL TAKOZ", qty: -2236.7, hasQty: -1309.59, postingDate: "2025-12-10" },

    { orderNo: "1617385", materialCode: "SH000002", materialDescription: "24 AYAR ALTIN KÜLÇE (9999)", qty: -500, hasQty: -499.95, postingDate: "2025-12-10" },
    { orderNo: "1617385", materialCode: "SK000001", materialDescription: "GÜMÜŞ 1000 AYAR (GRAM)", qty: -60.5, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617385", materialCode: "SK000002", materialDescription: "BAKIR YUV.TEL 8MM OF-TAVLI(GR)", qty: -118.75, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617385", materialCode: "SK000004", materialDescription: "İNDİUM", qty: -35.8, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617385", materialCode: "SK000029", materialDescription: "SARI", qty: -141.04, hasQty: 0, postingDate: "2025-12-10" },

    { orderNo: "1617384", materialCode: "SH000002", materialDescription: "24 AYAR ALTIN KÜLÇE (9999)", qty: -777.1, hasQty: -777.02, postingDate: "2025-12-10" },
    { orderNo: "1617384", materialCode: "SK000002", materialDescription: "BAKIR YUV.TEL 8MM OF-TAVLI(GR)", qty: -142.97, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617384", materialCode: "SK000020", materialDescription: "14A Beyaz Tel Aloyu (444)", qty: -292.44, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617384", materialCode: "SK000029", materialDescription: "SARI", qty: -49.67, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617384", materialCode: "SK000184", materialDescription: "TERA  ( % 99,5 Cu + % 0,5 Ru )", qty: -52.84, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617384", materialCode: "SK000195", materialDescription: "( % 99 Cu + % 1 B)", qty: -13.21, hasQty: 0, postingDate: "2025-12-10" },

    { orderNo: "1617367", materialCode: "SH000001", materialDescription: "24 AYAR ALTIN KÜLÇE (9950)", qty: -2302.4, hasQty: -2290.89, postingDate: "2025-12-10" },
    { orderNo: "1617367", materialCode: "SK000286", materialDescription: "14 YEŞİL ALAŞIM", qty: -1614.22, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617367", materialCode: "TK000010-14Y", materialDescription: "14 AYAR YEŞİL İÇİBOŞ NORMAL TAKOZ", qty: -1130.7, hasQty: -661.8, postingDate: "2025-12-10" },

    { orderNo: "1617366", materialCode: "SH000001", materialDescription: "24 AYAR ALTIN KÜLÇE (9950)", qty: -2688.9, hasQty: -2675.46, postingDate: "2025-12-10" },
    { orderNo: "1617366", materialCode: "SK000286", materialDescription: "14 YEŞİL ALAŞIM", qty: -1885.63, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617366", materialCode: "TK000010-14Y", materialDescription: "14 AYAR YEŞİL İÇİBOŞ NORMAL TAKOZ", qty: -2164.2, hasQty: -1266.71, postingDate: "2025-12-10" },

    { orderNo: "1617364", materialCode: "SH000001", materialDescription: "24 AYAR ALTIN KÜLÇE (9950)", qty: -1000, hasQty: -995, postingDate: "2025-12-10" },
    { orderNo: "1617364", materialCode: "SK000260", materialDescription: "14- 18 BEYAZ PRES VE İÇİ BOŞ ASTAR ALAŞI", qty: -700.85, hasQty: 0, postingDate: "2025-12-10" },

    { orderNo: "1617361", materialCode: "SH000002", materialDescription: "24 AYAR ALTIN KÜLÇE (9999)", qty: -1000, hasQty: -999.9, postingDate: "2025-12-10" },
    { orderNo: "1617361", materialCode: "SK000001", materialDescription: "GÜMÜŞ 1000 AYAR (GRAM)", qty: -278, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617361", materialCode: "SK000002", materialDescription: "BAKIR YUV.TEL 8MM OF-TAVLI(GR)", qty: -814.81, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617361", materialCode: "SK000003", materialDescription: "ÇİNKO TEL (GR)", qty: -167, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617361", materialCode: "SK000004", materialDescription: "İNDİUM", qty: -16.93, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617361", materialCode: "SK000184", materialDescription: "TERA  ( % 99,5 Cu + % 0,5 Ru )", qty: -134, hasQty: 0, postingDate: "2025-12-10" },

    { orderNo: "1617360", materialCode: "SH000002", materialDescription: "24 AYAR ALTIN KÜLÇE (9999)", qty: -1422.9, hasQty: -1422.76, postingDate: "2025-12-10" },
    { orderNo: "1617360", materialCode: "SK000107", materialDescription: "21-22 Ayar İçiboş Alloyu (Lütfi bey)", qty: -103.08, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617360", materialCode: "SK000124", materialDescription: "Heraus H-960R 21-22 Ayar Alloyu – 1", qty: -23.88, hasQty: 0, postingDate: "2025-12-10" },

    { orderNo: "1617359", materialCode: "SH000002", materialDescription: "24 AYAR ALTIN KÜLÇE (9999)", qty: -800, hasQty: -799.92, postingDate: "2025-12-10" },
    { orderNo: "1617359", materialCode: "SK000001", materialDescription: "GÜMÜŞ 1000 AYAR (GRAM)", qty: -119.2, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617359", materialCode: "SK000002", materialDescription: "BAKIR YUV.TEL 8MM OF-TAVLI(GR)", qty: -453.6, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617359", materialCode: "SK000004", materialDescription: "İNDİUM", qty: -4.8, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617359", materialCode: "SK000029", materialDescription: "SARI", qty: -755.51, hasQty: 0, postingDate: "2025-12-10" },

    { orderNo: "1617353", materialCode: "SH000001", materialDescription: "24 AYAR ALTIN KÜLÇE (9950)", qty: -2284.8, hasQty: -2273.38, postingDate: "2025-12-10" },
    { orderNo: "1617353", materialCode: "SK000286", materialDescription: "14 YEŞİL ALAŞIM", qty: -1600.53, hasQty: 0, postingDate: "2025-12-10" },
    { orderNo: "1617353", materialCode: "TK000002-14Y", materialDescription: "14 AYAR YEŞİL NORMAL TAKOZ", qty: -2379.7, hasQty: -1393.55, postingDate: "2025-12-10" },

    { orderNo: "1617349", materialCode: "SH000001", materialDescription: "24 AYAR ALTIN KÜLÇE (9950)", qty: -3985, hasQty: -3965.07, postingDate: "2025-12-10" },
    { orderNo: "1617349", materialCode: "SK000286", materialDescription: "14 YEŞİL ALAŞIM", qty: -2789.42, hasQty: 0, postingDate: "2025-12-10" },
  ],
  zlab: [
    { id: "zlab-1", orderNo: "1617360", department: "Atölye", materialNo: "YS000324-22Y", oldMaterialNo: "", materialShortText: "İçiBoş Tvsz.Kynksz.Ast.500 mik 918 Milye", carat: "22", color: "Y", goldMilyem: 917.4, silverMilyem: 0, tag: "", note2: "", analysisDate: "2025-12-10" },
    { id: "zlab-2", orderNo: "1617389", department: "Atölye", materialNo: "AR001253-09Y", oldMaterialNo: "", materialShortText: "09 Yeşil Açık Derece _ İfraz için", carat: "9", color: "Y", goldMilyem: 396.5, silverMilyem: 144, tag: "", note2: "", analysisDate: "2025-12-11" },
    { id: "zlab-3", orderNo: "1617389", department: "Atölye", materialNo: "AR001253-09Y", oldMaterialNo: "", materialShortText: "09 Yeşil Açık Derece _ İfraz için", carat: "9", color: "Y", goldMilyem: 396.1, silverMilyem: 149, tag: "", note2: "", analysisDate: "2025-12-11" },
    { id: "zlab-4", orderNo: "1617391", department: "Atölye", materialNo: "AR001254-14Y", oldMaterialNo: "", materialShortText: "14 Yeşil Açık Derece _ İfraz için", carat: "14", color: "Y", goldMilyem: 566.2, silverMilyem: 0, tag: "", note2: "", analysisDate: "2025-12-11" },
    { id: "zlab-5", orderNo: "1617391", department: "Atölye", materialNo: "AR001254-14Y", oldMaterialNo: "", materialShortText: "14 Yeşil Açık Derece _ İfraz için", carat: "14", color: "Y", goldMilyem: 566.2, silverMilyem: 0, tag: "", note2: "", analysisDate: "2025-12-11" },
    { id: "zlab-6", orderNo: "1617392", department: "Atölye", materialNo: "AR001255-21Y", oldMaterialNo: "", materialShortText: "21 Yeşil Açık Derece _ İfraz için", carat: "21", color: "Y", goldMilyem: 860.8, silverMilyem: 0, tag: "", note2: "", analysisDate: "2025-12-11" },
    { id: "zlab-7", orderNo: "1617392", department: "Atölye", materialNo: "AR001255-21Y", oldMaterialNo: "", materialShortText: "21 Yeşil Açık Derece _ İfraz için", carat: "21", color: "Y", goldMilyem: 860.4, silverMilyem: 0, tag: "", note2: "", analysisDate: "2025-12-11" },
    { id: "zlab-8", orderNo: "1617393", department: "Atölye", materialNo: "YL000346-24Y", oldMaterialNo: "", materialShortText: "Tel 800 mikron 9999,00 Milyem", carat: "24", color: "Y", goldMilyem: 999.9, silverMilyem: 0, tag: "", note2: "", analysisDate: "2025-12-11" },
    { id: "zlab-9", orderNo: "1617349", department: "Atölye", materialNo: "YL000346-14Y", oldMaterialNo: "", materialShortText: "Tel 800 mikron 585,3 milyem", carat: "14", color: "Y", goldMilyem: 585, silverMilyem: 0, tag: "", note2: "", analysisDate: "2025-12-11" },
    { id: "zlab-10", orderNo: "1617353", department: "Atölye", materialNo: "YL000346-14Y", oldMaterialNo: "", materialShortText: "Tel 800 mikron 585,3 milyem", carat: "14", color: "Y", goldMilyem: 585, silverMilyem: 0, tag: "", note2: "", analysisDate: "2025-12-11" },
    { id: "zlab-11", orderNo: "1617359", department: "Atölye", materialNo: "YS000324-09Y", oldMaterialNo: "", materialShortText: "İçiBoş Tvsz.Kynksz.Ast.500 mik 375 Milye", carat: "9", color: "Y", goldMilyem: 375, silverMilyem: 0, tag: "", note2: "", analysisDate: "2025-12-11" },
    { id: "zlab-12", orderNo: "1617361", department: "Atölye", materialNo: "YS000441-10Y", oldMaterialNo: "", materialShortText: "İÇİ BOŞ MİDAS HALATLARI 4147 MİLYEM", carat: "10", color: "Y", goldMilyem: 415, silverMilyem: 0, tag: "", note2: "", analysisDate: "2025-12-11" },
    { id: "zlab-13", orderNo: "1617364", department: "Atölye", materialNo: "YS000058-14B", oldMaterialNo: "", materialShortText: "Tvsz.Kynksz.Ast.500mik.585 Milyem", carat: "14", color: "B", goldMilyem: 585.4, silverMilyem: 0, tag: "", note2: "", analysisDate: "2025-12-15" },
    { id: "zlab-14", orderNo: "1617366", department: "Atölye", materialNo: "YS000058-14Y", oldMaterialNo: "", materialShortText: "Tvsz.Kynksz.Ast.500mik.585 Milyem", carat: "14", color: "Y", goldMilyem: 584.8, silverMilyem: 0, tag: "", note2: "", analysisDate: "2025-12-15" },
    { id: "zlab-15", orderNo: "1617367", department: "Atölye", materialNo: "YS000058-14Y", oldMaterialNo: "", materialShortText: "Tvsz.Kynksz.Ast.500mik.585 Milyem", carat: "14", color: "Y", goldMilyem: 585.1, silverMilyem: 0, tag: "", note2: "", analysisDate: "2025-12-15" },
    { id: "zlab-16", orderNo: "1617384", department: "Atölye", materialNo: "AR001251-14B", oldMaterialNo: "", materialShortText: "14 BEYAZ PRES ASTAR (585 MİLYEM)", carat: "14", color: "B", goldMilyem: 584.6, silverMilyem: 0, tag: "", note2: "", analysisDate: "2025-12-15" },
    { id: "zlab-17", orderNo: "1617385", department: "Atölye", materialNo: "AR001252-14Y", oldMaterialNo: "", materialShortText: "14 YEŞİL TEL KAYNAK (584MİL) ( DENEME5)", carat: "14", color: "Y", goldMilyem: 585.2, silverMilyem: 0, tag: "", note2: "", analysisDate: "2025-12-15" },
    { id: "zlab-18", orderNo: "1617386", department: "Atölye", materialNo: "YS000058-14Y", oldMaterialNo: "", materialShortText: "Tvsz.Kynksz.Ast.500mik.585 Milyem", carat: "14", color: "Y", goldMilyem: 584.6, silverMilyem: 0, tag: "", note2: "", analysisDate: "2025-12-15" },
    { id: "zlab-19", orderNo: "1617388", department: "Atölye", materialNo: "AR001219-08Y", oldMaterialNo: "", materialShortText: "8 YEŞİL İÇİ BOŞ ASTAR  (330 MİLYEM)", carat: "8", color: "Y", goldMilyem: 333.1, silverMilyem: 0, tag: "SONU", note2: "", analysisDate: "2025-12-11" },
    { id: "zlab-20", orderNo: "1617388", department: "Atölye", materialNo: "AR001219-08Y", oldMaterialNo: "", materialShortText: "8 YEŞİL İÇİ BOŞ ASTAR  (330 MİLYEM)", carat: "8", color: "Y", goldMilyem: 330.2, silverMilyem: 0, tag: "BAŞI", note2: "", analysisDate: "2025-12-11" },
    { id: "zlab-21", orderNo: "1617396", department: "Atölye", materialNo: "YS000441-14Y", oldMaterialNo: "", materialShortText: "İÇİ BOŞ MİDAS HALATLARI(584 MİLYEM)", carat: "14", color: "Y", goldMilyem: 584.1, silverMilyem: 0, tag: "", note2: "", analysisDate: "2025-12-11" },
    { id: "zlab-22", orderNo: "1617397", department: "Atölye", materialNo: "YS000441-14Y", oldMaterialNo: "", materialShortText: "İÇİ BOŞ MİDAS HALATLARI(584 MİLYEM)", carat: "14", color: "Y", goldMilyem: 584, silverMilyem: 0, tag: "", note2: "", analysisDate: "2025-12-15" },
    { id: "zlab-23", orderNo: "1617400", department: "Atölye", materialNo: "AR000955-14Y", oldMaterialNo: "", materialShortText: "14 YEŞİL DÖKÜM ÇUBUĞU  (585 MİLYEM)", carat: "14", color: "Y", goldMilyem: 585.9, silverMilyem: 0, tag: "", note2: "", analysisDate: "2025-12-11" },
    { id: "zlab-24", orderNo: "1617402", department: "Atölye", materialNo: "AR001242-14Y", oldMaterialNo: "", materialShortText: "14 YEŞİL DÖKÜM ÇUBUĞU (585 MİLYEM)", carat: "14", color: "Y", goldMilyem: 585.1, silverMilyem: 0, tag: "", note2: "", analysisDate: "2025-12-15" },
    { id: "zlab-25", orderNo: "1617398", department: "Atölye", materialNo: "YS000441-14Y", oldMaterialNo: "", materialShortText: "İÇİ BOŞ MİDAS HALATLARI(584 MİLYEM)", carat: "14", color: "Y", goldMilyem: 584.1, silverMilyem: 0, tag: "", note2: "", analysisDate: "2025-12-15" },
    { id: "zlab-26", orderNo: "1617399", department: "Atölye", materialNo: "YL001135-14Y", oldMaterialNo: "", materialShortText: "Döküm İçin Standart Çubuk Tel 585 Milyem", carat: "14", color: "Y", goldMilyem: 585.2, silverMilyem: 0, tag: "", note2: "", analysisDate: "2025-12-15" },
  ],
  coois: [
    { orderNo: "1617349", materialNo: "YL000346-14Y", materialShortText: "Tel 800 mikron 585,3 milyem" },
    { orderNo: "1617353", materialNo: "YL000346-14Y", materialShortText: "Tel 800 mikron 585,3 milyem" },
    { orderNo: "1617359", materialNo: "YS000324-09Y", materialShortText: "İçiBoş Tvsz.Kynksz.Ast.500 mik 375 Milye" },
    { orderNo: "1617360", materialNo: "YS000324-22Y", materialShortText: "İçiBoş Tvsz.Kynksz.Ast.500 mik 918 Milye" },
    { orderNo: "1617361", materialNo: "YS000441-10Y", materialShortText: "İÇİ BOŞ MİDAS HALATLARI 4147 MİLYEM" },
    { orderNo: "1617364", materialNo: "YS000058-14B", materialShortText: "Tvsz.Kynksz.Ast.500mik.585 Milyem" },
    { orderNo: "1617366", materialNo: "YS000058-14Y", materialShortText: "Tvsz.Kynksz.Ast.500mik.585 Milyem" },
    { orderNo: "1617367", materialNo: "YS000058-14Y", materialShortText: "Tvsz.Kynksz.Ast.500mik.585 Milyem" },
    { orderNo: "1617384", materialNo: "AR001251-14B", materialShortText: "14 BEYAZ PRES ASTAR (585 MİLYEM)" },
    { orderNo: "1617385", materialNo: "AR001252-14Y", materialShortText: "14 YEŞİL TEL KAYNAK (584MİL) ( DENEME5)" },
    { orderNo: "1617386", materialNo: "YS000058-14Y", materialShortText: "Tvsz.Kynksz.Ast.500mik.585 Milyem" },
    { orderNo: "1617388", materialNo: "AR001219-08Y", materialShortText: "8 YEŞİL İÇİ BOŞ ASTAR  (330 MİLYEM)" },
    { orderNo: "1617389", materialNo: "AR001253-09Y", materialShortText: "09 Yeşil Açık Derece _ İfraz için" },
    { orderNo: "1617391", materialNo: "AR001254-14Y", materialShortText: "14 Yeşil Açık Derece _ İfraz için" },
    { orderNo: "1617392", materialNo: "AR001255-21Y", materialShortText: "21 Yeşil Açık Derece _ İfraz için" },
    { orderNo: "1617393", materialNo: "YL000346-24Y", materialShortText: "Tel 800 mikron 9999,00 Milyem" },
    { orderNo: "1617395", materialNo: "YS000441-14Y", materialShortText: "İÇİ BOŞ MİDAS HALATLARI(584 MİLYEM)" },
    { orderNo: "1617396", materialNo: "YS000441-14Y", materialShortText: "İÇİ BOŞ MİDAS HALATLARI(584 MİLYEM)" },
    { orderNo: "1617397", materialNo: "YS000441-14Y", materialShortText: "İÇİ BOŞ MİDAS HALATLARI(584 MİLYEM)" },
    { orderNo: "1617398", materialNo: "YS000441-14Y", materialShortText: "İÇİ BOŞ MİDAS HALATLARI(584 MİLYEM)" },
    { orderNo: "1617399", materialNo: "YL001135-14Y", materialShortText: "Döküm İçin Standart Çubuk Tel 585 Milyem" },
    { orderNo: "1617400", materialNo: "AR000955-14Y", materialShortText: "14 YEŞİL DÖKÜM ÇUBUĞU  (585 MİLYEM)" },
    { orderNo: "1617402", materialNo: "AR001242-14Y", materialShortText: "14 YEŞİL DÖKÜM ÇUBUĞU (585 MİLYEM)" },
  ],
};

/**
 * Başlangıç örnek kuralları — Ekip toplantısında test edilip
 * malzeme özelinde düzenlenebilir.
 */
export const DEFAULT_MILYEM_RULES: MilyemMaterialRule[] = [
  {
    id: "rule-default",
    materialNo: "*",
    materialDescription: "Genel Varsayılan Kural (Özel kuralı olmayan malzemeler)",
    ruleType: "DIFF",
    minLimit: -0.5,
    maxLimit: 0.8,
    isActive: true,
    note: "Örnek genel tolerans — ekip onayı sonrası güncellenecektir.",
    updatedAt: "2025-12-15T09:00:00.000Z",
  },
  {
    id: "rule-ys000324-22y",
    materialNo: "YS000324-22Y",
    materialDescription: "İçiBoş Tvsz.Kynksz.Ast.500 mik 918 Milye",
    ruleType: "ABSOLUTE",
    minLimit: 917.5,
    maxLimit: 918.8,
    isActive: true,
    note: "Örnek sabit aralık kuralı (22 ayar içiboş astar)",
    updatedAt: "2025-12-15T09:00:00.000Z",
  },
  {
    id: "rule-ys000058-14y",
    materialNo: "YS000058-14Y",
    materialDescription: "Tvsz.Kynksz.Ast.500mik.585 Milyem",
    ruleType: "ABSOLUTE",
    minLimit: 584.7,
    maxLimit: 585.8,
    isActive: true,
    note: "Örnek sabit aralık kuralı (14 ayar standart astar)",
    updatedAt: "2025-12-15T09:00:00.000Z",
  },
  {
    id: "rule-ar001219-08y",
    materialNo: "AR001219-08Y",
    materialDescription: "8 YEŞİL İÇİ BOŞ ASTAR  (330 MİLYEM)",
    ruleType: "DIFF",
    minLimit: -0.5,
    maxLimit: 1.0,
    isActive: true,
    note: "Örnek fark bazlı kural (8 ayar astar)",
    updatedAt: "2025-12-15T09:00:00.000Z",
  },
];
