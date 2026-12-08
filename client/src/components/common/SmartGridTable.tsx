import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Filter,
  GripVertical,
  RotateCcw,
  Search,
} from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export interface SmartGridColumn<T, K extends string = string> {
  key: K;
  label: string;
  width: string;
  align?: "left" | "center" | "right";
  /** Sütun başlığında filtre ikonu gösterilsin mi (varsayılan: true) */
  filterable?: boolean;
  /** Filtre giriş tipi: "text" (varsayılan) veya "dateRange" (başlangıç-bitiş takvim seçici, filterValue YYYY-MM-DD dönmelidir) */
  filterType?: "text" | "dateRange";
  /** Sütun tıklanarak sıralanabilsin mi (sortValue verilince otomatik aktif) */
  sortable?: boolean;
  /** Sıralama için ham değer (sayı veya metin; null/undefined her zaman sona gider) */
  sortValue?: (row: T) => string | number | null | undefined;
  /** Sütun sürükle-bırak ile taşınabilsin mi (varsayılan: true) */
  draggable?: boolean;
  /** Sütunlar menüsünden gizlenebilsin mi (varsayılan: true) */
  hideable?: boolean;
  /** Sütun içi filtreleme ve genel arama için metin değeri */
  filterValue?: (row: T) => string;
  /** Özel başlık içeriği (örn. tümünü seç checkbox) */
  renderHeader?: () => React.ReactNode;
  /** Hücre içeriği */
  renderCell: (row: T, index: number) => React.ReactNode;
}

export function parseDateRangeFilter(raw: string | undefined): {
  start: string;
  end: string;
} {
  if (!raw) return { start: "", end: "" };
  const [start = "", end = ""] = raw.split("|");
  return { start: start.trim(), end: end.trim() };
}

export function isColumnFilterActive(
  raw: string | undefined,
  filterType: "text" | "dateRange" = "text"
): boolean {
  if (!raw) return false;
  if (filterType === "dateRange") {
    const { start, end } = parseDateRangeFilter(raw);
    return Boolean(start || end);
  }
  return raw.trim() !== "";
}

export type SmartGridSortDirection = "asc" | "desc";

export interface SmartGridSortState<K extends string = string> {
  key: K;
  direction: SmartGridSortDirection;
}

export function filterSmartGridData<T, K extends string>(
  data: T[],
  columns: SmartGridColumn<T, K>[],
  columnFilters: Record<string, string>,
  globalFilter: string,
  globalSearchFn?: (row: T, term: string) => boolean
): T[] {
  const columnMap = new Map<string, SmartGridColumn<T, K>>();
  for (const col of columns) {
    columnMap.set(col.key, col);
  }

  const activeEntries = Object.entries(columnFilters).filter(([colKey, val]) => {
    const col = columnMap.get(colKey);
    return isColumnFilterActive(val, col?.filterType);
  });
  const trimmedGlobal = globalFilter.trim().toLowerCase();

  if (activeEntries.length === 0 && !trimmedGlobal) {
    return data;
  }

  return data.filter((row) => {
    for (const [colKey, rawFilter] of activeEntries) {
      const col = columnMap.get(colKey);
      if (!col || !col.filterValue) continue;

      if (col.filterType === "dateRange") {
        const { start, end } = parseDateRangeFilter(rawFilter);
        const isoMatch = col.filterValue(row).match(/\d{4}-\d{2}-\d{2}/);
        const rowIso = isoMatch ? isoMatch[0] : "";
        if (!rowIso) return false;
        if (start && rowIso < start) return false;
        if (end && rowIso > end) return false;
      } else {
        const val = col.filterValue(row).toLowerCase();
        if (!val.includes(rawFilter.trim().toLowerCase())) {
          return false;
        }
      }
    }

    if (trimmedGlobal) {
      if (globalSearchFn) {
        if (!globalSearchFn(row, trimmedGlobal)) return false;
      } else {
        const matched = columns.some((col) => {
          if (!col.filterValue) return false;
          return col.filterValue(row).toLowerCase().includes(trimmedGlobal);
        });
        if (!matched) return false;
      }
    }

    return true;
  });
}

export interface SmartGridPaginationConfig {
  /** "client": SmartGridTable veriyi otomatik sayfalar; "server": data zaten aktif sayfanın verisidir */
  mode: "client" | "server";
  currentPage?: number;
  totalPages?: number;
  totalItems?: number;
  pageSize?: number;
  pageSizeOptions?: number[];
  onPageChange?: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  summaryText?: React.ReactNode;
  extraContent?: React.ReactNode;
  hideWhenEmpty?: boolean;
}

