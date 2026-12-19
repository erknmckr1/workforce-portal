import { useState, useMemo, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  X,
  Search,
  Layers,
  Cpu,
  Users,
  Plus,
  Pencil,
  Trash2,
  RefreshCw,
  Clock,
  Tag,
  AlertTriangle,
  Check,
  Package,
  Monitor,
  LayoutGrid,
  PanelRightClose,
} from "lucide-react";
import apiClient from "@/lib/api";
import { toast } from "sonner";
import { useConfirm } from "@/providers/ConfirmProvider";

export interface OrmeTabloRow {
  id: number;
  kod: string;
  malzemeAciklamasi: string | null;
  eskiKod: string | null;
  isyeriNo: string | null;
  makineNo: string | null;
  yeniSetNo: number | null;
  yeniSetAciklama: string | null;
  personel: string | null;
  ormeSuresiDk1000gr: number | null;
  grupAdi: string | null;
  isActive: boolean;
  note: string | null;
  createdBy?: string | null;
  updatedBy?: string | null;
}

interface SetGroup {
  key: string;
  setNo: number | null;
  setAciklama: string;
  rows: OrmeTabloRow[];
  avgDuration: number | null;
}

interface WorkcenterGroup {
  isyeriNo: string;
  machines: string[];
  personelList: string[];
  grupList: string[];
  rows: OrmeTabloRow[];
  sets: SetGroup[];
  missingDurationCount: number;
  missingMachineCount: number;
  avgDuration: number | null;
}

interface FormState {
  id?: number;
  kod: string;
  malzemeAciklamasi: string;
  eskiKod: string;
  isyeriNo: string;
  makineNo: string;
  yeniSetNo: string;
  yeniSetAciklama: string;
  personel: string;
  ormeSuresiDk1000gr: string;
  grupAdi: string;
  note: string;
}

const EMPTY_FORM: FormState = {
  kod: "",
  malzemeAciklamasi: "",
  eskiKod: "",
  isyeriNo: "",
  makineNo: "",
  yeniSetNo: "",
  yeniSetAciklama: "",
  personel: "",
  ormeSuresiDk1000gr: "",
  grupAdi: "",
  note: "",
};

// Her personel/ekip için ayırt edici masa renk paleti
const DESK_PALETTES = [
  {
    topBar: "bg-blue-500",
    screenBg: "bg-blue-500/10 border-blue-500/25 text-blue-600 dark:text-blue-400",
    pill: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25",
    dot: "bg-blue-500",
  },
  {
    topBar: "bg-emerald-500",
    screenBg: "bg-emerald-500/10 border-emerald-500/25 text-emerald-600 dark:text-emerald-400",
    pill: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
    dot: "bg-emerald-500",
  },
  {
    topBar: "bg-violet-500",
    screenBg: "bg-violet-500/10 border-violet-500/25 text-violet-600 dark:text-violet-400",
    pill: "bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/25",
    dot: "bg-violet-500",
  },
  {
    topBar: "bg-amber-500",
    screenBg: "bg-amber-500/10 border-amber-500/25 text-amber-600 dark:text-amber-400",
    pill: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25",
    dot: "bg-amber-500",
  },
  {
    topBar: "bg-rose-500",
    screenBg: "bg-rose-500/10 border-rose-500/25 text-rose-600 dark:text-rose-400",
    pill: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25",
    dot: "bg-rose-500",
  },
  {
    topBar: "bg-cyan-500",
    screenBg: "bg-cyan-500/10 border-cyan-500/25 text-cyan-600 dark:text-cyan-400",
    pill: "bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/25",
    dot: "bg-cyan-500",
  },
  {
    topBar: "bg-orange-500",
    screenBg: "bg-orange-500/10 border-orange-500/25 text-orange-600 dark:text-orange-400",
    pill: "bg-orange-500/10 text-orange-700 dark:text-orange-300 border-orange-500/25",
    dot: "bg-orange-500",
  },
  {
    topBar: "bg-teal-500",
    screenBg: "bg-teal-500/10 border-teal-500/25 text-teal-600 dark:text-teal-400",
    pill: "bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/25",
    dot: "bg-teal-500",
  },
  {
    topBar: "bg-pink-500",
    screenBg: "bg-pink-500/10 border-pink-500/25 text-pink-600 dark:text-pink-400",
    pill: "bg-pink-500/10 text-pink-700 dark:text-pink-300 border-pink-500/25",
    dot: "bg-pink-500",
  },
  {
    topBar: "bg-indigo-500",
    screenBg: "bg-indigo-500/10 border-indigo-500/25 text-indigo-600 dark:text-indigo-400",
    pill: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/25",
    dot: "bg-indigo-500",
  },
];

const numberFmt = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });

interface OrmeGrupSetModalProps {
  open: boolean;
  onClose: () => void;
}