export interface SmartGridTableProps<T, K extends string = string> {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  columns: SmartGridColumn<T, K>[];
  data: T[];
  getRowKey: (row: T, index: number) => string | number;
  /**
   * Kullanıcı bazlı sütun gizleme/sıralama localStorage öneki.
   * Örn: "mes_measurements" -> mes_measurements_hidden_columns_<user> & mes_measurements_column_order_<user>
   */
  storageKeyPrefix: string;

  // Kontrollü veya dahili filtreleme
  columnFilters?: Record<string, string>;
  onColumnFiltersChange?: (next: Record<string, string>) => void;
  globalFilter?: string;
  onGlobalFilterChange?: (next: string) => void;
  /** false verilirse data zaten dışarıdan filtrelenmiş kabul edilir */
  enableInternalFiltering?: boolean;
  globalSearchFn?: (row: T, term: string) => boolean;
  showQuickSearch?: boolean;
  quickSearchPlaceholder?: string;
  onClearAllFilters?: () => void;

  // Ek başlık / araç çubuğu içerikleri
  extraHeaderActions?: React.ReactNode;
  toolbarContent?: React.ReactNode;

  // Satır görünümü ve etkileşimi
  onRowClick?: (row: T, index: number) => void;
  getRowClassName?: (row: T, index: number) => string;
  renderRowFooter?: (row: T, index: number) => React.ReactNode;

  // Durumlar ve alt bilgi
  loading?: boolean;
  loadingText?: string;
  emptyContent?: React.ReactNode;
  pagination?: SmartGridPaginationConfig;
  footer?: React.ReactNode;
  className?: string;
  resetScrollKey?: unknown;
}