export default function OrmeGrupSetModal({ open, onClose }: OrmeGrupSetModalProps) {
  const queryClient = useQueryClient();
  const { confirm } = useConfirm();

  const [globalSearch, setGlobalSearch] = useState("");
  const [personelFilter, setPersonelFilter] = useState("");
  const [grupFilter, setGrupFilter] = useState("");
  const [onlyWarnings, setOnlyWarnings] = useState(false);

  // Seçili masa (null ise tüm ekran masa salonu olarak geniş görünür)
  const [selectedIsyeri, setSelectedIsyeri] = useState<string | null>(null);
  const [selectedSetKey, setSelectedSetKey] = useState<string>("ALL");
  const [detailSearch, setDetailSearch] = useState("");

  // İşyeri toplu düzenleme state'i
  const [isBulkEditing, setIsBulkEditing] = useState(false);
  const [bulkMakineNo, setBulkMakineNo] = useState("");
  const [bulkPersonel, setBulkPersonel] = useState("");
  const [bulkGrupAdi, setBulkGrupAdi] = useState("");

  // Tekil YZ ekle / düzenle alt modalı
  const [formOpen, setFormOpen] = useState(false);
  const [formState, setFormState] = useState<FormState>(EMPTY_FORM);

  const {
    data: rows = [],
    isLoading,
    isError,
    error,
    isFetching,
    refetch,
  } = useQuery<OrmeTabloRow[]>({
    queryKey: ["orme-tablo"],
    queryFn: async () => {
      const res = await apiClient.get("/orme-tablo");
      return res.data?.data || [];
    },
    enabled: open,
    staleTime: 1000 * 60 * 2,
  });

  // ESC ile katmanlı kapatma (Form -> Masa Detayı -> Ana Modal)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (formOpen) {
          setFormOpen(false);
        } else if (selectedIsyeri) {
          setSelectedIsyeri(null);
          setIsBulkEditing(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, formOpen, selectedIsyeri, onClose]);

  // Tüm benzersiz filtre seçenekleri + personel renk haritası
  const filterOptions = useMemo(() => {
    const personels = new Set<string>();
    const grups = new Set<string>();
    const isyeris = new Set<string>();

    for (const r of rows) {
      if (r.personel) personels.add(r.personel);
      if (r.grupAdi) grups.add(r.grupAdi);
      if (r.isyeriNo) isyeris.add(r.isyeriNo);
    }

    const sortedPersonels = Array.from(personels).sort((a, b) =>
      a.localeCompare(b, "tr")
    );
    const paletteMap = new Map<string, (typeof DESK_PALETTES)[number]>();
    sortedPersonels.forEach((p, idx) => {
      paletteMap.set(p, DESK_PALETTES[idx % DESK_PALETTES.length]);
    });

    return {
      personels: sortedPersonels,
      grups: Array.from(grups).sort((a, b) => a.localeCompare(b, "tr")),
      isyeris: Array.from(isyeris).sort((a, b) => a.localeCompare(b, "tr")),
      paletteMap,
    };
  }, [rows]);

  const getPalette = (personel?: string) => {
    if (!personel) return DESK_PALETTES[0];
    return filterOptions.paletteMap.get(personel) || DESK_PALETTES[0];
  };

  // İşyeri No bazında gruplama
  const workcenters = useMemo<WorkcenterGroup[]>(() => {
    const map = new Map<string, OrmeTabloRow[]>();
    for (const r of rows) {
      const key = r.isyeriNo?.trim() || "(İşyeri Yok)";
      const list = map.get(key);
      if (list) list.push(r);
      else map.set(key, [r]);
    }

    const result: WorkcenterGroup[] = [];
    for (const [isyeriNo, list] of map.entries()) {
      const machineSet = new Set<string>();
      const personelSet = new Set<string>();
      const grupSet = new Set<string>();
      const setMap = new Map<
        string,
        { setNo: number | null; setAciklama: string; rows: OrmeTabloRow[] }
      >();

      let missingDurationCount = 0;
      let missingMachineCount = 0;
      let durSum = 0;
      let durCount = 0;

      for (const r of list) {
        if (r.makineNo) machineSet.add(r.makineNo);
        else missingMachineCount++;

        if (r.personel) personelSet.add(r.personel);
        if (r.grupAdi) grupSet.add(r.grupAdi);

        if (r.ormeSuresiDk1000gr !== null && r.ormeSuresiDk1000gr !== undefined) {
          durSum += Number(r.ormeSuresiDk1000gr);
          durCount++;
        } else {
          missingDurationCount++;
        }

        const setKey =
          r.yeniSetNo !== null && r.yeniSetNo !== undefined
            ? String(r.yeniSetNo)
            : `NOSET:${r.yeniSetAciklama || "(Set Yok)"}`;
        const existingSet = setMap.get(setKey);
        if (existingSet) {
          existingSet.rows.push(r);
        } else {
          setMap.set(setKey, {
            setNo: r.yeniSetNo,
            setAciklama: r.yeniSetAciklama || "(Set Açıklaması Yok)",
            rows: [r],
          });
        }
      }

      const sets: SetGroup[] = Array.from(setMap.entries())
        .map(([key, s]) => {
          const validDurs = s.rows
            .map((x) => x.ormeSuresiDk1000gr)
            .filter((x): x is number => x !== null && x !== undefined);
          return {
            key,
            setNo: s.setNo,
            setAciklama: s.setAciklama,
            rows: s.rows.sort((a, b) => a.kod.localeCompare(b.kod, "tr")),
            avgDuration:
              validDurs.length > 0
                ? validDurs.reduce((acc, v) => acc + Number(v), 0) / validDurs.length
                : null,
          };
        })
        .sort((a, b) => {
          if (a.setNo !== null && b.setNo !== null) return a.setNo - b.setNo;
          if (a.setNo !== null) return -1;
          if (b.setNo !== null) return 1;
          return a.setAciklama.localeCompare(b.setAciklama, "tr");
        });

      result.push({
        isyeriNo,
        machines: Array.from(machineSet),
        personelList: Array.from(personelSet),
        grupList: Array.from(grupSet),
        rows: list,
        sets,
        missingDurationCount,
        missingMachineCount,
        avgDuration: durCount > 0 ? durSum / durCount : null,
      });
    }

    return result.sort((a, b) => a.isyeriNo.localeCompare(b.isyeriNo, "tr"));
  }, [rows]);

  // Masa salonu filtreleme + arama eşleşme sayacı
  const filteredWorkcenters = useMemo(() => {
    const q = globalSearch.trim().toLocaleLowerCase("tr-TR");
    return workcenters
      .map((wc) => {
        if (personelFilter && !wc.personelList.includes(personelFilter)) {
          return null;
        }
        if (grupFilter === "__NONE__") {
          if (wc.grupList.length > 0) return null;
        } else if (grupFilter && !wc.grupList.includes(grupFilter)) {
          return null;
        }
        if (
          onlyWarnings &&
          wc.missingDurationCount === 0 &&
          wc.missingMachineCount === 0
        ) {
          return null;
        }
        if (!q) {
          return { wc, matchedYzCount: 0 };
        }

        const headerMatch =
          wc.isyeriNo.toLocaleLowerCase("tr-TR").includes(q) ||
          wc.machines.some((m) => m.toLocaleLowerCase("tr-TR").includes(q)) ||
          wc.personelList.some((p) => p.toLocaleLowerCase("tr-TR").includes(q)) ||
          wc.grupList.some((g) => g.toLocaleLowerCase("tr-TR").includes(q)) ||
          wc.sets.some(
            (s) =>
              (s.setNo !== null && String(s.setNo).includes(q)) ||
              s.setAciklama.toLocaleLowerCase("tr-TR").includes(q)
          );

        const matchedYzCount = wc.rows.filter(
          (r) =>
            r.kod.toLocaleLowerCase("tr-TR").includes(q) ||
            (r.eskiKod && r.eskiKod.toLocaleLowerCase("tr-TR").includes(q)) ||
            (r.malzemeAciklamasi &&
              r.malzemeAciklamasi.toLocaleLowerCase("tr-TR").includes(q))
        ).length;

        if (!headerMatch && matchedYzCount === 0) return null;
        return { wc, matchedYzCount };
      })
      .filter(
        (item): item is { wc: WorkcenterGroup; matchedYzCount: number } =>
          item !== null
      );
  }, [workcenters, globalSearch, personelFilter, grupFilter, onlyWarnings]);

  const activeWorkcenter = useMemo(
    () => workcenters.find((w) => w.isyeriNo === selectedIsyeri) || null,
    [workcenters, selectedIsyeri]
  );

  // Seçili masadaki setler & YZ satırları
  const visibleSets = useMemo(() => {
    if (!activeWorkcenter) return [];
    const q = detailSearch.trim().toLocaleLowerCase("tr-TR");

    return activeWorkcenter.sets
      .filter((s) => selectedSetKey === "ALL" || s.key === selectedSetKey)
      .map((s) => {
        if (!q) return s;
        const matched = s.rows.filter(
          (r) =>
            r.kod.toLocaleLowerCase("tr-TR").includes(q) ||
            (r.eskiKod && r.eskiKod.toLocaleLowerCase("tr-TR").includes(q)) ||
            (r.malzemeAciklamasi &&
              r.malzemeAciklamasi.toLocaleLowerCase("tr-TR").includes(q)) ||
            (r.makineNo && r.makineNo.toLocaleLowerCase("tr-TR").includes(q))
        );
        return { ...s, rows: matched };
      })
      .filter((s) => s.rows.length > 0 || !q);
  }, [activeWorkcenter, selectedSetKey, detailSearch]);

  // Genel özet istatistikler
  const totalStats = useMemo(() => {
    let setCount = 0;
    let warningDesks = 0;
    for (const w of workcenters) {
      setCount += w.sets.length;
      if (w.missingDurationCount > 0 || w.missingMachineCount > 0) {
        warningDesks++;
      }
    }
    return {
      workcenterCount: workcenters.length,
      setCount,
      yzCount: rows.length,
      warningDesks,
    };
  }, [workcenters, rows.length]);

  // Personel başına masa adedi
  const personelDeskCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const w of workcenters) {
      for (const p of w.personelList) {
        counts.set(p, (counts.get(p) || 0) + 1);
      }
    }
    return counts;
  }, [workcenters]);

  // --- MUTATIONS ---
  const saveMutation = useMutation({
    mutationFn: async (payload: FormState) => {
      const body = {
        kod: payload.kod,
        malzemeAciklamasi: payload.malzemeAciklamasi,
        eskiKod: payload.eskiKod,
        isyeriNo: payload.isyeriNo,
        makineNo: payload.makineNo,
        yeniSetNo: payload.yeniSetNo,
        yeniSetAciklama: payload.yeniSetAciklama,
        personel: payload.personel,
        ormeSuresiDk1000gr: payload.ormeSuresiDk1000gr,
        grupAdi: payload.grupAdi,
        note: payload.note,
      };
      if (payload.id) {
        const res = await apiClient.put(`/orme-tablo/${payload.id}`, body);
        return res.data;
      }
      const res = await apiClient.post("/orme-tablo", body);
      return res.data;
    },
    onSuccess: (res, vars) => {
      toast.success(res?.message || "Kayıt kaydedildi.");
      queryClient.invalidateQueries({ queryKey: ["orme-tablo"] });
      setFormOpen(false);
      if (vars.isyeriNo.trim()) {
        setSelectedIsyeri(vars.isyeriNo.trim().toUpperCase());
      }
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || "Kayıt kaydedilemedi.");
    },
  });

  const bulkWorkcenterMutation = useMutation({
    mutationFn: async (payload: {
      isyeriNo: string;
      makineNo: string;
      personel: string;
      grupAdi: string;
    }) => {
      const res = await apiClient.patch("/orme-tablo/bulk-workcenter", payload);
      return res.data;
    },
    onSuccess: (res) => {
      toast.success(res?.message || "İşyeri bilgileri güncellendi.");
      queryClient.invalidateQueries({ queryKey: ["orme-tablo"] });
      setIsBulkEditing(false);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || "Toplu güncelleme başarısız.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await apiClient.delete(`/orme-tablo/${id}`);
      return res.data;
    },
    onSuccess: (res) => {
      toast.success(res?.message || "Kayıt silindi.");
      queryClient.invalidateQueries({ queryKey: ["orme-tablo"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || "Kayıt silinemedi.");
    },
  });

  const handleOpenNewForm = (prefill?: Partial<FormState>) => {
    setFormState({
      ...EMPTY_FORM,
      ...(prefill || {}),
    });
    setFormOpen(true);
  };

  const handleOpenEditForm = (row: OrmeTabloRow) => {
    setFormState({
      id: row.id,
      kod: row.kod || "",
      malzemeAciklamasi: row.malzemeAciklamasi || "",
      eskiKod: row.eskiKod || "",
      isyeriNo: row.isyeriNo || "",
      makineNo: row.makineNo || "",
      yeniSetNo:
        row.yeniSetNo !== null && row.yeniSetNo !== undefined
          ? String(row.yeniSetNo)
          : "",
      yeniSetAciklama: row.yeniSetAciklama || "",
      personel: row.personel || "",
      ormeSuresiDk1000gr:
        row.ormeSuresiDk1000gr !== null && row.ormeSuresiDk1000gr !== undefined
          ? String(row.ormeSuresiDk1000gr)
          : "",
      grupAdi: row.grupAdi || "",
      note: row.note || "",
    });
    setFormOpen(true);
  };

  const handleDeleteRow = async (row: OrmeTabloRow) => {
    const ok = await confirm({
      title: "YZ Kaydını Sil",
      description: `"${row.kod}" (${row.malzemeAciklamasi || "Açıklamasız"}) kaydını örme tablosundan silmek istediğinize emin misiniz?`,
      confirmText: "Evet, Sil",
      cancelText: "Vazgeç",
      variant: "destructive",
    });
    if (ok) {
      deleteMutation.mutate(row.id);
    }
  };

  const startBulkEdit = () => {
    if (!activeWorkcenter) return;
    setBulkMakineNo(activeWorkcenter.machines.join(" / "));
    setBulkPersonel(activeWorkcenter.personelList[0] || "");
    setBulkGrupAdi(activeWorkcenter.grupList[0] || "");
    setIsBulkEditing(true);
  };

  const handleBulkSave = () => {
    if (!activeWorkcenter) return;
    bulkWorkcenterMutation.mutate({
      isyeriNo: activeWorkcenter.isyeriNo,
      makineNo: bulkMakineNo.trim(),
      personel: bulkPersonel.trim(),
      grupAdi: bulkGrupAdi.trim(),
    });
  };

  const handleSelectDesk = (isyeriNo: string) => {
    if (selectedIsyeri === isyeriNo) {
      setSelectedIsyeri(null);
      setIsBulkEditing(false);
      return;
    }
    setSelectedIsyeri(isyeriNo);
    setSelectedSetKey("ALL");
    setDetailSearch("");
    setIsBulkEditing(false);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-2 sm:p-3 animate-in fade-in duration-150">
      <div className="w-[98vw] max-w-[1750px] h-[94vh] bg-card border border-border rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* MODAL ÜST BAR */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-border bg-muted/30 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 shrink-0">
              <LayoutGrid size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-black uppercase tracking-tight">
                  Gruplama &amp; Set Yönetimi
                </h2>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                  {totalStats.workcenterCount} Masa (İşyeri)
                </span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                  {totalStats.setCount} Set
                </span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  {numberFmt.format(totalStats.yzCount)} YZ Kodu
                </span>
              </div>
              <p className="text-xs text-muted-foreground truncate">
                Her kutu bir İşyeri No / Makine istasyonunu temsil eder — detayı görmek için herhangi bir masaya tıklayın
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                handleOpenNewForm(
                  activeWorkcenter
                    ? {
                        isyeriNo: activeWorkcenter.isyeriNo,
                        makineNo: activeWorkcenter.machines[0] || "",
                        personel: activeWorkcenter.personelList[0] || "",
                        grupAdi: activeWorkcenter.grupList[0] || "",
                      }
                    : undefined
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
            >
              <Plus size={15} />
              Yeni YZ Ekle
            </button>
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              title="Listeyi Yenile"
              className="p-2 rounded-xl border border-border bg-background hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={16} className={isFetching ? "animate-spin" : ""} />
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Kapat (ESC)"
              className="p-2 rounded-xl border border-border bg-background hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30 text-muted-foreground transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* ÜST FİLTRE & PERSONEL ŞERİDİ */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-border bg-background/60 shrink-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {/* Arama Kutusu */}
            <div className="relative flex-1 min-w-[230px] max-w-md">
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="İşyeri (IY0004), makine (55), YZ kodu, eski kod veya set ara..."
                className="w-full pl-9 pr-8 py-1.5 text-xs rounded-xl bg-card border border-border focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
              {globalSearch && (
                <button
                  type="button"
                  onClick={() => setGlobalSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Grup Filtresi */}
            <select
              value={grupFilter}
              onChange={(e) => setGrupFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-xl bg-card border border-border focus:outline-none focus:border-blue-500"
            >
              <option value="">Tüm Gruplar</option>
              <option value="__NONE__">Grupsuz</option>
              {filterOptions.grups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>

            {/* Sadece Eksikliler Toggle */}
            <button
              type="button"
              onClick={() => setOnlyWarnings((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                onlyWarnings
                  ? "bg-amber-500 text-white border-amber-500"
                  : "bg-card text-muted-foreground border-border hover:border-amber-500/40 hover:text-foreground"
              }`}
            >
              <AlertTriangle size={13} />
              Eksik Süre / Makine ({totalStats.warningDesks})
            </button>

            <div className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
              <span>
                <strong className="text-foreground">{filteredWorkcenters.length}</strong> /{" "}
                {totalStats.workcenterCount} masa
              </span>
              {(globalSearch || personelFilter || grupFilter || onlyWarnings) && (
                <button
                  type="button"
                  onClick={() => {
                    setGlobalSearch("");
                    setPersonelFilter("");
                    setGrupFilter("");
                    setOnlyWarnings(false);
                  }}
                  className="text-blue-600 dark:text-blue-400 hover:underline font-bold cursor-pointer"
                >
                  Temizle
                </button>
              )}
            </div>
          </div>

          {/* Personel Renkli Hızlı Filtre Chip'leri */}
          <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setPersonelFilter("")}
              className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                personelFilter === ""
                  ? "bg-foreground text-background border-foreground"
                  : "bg-card text-muted-foreground border-border hover:text-foreground"
              }`}
            >
              Tüm Ekipler ({totalStats.workcenterCount})
            </button>
            {filterOptions.personels.map((p) => {
              const pal = getPalette(p);
              const active = personelFilter === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPersonelFilter(active ? "" : p)}
                  className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                    active
                      ? `${pal.pill} ring-2 ring-offset-1 ring-offset-background ring-current`
                      : "bg-card text-muted-foreground border-border hover:text-foreground"
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${pal.dot}`} />
                  {p}
                  <span className="opacity-70">({personelDeskCounts.get(p) || 0})</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* ANA ALAN: İNTERNET KAFE MASA SALONU + SAĞ DETAY PANELİ */}
        <div className="flex-1 flex min-h-0 overflow-hidden bg-muted/20">
          {/* MASA SALONU (GRID) */}
          <div className="flex-1 overflow-y-auto custom-scrollbar p-3 sm:p-4">
            {isLoading ? (
              <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                Örme masaları yükleniyor...
              </div>
            ) : isError ? (
              <div className="max-w-md mx-auto mt-12 p-5 rounded-2xl bg-destructive/10 border border-destructive/30 text-destructive text-xs space-y-2.5">
                <div className="font-bold flex items-center gap-1.5 text-sm">
                  <AlertTriangle size={16} />
                  Veriler yüklenemedi
                </div>
                <p className="opacity-90">
                  {(error as any)?.response?.data?.message ||
                    (error as any)?.message ||
                    "Sunucu ile bağlantı kurulamadı."}
                </p>
                <button
                  type="button"
                  onClick={() => refetch()}
                  className="px-3 py-1.5 rounded-lg bg-destructive text-white font-bold text-xs cursor-pointer"
                >
                  Tekrar Dene
                </button>
              </div>
            ) : filteredWorkcenters.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-muted-foreground gap-2">
                <Monitor size={36} className="opacity-25" />
                <p className="text-sm font-medium">
                  Filtreyle eşleşen işyeri masası bulunamadı.
                </p>
              </div>
            ) : (
              <div
                className={`grid gap-2.5 ${
                  activeWorkcenter
                    ? "grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
                    : "grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7"
                }`}
              >
                {filteredWorkcenters.map(({ wc, matchedYzCount }) => {
                  const isSelected = wc.isyeriNo === selectedIsyeri;
                  const pal = getPalette(wc.personelList[0]);
                  const hasWarning =
                    wc.missingDurationCount > 0 || wc.missingMachineCount > 0;
                  const previewSets = wc.sets
                    .slice(0, 2)
                    .map((s) => s.setAciklama)
                    .join(", ");

                  return (
                    <button
                      key={wc.isyeriNo}
                      type="button"
                      onClick={() => handleSelectDesk(wc.isyeriNo)}
                      className={`group relative flex flex-col text-left rounded-2xl border overflow-hidden transition-all cursor-pointer select-none ${
                        isSelected
                          ? "bg-card border-blue-500 ring-2 ring-blue-500/40 shadow-lg scale-[1.01]"
                          : "bg-card border-border/80 hover:border-primary/50 hover:shadow-md hover:-translate-y-0.5"
                      }`}
                    >
                      {/* Masa Üst LED Şeridi */}
                      <div className={`h-1.5 w-full ${pal.topBar}`} />

                      <div className="p-3 flex flex-col flex-1 gap-2">
                        {/* Üst Satır: Monitör İkonu + İşyeri No + Uyarı */}
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <div
                              className={`p-1.5 rounded-lg border shrink-0 ${pal.screenBg}`}
                            >
                              <Monitor size={14} />
                            </div>
                            <span className="font-mono font-black text-sm tracking-tight text-foreground truncate">
                              {wc.isyeriNo}
                            </span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {matchedYzCount > 0 && (
                              <span className="text-[10px] font-black px-1.5 py-0.5 rounded-md bg-emerald-500 text-white">
                                {matchedYzCount} YZ
                              </span>
                            )}
                            {hasWarning && (
                              <span
                                title={`Eksik süre: ${wc.missingDurationCount}, Eksik makine: ${wc.missingMachineCount}`}
                                className="text-amber-500"
                              >
                                <AlertTriangle size={13} />
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Makine "Ekranı" Kutusu */}
                        <div className="px-2 py-1.5 rounded-lg bg-muted/70 border border-border/60 flex items-center gap-1.5 min-w-0">
                          <Cpu size={12} className="text-blue-500 shrink-0" />
                          <span className="font-mono text-[11px] font-bold text-foreground truncate">
                            {wc.machines.length > 0
                              ? `M: ${wc.machines.join(" / ")}`
                              : "Makine Yok"}
                          </span>
                        </div>

                        {/* Set Önizleme Metni */}
                        <div
                          className="text-[11px] text-muted-foreground line-clamp-1 leading-tight min-h-[15px]"
                          title={wc.sets.map((s) => s.setAciklama).join(", ")}
                        >
                          {previewSets}
                          {wc.sets.length > 2 ? ` +${wc.sets.length - 2}` : ""}
                        </div>

                        {/* Grup Adı Rozeti (varsa) */}
                        {wc.grupList.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-500/20 truncate max-w-full">
                              {wc.grupList.join(", ")}
                            </span>
                          </div>
                        )}

                        {/* Alt İstatistik Çubuğu */}
                        <div className="mt-auto pt-2 border-t border-border/60 flex items-center justify-between gap-1 text-[11px]">
                          <span
                            className={`px-1.5 py-0.5 rounded-md border font-bold text-[10px] truncate max-w-[90px] ${pal.pill}`}
                          >
                            {wc.personelList.join(", ") || "-"}
                          </span>
                          <span className="font-bold text-muted-foreground whitespace-nowrap">
                            <strong className="text-foreground">{wc.sets.length}</strong> Set ·{" "}
                            <strong className="text-foreground">{wc.rows.length}</strong> YZ
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* SAĞ SLIDE-OVER DETAY PANELİ (BİR MASAYA TIKLANINCA AÇILIR) */}
          {activeWorkcenter && (
            <section className="w-full md:w-[540px] lg:w-[660px] xl:w-[760px] shrink-0 border-l border-border bg-card flex flex-col min-h-0 shadow-2xl animate-in slide-in-from-right-4 duration-150">
              {/* Masa Detay Üst Bar */}
              <div className="p-4 border-b border-border bg-muted/25 shrink-0 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <div
                      className={`p-2 rounded-xl border ${
                        getPalette(activeWorkcenter.personelList[0]).screenBg
                      }`}
                    >
                      <Monitor size={18} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-lg font-black tracking-tight">
                          {activeWorkcenter.isyeriNo}
                        </span>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-muted border border-border">
                          {activeWorkcenter.sets.length} Set · {activeWorkcenter.rows.length} YZ
                        </span>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap mt-1 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <Cpu size={12} className="text-blue-500" />
                          <strong className="font-mono text-foreground">
                            {activeWorkcenter.machines.join(" / ") || "Makine Tanımsız"}
                          </strong>
                        </span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <Users size={12} className="text-emerald-500" />
                          <strong className="text-foreground">
                            {activeWorkcenter.personelList.join(", ") || "-"}
                          </strong>
                        </span>
                        {activeWorkcenter.grupList.length > 0 && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1 text-violet-600 dark:text-violet-400 font-bold">
                              <Tag size={12} />
                              {activeWorkcenter.grupList.join(", ")}
                            </span>
                          </>
                        )}
                        {activeWorkcenter.avgDuration !== null && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock size={12} className="text-amber-500" />
                              Ort.{" "}
                              <strong className="text-foreground">
                                {numberFmt.format(activeWorkcenter.avgDuration)} dk/kg
                              </strong>
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedIsyeri(null);
                      setIsBulkEditing(false);
                    }}
                    title="Detay Panelini Kapat"
                    className="p-1.5 rounded-lg border border-border bg-background hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
                  >
                    <PanelRightClose size={16} />
                  </button>
                </div>

                {/* Aksiyon Butonları */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={
                      isBulkEditing ? () => setIsBulkEditing(false) : startBulkEdit
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Pencil size={13} />
                    {isBulkEditing ? "Toplu Düzenlemeyi Kapat" : "Masayı Toplu Düzenle"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleOpenNewForm({
                        isyeriNo: activeWorkcenter.isyeriNo,
                        makineNo: activeWorkcenter.machines[0] || "",
                        personel: activeWorkcenter.personelList[0] || "",
                        grupAdi: activeWorkcenter.grupList[0] || "",
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Plus size={13} />
                    Bu Masaya YZ Ekle
                  </button>

                  <div className="relative ml-auto w-full sm:w-52">
                    <Search
                      size={13}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
                    />
                    <input
                      type="text"
                      value={detailSearch}
                      onChange={(e) => setDetailSearch(e.target.value)}
                      placeholder="Bu masada YZ / açıklama ara..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-background border border-border focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                {/* Masa Toplu Düzenleme Formu */}
                {isBulkEditing && (
                  <div className="p-3 rounded-xl bg-blue-500/5 border border-blue-500/25 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                        Makine No (Tüm {activeWorkcenter.rows.length} YZ)
                      </label>
                      <input
                        type="text"
                        value={bulkMakineNo}
                        onChange={(e) => setBulkMakineNo(e.target.value)}
                        placeholder="örn. 55-56-57-59-60"
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-background border border-border focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                        Personel
                      </label>
                      <input
                        type="text"
                        list="orme-personel-list"
                        value={bulkPersonel}
                        onChange={(e) => setBulkPersonel(e.target.value)}
                        placeholder="örn. SK-ÖÖ-SÇ"
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-background border border-border focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                        Grup Adı
                      </label>
                      <input
                        type="text"
                        list="orme-grup-list"
                        value={bulkGrupAdi}
                        onChange={(e) => setBulkGrupAdi(e.target.value)}
                        placeholder="örn. İçi Boş / Top Grubu"
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-background border border-border focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div className="sm:col-span-3 flex justify-end">
                      <button
                        type="button"
                        onClick={handleBulkSave}
                        disabled={bulkWorkcenterMutation.isPending}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Check size={14} />
                        {bulkWorkcenterMutation.isPending
                          ? "Kaydediliyor..."
                          : `${activeWorkcenter.isyeriNo} Masasına Uygula`}
                      </button>
                    </div>
                  </div>
                )}

                {/* Set Filtre Chip'leri */}
                {activeWorkcenter.sets.length > 1 && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setSelectedSetKey("ALL")}
                      className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                        selectedSetKey === "ALL"
                          ? "bg-foreground text-background border-foreground"
                          : "bg-background text-muted-foreground border-border hover:text-foreground"
                      }`}
                    >
                      Tüm Setler ({activeWorkcenter.sets.length})
                    </button>
                    {activeWorkcenter.sets.map((s) => (
                      <button
                        key={s.key}
                        type="button"
                        onClick={() => setSelectedSetKey(s.key)}
                        className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                          selectedSetKey === s.key
                            ? "bg-amber-500 text-white border-amber-500"
                            : "bg-background text-muted-foreground border-border hover:border-amber-500/40 hover:text-foreground"
                        }`}
                      >
                        {s.setNo !== null ? `Set ${s.setNo}` : "Set Yok"} ·{" "}
                        {s.setAciklama} ({s.rows.length})
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* SET BAZLI YZ TABLOLARI */}
              <div className="flex-1 overflow-y-auto custom-scrollbar p-3.5 space-y-3.5 bg-background/50">
                {visibleSets.length === 0 ? (
                  <div className="py-12 text-center text-xs text-muted-foreground">
                    Bu filtreyle eşleşen YZ kaydı bulunamadı.
                  </div>
                ) : (
                  visibleSets.map((setGroup) => (
                    <div
                      key={setGroup.key}
                      className="rounded-xl border border-border bg-card overflow-hidden shadow-xs"
                    >
                      {/* Set Başlığı */}
                      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-amber-500/8 border-b border-border">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[11px] font-black px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                            {setGroup.setNo !== null
                              ? `SET ${setGroup.setNo}`
                              : "SET YOK"}
                          </span>
                          <span className="text-xs font-bold text-foreground">
                            {setGroup.setAciklama}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            · {setGroup.rows.length} YZ
                          </span>
                          {setGroup.avgDuration !== null && (
                            <span className="text-[11px] text-muted-foreground">
                              ·{" "}
                              <strong className="text-foreground">
                                {numberFmt.format(setGroup.avgDuration)} dk/kg
                              </strong>
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            handleOpenNewForm({
                              isyeriNo: activeWorkcenter.isyeriNo,
                              makineNo:
                                setGroup.rows[0]?.makineNo ||
                                activeWorkcenter.machines[0] ||
                                "",
                              personel:
                                setGroup.rows[0]?.personel ||
                                activeWorkcenter.personelList[0] ||
                                "",
                              grupAdi:
                                setGroup.rows[0]?.grupAdi ||
                                activeWorkcenter.grupList[0] ||
                                "",
                              yeniSetNo:
                                setGroup.setNo !== null
                                  ? String(setGroup.setNo)
                                  : "",
                              yeniSetAciklama:
                                setGroup.setAciklama !== "(Set Açıklaması Yok)"
                                  ? setGroup.setAciklama
                                  : "",
                              ormeSuresiDk1000gr:
                                setGroup.avgDuration !== null
                                  ? String(Number(setGroup.avgDuration.toFixed(2)))
                                  : "",
                            })
                          }
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold text-amber-700 dark:text-amber-300 hover:bg-amber-500/15 transition-colors cursor-pointer"
                        >
                          <Plus size={12} />
                          Sete YZ Ekle
                        </button>
                      </div>

                      {/* YZ Satırları */}
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs border-collapse">
                          <thead>
                            <tr className="bg-muted/40 text-muted-foreground border-b border-border text-[11px]">
                              <th className="text-left font-bold px-2.5 py-1.5 w-26">
                                YZ Kodu
                              </th>
                              <th className="text-left font-bold px-2.5 py-1.5">
                                Malzeme / Eski Kod
                              </th>
                              <th className="text-left font-bold px-2.5 py-1.5 w-28">
                                Makine
                              </th>
                              <th className="text-right font-bold px-2.5 py-1.5 w-24">
                                Süre
                              </th>
                              <th className="text-right font-bold px-2.5 py-1.5 w-16">
                                İşlem
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/60">
                            {setGroup.rows.map((row) => (
                              <tr
                                key={row.id}
                                className="hover:bg-muted/30 transition-colors"
                              >
                                <td className="px-2.5 py-2 font-mono font-bold text-blue-600 dark:text-blue-400 whitespace-nowrap align-top">
                                  <div className="flex items-center gap-1">
                                    <Package size={11} className="opacity-60 shrink-0" />
                                    {row.kod}
                                  </div>
                                </td>
                                <td className="px-2.5 py-2 align-top">
                                  <div className="font-medium text-foreground leading-snug">
                                    {row.malzemeAciklamasi || (
                                      <span className="text-muted-foreground italic">
                                        Açıklama yok
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2 mt-0.5 text-[10px] text-muted-foreground">
                                    {row.eskiKod && (
                                      <span className="font-mono">
                                        Eski: {row.eskiKod}
                                      </span>
                                    )}
                                    {row.note && <span>· Not: {row.note}</span>}
                                  </div>
                                </td>
                                <td className="px-2.5 py-2 whitespace-nowrap align-top">
                                  {row.makineNo ? (
                                    <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20">
                                      {row.makineNo}
                                    </span>
                                  ) : (
                                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                      Tanımsız
                                    </span>
                                  )}
                                </td>
                                <td className="px-2.5 py-2 text-right font-mono whitespace-nowrap align-top">
                                  {row.ormeSuresiDk1000gr !== null &&
                                  row.ormeSuresiDk1000gr !== undefined ? (
                                    <span className="font-bold">
                                      {numberFmt.format(Number(row.ormeSuresiDk1000gr))} dk
                                    </span>
                                  ) : (
                                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                      Eksik
                                    </span>
                                  )}
                                </td>
                                <td className="px-2.5 py-2 text-right whitespace-nowrap align-top">
                                  <div className="inline-flex items-center gap-0.5">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEditForm(row)}
                                      title="Düzenle"
                                      className="p-1 rounded-md text-muted-foreground hover:text-blue-600 hover:bg-blue-500/10 transition-colors cursor-pointer"
                                    >
                                      <Pencil size={13} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteRow(row)}
                                      title="Sil"
                                      className="p-1 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          )}
        </div>

        {/* Datalist yardımcıları */}
        <datalist id="orme-isyeri-list">
          {filterOptions.isyeris.map((i) => (
            <option key={i} value={i} />
          ))}
        </datalist>
        <datalist id="orme-personel-list">
          {filterOptions.personels.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
        <datalist id="orme-grup-list">
          {filterOptions.grups.map((g) => (
            <option key={g} value={g} />
          ))}
        </datalist>

        {/* ALT MODAL: YENİ YZ EKLE / DÜZENLE */}
        {formOpen && (
          <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
            <div className="w-full max-w-xl bg-card border border-border rounded-2xl shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-border bg-muted/30">
                <div className="flex items-center gap-2">
                  <Layers size={16} className="text-blue-500" />
                  <h3 className="text-sm font-black uppercase tracking-tight">
                    {formState.id
                      ? `YZ Kaydını Düzenle (${formState.kod})`
                      : "Yeni YZ Kaydı Ekle"}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveMutation.mutate(formState);
                }}
                className="p-5 space-y-3.5"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                      YZ Kodu *
                    </label>
                    <input
                      type="text"
                      required
                      value={formState.kod}
                      onChange={(e) =>
                        setFormState({ ...formState, kod: e.target.value.toUpperCase() })
                      }
                      placeholder="örn. YZ011250"
                      className="w-full px-3 py-2 text-xs font-mono font-bold rounded-xl bg-background border border-border focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                      Eski Kod
                    </label>
                    <input
                      type="text"
                      value={formState.eskiKod}
                      onChange={(e) =>
                        setFormState({ ...formState, eskiKod: e.target.value })
                      }
                      placeholder="örn. BL-200"
                      className="w-full px-3 py-2 text-xs font-mono rounded-xl bg-background border border-border focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                    Malzeme Açıklaması
                  </label>
                  <input
                    type="text"
                    value={formState.malzemeAciklamasi}
                    onChange={(e) =>
                      setFormState({ ...formState, malzemeAciklamasi: e.target.value })
                    }
                    placeholder="örn. TOP 200 TR."
                    className="w-full px-3 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                      İşyeri No (Masa)
                    </label>
                    <input
                      type="text"
                      list="orme-isyeri-list"
                      value={formState.isyeriNo}
                      onChange={(e) =>
                        setFormState({
                          ...formState,
                          isyeriNo: e.target.value.toUpperCase(),
                        })
                      }
                      placeholder="örn. IY0004"
                      className="w-full px-3 py-2 text-xs font-mono font-bold rounded-xl bg-background border border-border focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                      Makine No
                    </label>
                    <input
                      type="text"
                      value={formState.makineNo}
                      onChange={(e) =>
                        setFormState({ ...formState, makineNo: e.target.value })
                      }
                      placeholder="örn. 55-56-57-59-60"
                      className="w-full px-3 py-2 text-xs font-mono rounded-xl bg-background border border-border focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                      Yeni Set No
                    </label>
                    <input
                      type="number"
                      value={formState.yeniSetNo}
                      onChange={(e) =>
                        setFormState({ ...formState, yeniSetNo: e.target.value })
                      }
                      placeholder="örn. 8"
                      className="w-full px-3 py-2 text-xs font-mono rounded-xl bg-background border border-border focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                      Yeni Set Açıklama
                    </label>
                    <input
                      type="text"
                      value={formState.yeniSetAciklama}
                      onChange={(e) =>
                        setFormState({ ...formState, yeniSetAciklama: e.target.value })
                      }
                      placeholder="örn. TOP 200"
                      className="w-full px-3 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                      Personel
                    </label>
                    <input
                      type="text"
                      list="orme-personel-list"
                      value={formState.personel}
                      onChange={(e) =>
                        setFormState({ ...formState, personel: e.target.value })
                      }
                      placeholder="örn. SK-ÖÖ-SÇ"
                      className="w-full px-3 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                      Örme Süresi (dk/1000gr)
                    </label>
                    <input
                      type="text"
                      value={formState.ormeSuresiDk1000gr}
                      onChange={(e) =>
                        setFormState({
                          ...formState,
                          ormeSuresiDk1000gr: e.target.value.replace(",", "."),
                        })
                      }
                      placeholder="örn. 240"
                      className="w-full px-3 py-2 text-xs font-mono rounded-xl bg-background border border-border focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                      Grup Adı
                    </label>
                    <input
                      type="text"
                      list="orme-grup-list"
                      value={formState.grupAdi}
                      onChange={(e) =>
                        setFormState({ ...formState, grupAdi: e.target.value })
                      }
                      placeholder="Opsiyonel grup"
                      className="w-full px-3 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                    Not
                  </label>
                  <input
                    type="text"
                    value={formState.note}
                    onChange={(e) =>
                      setFormState({ ...formState, note: e.target.value })
                    }
                    placeholder="İsteğe bağlı açıklama..."
                    className="w-full px-3 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                  <button
                    type="button"
                    onClick={() => setFormOpen(false)}
                    className="px-4 py-2 rounded-xl border border-border text-xs font-bold hover:bg-muted transition-colors cursor-pointer"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="submit"
                    disabled={saveMutation.isPending}
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {saveMutation.isPending
                      ? "Kaydediliyor..."
                      : formState.id
                        ? "Güncelle"
                        : "Kaydet"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