export default function SmartGridTable<T, K extends string = string>({
  title,
  subtitle,
  icon,
  columns,
  data,
  getRowKey,
  storageKeyPrefix,
  columnFilters: controlledColumnFilters,
  onColumnFiltersChange,
  globalFilter: controlledGlobalFilter,
  onGlobalFilterChange,
  enableInternalFiltering = true,
  globalSearchFn,
  showQuickSearch = true,
  quickSearchPlaceholder = "Tabloda Hızlı Ara...",
  onClearAllFilters,
  extraHeaderActions,
  toolbarContent,
  onRowClick,
  getRowClassName,
  renderRowFooter,
  loading = false,
  loadingText = "Kayıtlar Yükleniyor...",
  emptyContent,
  pagination,
  footer,
  className,
  resetScrollKey,
}: SmartGridTableProps<T, K>) {
  const { user } = useAuthStore();
  const userKey = user?.id_dec || "default";
  const hiddenStorageKey = `${storageKeyPrefix}_hidden_columns_${userKey}`;
  const orderStorageKey = `${storageKeyPrefix}_column_order_${userKey}`;

  const defaultColumnOrder = useMemo(() => columns.map((c) => c.key), [columns]);
  const validColumnKeys = useMemo(() => new Set<K>(defaultColumnOrder), [defaultColumnOrder]);
  const columnMap = useMemo(() => {
    const map = new Map<K, SmartGridColumn<T, K>>();
    for (const c of columns) map.set(c.key, c);
    return map;
  }, [columns]);

  const loadHiddenColumns = (): K[] => {
    if (typeof window === "undefined") return [];
    try {
      const raw = window.localStorage.getItem(hiddenStorageKey);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const filtered = parsed.filter(
        (k): k is K =>
          validColumnKeys.has(k as K) && columnMap.get(k as K)?.hideable !== false
      );
      return filtered.length >= columns.length ? [] : filtered;
    } catch {
      return [];
    }
  };

  const loadColumnOrder = (): K[] => {
    if (typeof window === "undefined") return defaultColumnOrder;
    try {
      const raw = window.localStorage.getItem(orderStorageKey);
      if (!raw) return defaultColumnOrder;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return defaultColumnOrder;

      const seen = new Set<K>();
      const validOrder: K[] = [];
      for (const k of parsed) {
        if (validColumnKeys.has(k as K) && !seen.has(k as K)) {
          seen.add(k as K);
          validOrder.push(k as K);
        }
      }
      for (const key of defaultColumnOrder) {
        if (!seen.has(key)) validOrder.push(key);
      }
      return validOrder;
    } catch {
      return defaultColumnOrder;
    }
  };

  const [hiddenColumns, setHiddenColumns] = useState<K[]>(loadHiddenColumns);
  const [columnOrder, setColumnOrder] = useState<K[]>(loadColumnOrder);
  const [draggedColumn, setDraggedColumn] = useState<K | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<K | null>(null);
  const [activeFilterColumn, setActiveFilterColumn] = useState<K | null>(null);
  const [sortState, setSortState] = useState<SmartGridSortState<K> | null>(null);

  const [internalColumnFilters, setInternalColumnFilters] = useState<
    Record<string, string>
  >({});
  const [internalGlobalFilter, setInternalGlobalFilter] = useState("");

  const columnFilters = controlledColumnFilters ?? internalColumnFilters;
  const globalFilter = controlledGlobalFilter ?? internalGlobalFilter;

  const setColumnFilters = (next: Record<string, string>) => {
    if (onColumnFiltersChange) onColumnFiltersChange(next);
    else setInternalColumnFilters(next);
  };

  const setGlobalFilter = (next: string) => {
    if (onGlobalFilterChange) onGlobalFilterChange(next);
    else setInternalGlobalFilter(next);
  };

  const defaultColumnOrderKey = defaultColumnOrder.join("|");
  useEffect(() => {
    setHiddenColumns(loadHiddenColumns());
    setColumnOrder(loadColumnOrder());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hiddenStorageKey, orderStorageKey, defaultColumnOrderKey]);

  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollLeft = 0;
    }
  }, [resetScrollKey]);

  const persistHiddenColumns = (next: K[]) => {
    setHiddenColumns(next);
    try {
      window.localStorage.setItem(hiddenStorageKey, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const persistColumnOrder = (next: K[]) => {
    setColumnOrder(next);
    try {
      window.localStorage.setItem(orderStorageKey, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const reorderColumns = (sourceKey: K, targetKey: K) => {
    if (sourceKey === targetKey) return;
    const sourceCol = columnMap.get(sourceKey);
    const targetCol = columnMap.get(targetKey);
    if (sourceCol?.draggable === false || targetCol?.draggable === false) return;

    const fromIndex = columnOrder.indexOf(sourceKey);
    const toIndex = columnOrder.indexOf(targetKey);
    if (fromIndex === -1 || toIndex === -1) return;

    const next = [...columnOrder];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    persistColumnOrder(next);
  };

  const toggleColumnVisibility = (colKey: K) => {
    const col = columnMap.get(colKey);
    if (col?.hideable === false) return;

    const isCurrentlyHidden = hiddenColumns.includes(colKey);
    if (!isCurrentlyHidden) {
      const remainingVisible = columns.length - hiddenColumns.length;
      if (remainingVisible <= 1) {
        toast.warning("Tabloda en az bir sütun görünür olmalıdır.");
        return;
      }
      if (activeFilterColumn === colKey) {
        setActiveFilterColumn(null);
      }
      persistHiddenColumns([...hiddenColumns, colKey]);
    } else {
      persistHiddenColumns(hiddenColumns.filter((k) => k !== colKey));
    }
  };

  const resetColumnSettings = () => {
    persistHiddenColumns([]);
    persistColumnOrder(defaultColumnOrder);
  };

  const isCustomColumnOrder = useMemo(
    () => columnOrder.some((key, idx) => key !== defaultColumnOrder[idx]),
    [columnOrder, defaultColumnOrder]
  );

  const orderedColumns = useMemo(
    () =>
      columnOrder
        .map((key) => columnMap.get(key))
        .filter((c): c is SmartGridColumn<T, K> => Boolean(c)),
    [columnOrder, columnMap]
  );

  const visibleColumns = useMemo(
    () => orderedColumns.filter((col) => !hiddenColumns.includes(col.key)),
    [orderedColumns, hiddenColumns]
  );

  const gridTemplateColumns = useMemo(
    () => visibleColumns.map((col) => col.width).join(" "),
    [visibleColumns]
  );

  const hasActiveFilter = useMemo(() => {
    return (
      globalFilter.trim() !== "" ||
      Object.entries(columnFilters).some(([colKey, val]) =>
        isColumnFilterActive(val, columnMap.get(colKey as K)?.filterType)
      )
    );
  }, [columnFilters, globalFilter, columnMap]);

  const handleClearFilters = () => {
    if (onClearAllFilters) {
      onClearAllFilters();
    } else {
      setColumnFilters({});
      setGlobalFilter("");
    }
    setActiveFilterColumn(null);
  };

  const displayedData = useMemo(() => {
    const filtered = !enableInternalFiltering
      ? data
      : filterSmartGridData(
          data,
          columns,
          columnFilters,
          globalFilter,
          globalSearchFn
        );

    if (!sortState) return filtered;

    const sortCol = columnMap.get(sortState.key);
    if (!sortCol) return filtered;

    const getVal = (row: T): string | number | null | undefined => {
      if (sortCol.sortValue) return sortCol.sortValue(row);
      if (sortCol.filterValue) return sortCol.filterValue(row);
      return null;
    };

    const dir = sortState.direction === "asc" ? 1 : -1;

    return [...filtered].sort((a, b) => {
      const va = getVal(a);
      const vb = getVal(b);

      const aEmpty =
        va === null ||
        va === undefined ||
        va === "" ||
        (typeof va === "number" && Number.isNaN(va));
      const bEmpty =
        vb === null ||
        vb === undefined ||
        vb === "" ||
        (typeof vb === "number" && Number.isNaN(vb));

      if (aEmpty && bEmpty) return 0;
      if (aEmpty) return 1;
      if (bEmpty) return -1;

      if (typeof va === "number" && typeof vb === "number") {
        return (va - vb) * dir;
      }

      return (
        String(va).localeCompare(String(vb), "tr", {
          numeric: true,
          sensitivity: "base",
        }) * dir
      );
    });
  }, [
    enableInternalFiltering,
    data,
    columns,
    columnFilters,
    globalFilter,
    globalSearchFn,
    sortState,
    columnMap,
  ]);

  const toggleSort = (colKey: K) => {
    setSortState((prev) => {
      if (!prev || prev.key !== colKey) {
        return { key: colKey, direction: "asc" };
      }
      if (prev.direction === "asc") {
        return { key: colKey, direction: "desc" };
      }
      return null;
    });
  };

  // --- ORTAK SAYFALAMA (CLIENT & SERVER) ---
  const [internalPage, setInternalPage] = useState(1);
  const [internalPageSize, setInternalPageSize] = useState(
    pagination?.pageSize || 25
  );

  useEffect(() => {
    if (pagination?.pageSize && pagination.mode === "server") {
      setInternalPageSize(pagination.pageSize);
    }
  }, [pagination?.pageSize, pagination?.mode]);

  const effectivePageSize =
    pagination?.mode === "server"
      ? pagination.pageSize || 50
      : internalPageSize;

  const totalItemsCount =
    pagination?.mode === "server"
      ? (pagination.totalItems ?? displayedData.length)
      : displayedData.length;

  const totalPagesCount =
    pagination?.mode === "server"
      ? Math.max(1, pagination.totalPages ?? 1)
      : Math.max(1, Math.ceil(totalItemsCount / effectivePageSize));

  const effectiveCurrentPage =
    pagination?.mode === "server"
      ? Math.min(Math.max(1, pagination.currentPage ?? 1), totalPagesCount)
      : Math.min(Math.max(1, internalPage), totalPagesCount);

  useEffect(() => {
    if (pagination?.mode === "client" && internalPage > totalPagesCount) {
      setInternalPage(1);
    }
  }, [pagination?.mode, internalPage, totalPagesCount]);

  const renderedRows = useMemo(() => {
    if (!pagination || pagination.mode === "server") {
      return displayedData;
    }
    const start = (effectiveCurrentPage - 1) * effectivePageSize;
    return displayedData.slice(start, start + effectivePageSize);
  }, [pagination, displayedData, effectiveCurrentPage, effectivePageSize]);

  const handleGoToPage = (nextPage: number) => {
    const clamped = Math.min(Math.max(1, nextPage), totalPagesCount);
    if (pagination?.mode === "server") {
      pagination.onPageChange?.(clamped);
    } else {
      setInternalPage(clamped);
      pagination?.onPageChange?.(clamped);
    }
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  };

  const handleChangePageSize = (nextSize: number) => {
    setInternalPageSize(nextSize);
    setInternalPage(1);
    pagination?.onPageSizeChange?.(nextSize);
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  };

  const showBuiltInPagination =
    Boolean(pagination) &&
    (pagination?.hideWhenEmpty === false || renderedRows.length > 0);

  const pageRangeStart =
    totalItemsCount === 0
      ? 0
      : (effectiveCurrentPage - 1) * effectivePageSize + 1;
  const pageRangeEnd = Math.min(
    effectiveCurrentPage * effectivePageSize,
    totalItemsCount
  );

  const hideableColumns = useMemo(
    () => orderedColumns.filter((c) => c.hideable !== false),
    [orderedColumns]
  );

  const renderHeaderCell = (col: SmartGridColumn<T, K>) => {
    const canFilter = col.filterable !== false && Boolean(col.filterValue);
    const filterType = col.filterType || "text";
    const canSort =
      col.sortable !== false && Boolean(col.sortValue || col.sortable);
    const canDrag = col.draggable !== false;
    const filterVal = columnFilters[col.key] || "";
    const isActive = isColumnFilterActive(filterVal, filterType);
    const isOpen = activeFilterColumn === col.key;
    const isDragging = draggedColumn === col.key;
    const isDragTarget =
      dragOverColumn === col.key &&
      draggedColumn !== null &&
      draggedColumn !== col.key;
    const activeSortDir =
      sortState?.key === col.key ? sortState.direction : null;

    if (col.renderHeader) {
      return (
        <div
          className={cn(
            "flex items-center",
            col.align === "center" && "justify-center",
            col.align === "right" && "justify-end"
          )}
        >
          {col.renderHeader()}
        </div>
      );
    }

    return (
      <div
        draggable={canDrag && !isOpen}
        onDragStart={(e) => {
          if (!canDrag || isOpen) {
            e.preventDefault();
            return;
          }
          setDraggedColumn(col.key);
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", col.key);
        }}
        onDragOver={(e) => {
          if (!canDrag) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          if (
            draggedColumn &&
            draggedColumn !== col.key &&
            dragOverColumn !== col.key
          ) {
            setDragOverColumn(col.key);
          }
        }}
        onDragLeave={() => {
          if (dragOverColumn === col.key) {
            setDragOverColumn(null);
          }
        }}
        onDrop={(e) => {
          if (!canDrag) return;
          e.preventDefault();
          const sourceKey = (draggedColumn ||
            e.dataTransfer.getData("text/plain")) as K;
          if (sourceKey && validColumnKeys.has(sourceKey)) {
            reorderColumns(sourceKey, col.key);
          }
          setDraggedColumn(null);
          setDragOverColumn(null);
        }}
        onDragEnd={() => {
          setDraggedColumn(null);
          setDragOverColumn(null);
        }}
        className={cn(
          "relative flex items-center gap-1 group select-none rounded-md px-1 -mx-1 py-0.5 transition-all",
          col.align === "center" && "justify-center",
          col.align === "right" && "justify-end",
          canDrag && !isOpen && "cursor-grab active:cursor-grabbing",
          isDragging && "opacity-40 scale-95",
          isDragTarget && "bg-primary/15 ring-1 ring-primary text-primary"
        )}
        title={canDrag ? "Sütun sırasını değiştirmek için sürükleyin" : undefined}
      >
        {canDrag && (
          <GripVertical
            size={11}
            className="shrink-0 opacity-30 group-hover:opacity-80 transition-opacity"
          />
        )}
        {canSort ? (
          <button
            type="button"
            draggable={false}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              toggleSort(col.key);
            }}
            className={cn(
              "inline-flex items-center gap-1 min-w-0 cursor-pointer hover:text-foreground transition-colors",
              activeSortDir && "text-primary font-black"
            )}
            title={
              activeSortDir === "asc"
                ? `${col.label}: Artan (Azalan için tıkla)`
                : activeSortDir === "desc"
                  ? `${col.label}: Azalan (Sıralamayı kaldırmak için tıkla)`
                  : `${col.label} sütununa göre sırala`
            }
          >
            <span className="truncate">{col.label}</span>
            {activeSortDir === "asc" ? (
              <ArrowUp size={11} className="shrink-0 text-primary" />
            ) : activeSortDir === "desc" ? (
              <ArrowDown size={11} className="shrink-0 text-primary" />
            ) : (
              <ArrowUpDown
                size={10}
                className="shrink-0 opacity-30 group-hover:opacity-75 transition-opacity"
              />
            )}
          </button>
        ) : (
          <span className="truncate">{col.label}</span>
        )}
        {canFilter && (
          <button
            type="button"
            draggable={false}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              setActiveFilterColumn(isOpen ? null : col.key);
            }}
            className={cn(
              "p-1 rounded-md transition-all cursor-pointer relative shrink-0",
              isActive
                ? "bg-primary text-primary-foreground font-bold shadow-xs"
                : "hover:bg-card text-muted-foreground/60 hover:text-foreground"
            )}
            title={`${col.label} filtrele`}
          >
            <Filter size={10} />
            {isActive && (
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-amber-400 rounded-full animate-ping" />
            )}
          </button>
        )}

        {/* POPOVER DROPDOWN */}
        {isOpen && canFilter && (
          <div
            className={cn(
              "absolute top-full mt-1.5 z-50 p-2.5 bg-card border border-border rounded-xl shadow-xl text-foreground font-normal normal-case animate-in fade-in zoom-in-95 duration-150 cursor-default",
              filterType === "dateRange" ? "w-60" : "w-52"
            )}
            style={
              col.align === "right"
                ? { right: 0 }
                : col.align === "center"
                  ? { left: "50%", transform: "translateX(-50%)" }
                  : { left: 0 }
            }
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onDragStart={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                {col.label} Filtrele
              </span>
              <button
                type="button"
                onClick={() => setActiveFilterColumn(null)}
                className="text-muted-foreground hover:text-foreground text-xs p-0.5 rounded cursor-pointer"
              >
                ✕
              </button>
            </div>

            {filterType === "dateRange" ? (
              (() => {
                const { start, end } = parseDateRangeFilter(filterVal);
                return (
                  <div className="space-y-2 mb-2.5">
                    <div className="space-y-0.5">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                        Başlangıç
                      </label>
                      <input
                        type="date"
                        value={start}
                        onChange={(e) => {
                          const nextStart = e.target.value;
                          setColumnFilters({
                            ...columnFilters,
                            [col.key]:
                              nextStart || end ? `${nextStart}|${end}` : "",
                          });
                        }}
                        className="w-full h-8 px-2 bg-background border border-border rounded-md text-xs font-mono font-semibold outline-none focus:ring-1 focus:ring-primary shadow-inner cursor-pointer"
                      />
                    </div>
                    <div className="space-y-0.5">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                        Bitiş
                      </label>
                      <input
                        type="date"
                        value={end}
                        onChange={(e) => {
                          const nextEnd = e.target.value;
                          setColumnFilters({
                            ...columnFilters,
                            [col.key]:
                              start || nextEnd ? `${start}|${nextEnd}` : "",
                          });
                        }}
                        className="w-full h-8 px-2 bg-background border border-border rounded-md text-xs font-mono font-semibold outline-none focus:ring-1 focus:ring-primary shadow-inner cursor-pointer"
                      />
                    </div>
                  </div>
                );
              })()
            ) : (
              <input
                type="text"
                autoFocus
                placeholder={`${col.label}...`}
                value={filterVal}
                onChange={(e) =>
                  setColumnFilters({
                    ...columnFilters,
                    [col.key]: e.target.value,
                  })
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === "Escape") {
                    setActiveFilterColumn(null);
                  }
                }}
                className="w-full h-8 px-2 bg-background border border-border rounded-md text-xs font-semibold outline-none focus:ring-1 focus:ring-primary shadow-inner mb-2"
              />
            )}

            <div className="flex justify-between items-center gap-1">
              {isActive ? (
                <button
                  type="button"
                  onClick={() => {
                    setColumnFilters({ ...columnFilters, [col.key]: "" });
                    setActiveFilterColumn(null);
                  }}
                  className="px-2 py-1 bg-destructive/10 hover:bg-destructive hover:text-destructive-foreground text-destructive text-[10px] font-bold rounded transition-colors cursor-pointer"
                >
                  Temizle
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => setActiveFilterColumn(null)}
                className="px-3 py-1 bg-primary text-primary-foreground text-[10px] font-bold rounded hover:bg-primary/90 transition-colors ml-auto cursor-pointer"
              >
                Tamam
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className={cn(
        "flex-1 min-w-0 bg-card border border-border rounded-3xl p-4 sm:p-5 shadow-sm flex flex-col overflow-hidden",
        className
      )}
      onClick={() => {
        if (activeFilterColumn) setActiveFilterColumn(null);
      }}
    >
      {/* ÜST BAŞLIK & ARAÇLAR */}
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 mb-3.5 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {icon && (
            <div className="w-8 h-8 rounded-lg bg-secondary flex items-center justify-center text-muted-foreground shrink-0">
              {icon}
            </div>
          )}
          <div className="min-w-0">
            <h3 className="text-sm font-black uppercase tracking-tight text-foreground leading-none truncate">
              {title}
            </h3>
            {subtitle && (
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold mt-1 truncate">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {showQuickSearch && (
            <div className="relative">
              <Search
                size={13}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
              <input
                type="text"
                placeholder={quickSearchPlaceholder}
                value={globalFilter}
                onChange={(e) => setGlobalFilter(e.target.value)}
                className="w-44 h-8 pl-8 pr-7 bg-background border border-border rounded-lg text-xs font-semibold focus:w-56 focus:ring-1 focus:ring-primary outline-none transition-all shadow-inner"
              />
              {globalFilter && (
                <button
                  type="button"
                  onClick={() => setGlobalFilter("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground text-xs p-0.5 rounded cursor-pointer"
                  title="Aramayı Temizle"
                >
                  ✕
                </button>
              )}
            </div>
          )}

          {extraHeaderActions}

          {/* Sütun Görünürlük & Sıralama Ayarları */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className={cn(
                  "h-8 px-2.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 shadow-xs",
                  hiddenColumns.length > 0 || isCustomColumnOrder
                    ? "bg-primary/10 border-primary/30 text-primary hover:bg-primary/20"
                    : "bg-background border-border text-muted-foreground hover:text-foreground hover:bg-secondary/50"
                )}
                title="Tablo sütunlarını gizleyin veya sürükleyerek sıralayın"
              >
                <Columns3 size={14} />
                <span>Sütunlar</span>
                {hiddenColumns.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-primary text-primary-foreground text-[10px] font-black leading-none">
                    {visibleColumns.length}/{columns.length}
                  </span>
                )}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60 p-1.5">
              <div className="flex items-center justify-between px-2 py-1">
                <DropdownMenuLabel className="p-0 text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                  Sütunlar (Sürükle-Bırak)
                </DropdownMenuLabel>
                {(hiddenColumns.length > 0 || isCustomColumnOrder) && (
                  <button
                    type="button"
                    onClick={resetColumnSettings}
                    className="text-[10px] font-bold text-primary hover:underline cursor-pointer"
                  >
                    Varsayılana Dön
                  </button>
                )}
              </div>
              <DropdownMenuSeparator />
              <div className="max-h-72 overflow-y-auto space-y-0.5">
                {hideableColumns.map((col) => {
                  const isVisible = !hiddenColumns.includes(col.key);
                  const isLastVisible =
                    isVisible && visibleColumns.length <= 1;
                  const canDrag = col.draggable !== false;
                  const isDragging = draggedColumn === col.key;
                  const isDragTarget =
                    dragOverColumn === col.key &&
                    draggedColumn !== null &&
                    draggedColumn !== col.key;

                  return (
                    <div
                      key={col.key}
                      draggable={canDrag}
                      onDragStart={(e) => {
                        if (!canDrag) return;
                        setDraggedColumn(col.key);
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", col.key);
                      }}
                      onDragOver={(e) => {
                        if (!canDrag) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                        if (
                          draggedColumn &&
                          draggedColumn !== col.key &&
                          dragOverColumn !== col.key
                        ) {
                          setDragOverColumn(col.key);
                        }
                      }}
                      onDragLeave={() => {
                        if (dragOverColumn === col.key) {
                          setDragOverColumn(null);
                        }
                      }}
                      onDrop={(e) => {
                        if (!canDrag) return;
                        e.preventDefault();
                        const sourceKey = (draggedColumn ||
                          e.dataTransfer.getData("text/plain")) as K;
                        if (sourceKey && validColumnKeys.has(sourceKey)) {
                          reorderColumns(sourceKey, col.key);
                        }
                        setDraggedColumn(null);
                        setDragOverColumn(null);
                      }}
                      onDragEnd={() => {
                        setDraggedColumn(null);
                        setDragOverColumn(null);
                      }}
                      className={cn(
                        "flex items-center rounded-md transition-all",
                        isDragging && "opacity-40",
                        isDragTarget && "bg-primary/15 ring-1 ring-primary"
                      )}
                    >
                      <div
                        className={cn(
                          "pl-1.5 pr-0.5 py-1 text-muted-foreground/50 shrink-0",
                          canDrag
                            ? "hover:text-foreground cursor-grab active:cursor-grabbing"
                            : "opacity-20"
                        )}
                        title={
                          canDrag ? "Sıralamak için sürükleyin" : undefined
                        }
                      >
                        <GripVertical size={12} />
                      </div>
                      <DropdownMenuCheckboxItem
                        checked={isVisible}
                        disabled={isLastVisible}
                        onSelect={(e) => e.preventDefault()}
                        onCheckedChange={() => toggleColumnVisibility(col.key)}
                        className="flex-1 text-xs font-semibold cursor-pointer"
                      >
                        {col.label}
                      </DropdownMenuCheckboxItem>
                    </div>
                  );
                })}
              </div>
            </DropdownMenuContent>
          </DropdownMenu>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="text-xs text-muted-foreground hover:text-foreground font-semibold flex items-center gap-1.5 transition-colors cursor-pointer animate-in fade-in"
              title="Tüm sütun ve tablo filtrelerini temizle"
            >
              <RotateCcw size={13} className="text-amber-500" />
              <span className="text-[11px] underline underline-offset-4 decoration-amber-500/40 hover:decoration-amber-500">
                Filtreleri Temizle
              </span>
            </button>
          )}
        </div>
      </div>

      {/* OPSİYONEL FİLTRE ÇUBUĞU */}
      {toolbarContent && <div className="mb-3 shrink-0">{toolbarContent}</div>}

      {/* TABLO GÖVDESİ */}
      <div className="grow border border-border rounded-xl overflow-hidden flex flex-col bg-secondary/5 min-h-0">
        <div
          ref={scrollRef}
          className="flex-1 overflow-auto custom-scrollbar relative min-h-0"
        >
          <div className="min-w-fit flex flex-col">
            {/* STICKY HEADER */}
            <div
              className="grid gap-2 p-3 border-b border-border bg-secondary text-[10px] font-black uppercase tracking-wider text-muted-foreground shrink-0 select-none sticky top-0 z-10 shadow-xs"
              style={{ gridTemplateColumns }}
            >
              {visibleColumns.map((col) => (
                <React.Fragment key={col.key}>
                  {renderHeaderCell(col)}
                </React.Fragment>
              ))}
            </div>

            {/* ROWS */}
            <div className="p-2 space-y-1.5">
              {loading ? (
                <div className="py-20 flex items-center justify-center text-muted-foreground/50 font-bold uppercase tracking-widest text-xs animate-pulse">
                  {loadingText}
                </div>
              ) : renderedRows.length > 0 ? (
                renderedRows.map((row, index) => (
                  <div
                    key={getRowKey(row, index)}
                    onClick={
                      onRowClick ? () => onRowClick(row, index) : undefined
                    }
                    className={cn(
                      "grid gap-2 p-3 rounded-lg text-[12px] border transition-all shadow-xs",
                      onRowClick && "cursor-pointer",
                      getRowClassName
                        ? getRowClassName(row, index)
                        : "bg-background border-border hover:border-primary/50 text-foreground"
                    )}
                    style={{ gridTemplateColumns }}
                  >
                    {visibleColumns.map((col) => (
                      <React.Fragment key={col.key}>
                        {col.renderCell(row, index)}
                      </React.Fragment>
                    ))}

                    {(() => {
                      const footerNode = renderRowFooter?.(row, index);
                      return footerNode ? (
                        <div style={{ gridColumn: "1 / -1" }}>{footerNode}</div>
                      ) : null;
                    })()}
                  </div>
                ))
              ) : (
                emptyContent || (
                  <div className="py-16 flex items-center justify-center text-muted-foreground/50 font-bold uppercase tracking-widest text-xs">
                    Kriterlere uyan kayıt bulunamadı.
                  </div>
                )
              )}
            </div>
          </div>
        </div>

        {/* ORTAK SAYFALAMA FOOTER'I veya ÖZEL FOOTER */}
        {showBuiltInPagination && pagination ? (
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-5 py-2.5 bg-secondary/20 border-t border-border select-none">
            <div className="text-[11px] font-bold text-muted-foreground">
              {pagination.summaryText ? (
                pagination.summaryText
              ) : pagination.mode === "server" ? (
                <>
                  Toplam{" "}
                  <span className="text-primary font-black font-mono">
                    {totalItemsCount}
                  </span>{" "}
                  kayıt bulundu. Sayfa başına {effectivePageSize} satır
                  listeleniyor.
                </>
              ) : (
                <>
                  Toplam{" "}
                  <span className="text-primary font-black font-mono">
                    {totalItemsCount}
                  </span>{" "}
                  kayıttan{" "}
                  <span className="text-foreground font-mono">
                    {pageRangeStart}–{pageRangeEnd}
                  </span>{" "}
                  arası gösteriliyor.
                </>
              )}
            </div>

            {pagination.extraContent && (
              <div className="flex items-center gap-3">
                {pagination.extraContent}
              </div>
            )}

            <div className="flex items-center gap-3">
              {pagination.pageSizeOptions &&
                pagination.pageSizeOptions.length > 0 && (
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                    <span>Satır:</span>
                    <select
                      value={effectivePageSize}
                      onChange={(e) =>
                        handleChangePageSize(Number(e.target.value))
                      }
                      className="h-7 px-2 rounded-lg border border-border bg-background text-xs font-mono font-bold text-foreground cursor-pointer"
                    >
                      {pagination.pageSizeOptions.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleGoToPage(effectiveCurrentPage - 1)}
                  disabled={effectiveCurrentPage <= 1 || loading}
                  className="p-1.5 border border-border bg-background hover:bg-secondary rounded-lg transition-all disabled:opacity-40 disabled:cursor-not-allowed text-foreground cursor-pointer"
                  title="Önceki Sayfa"
                >
                  <ChevronLeft size={14} />
                </button>
                <span className="text-xs font-mono font-black text-foreground whitespace-nowrap">
                  Sayfa {effectiveCurrentPage} / {totalPagesCount}
                </span>
                <button
                  type="button"
                  onClick={() => handleGoToPage(effectiveCurrentPage + 1)}
                  disabled={effectiveCurrentPage >= totalPagesCount || loading}
                  className="p-1.5 border border-border bg-background hover:bg-secondary rounded-lg transition-all disabled:opacity-40 disabled:cursor-not-allowed text-foreground cursor-pointer"
                  title="Sonraki Sayfa"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          </div>
        ) : (
          footer
        )}
      </div>
    </div>
  );
}
