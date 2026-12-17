import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Bell,
  Clock,
  CalendarDays,
  Banknote,
  AlertTriangle,
  PartyPopper,
  TrendingUp,
  TrendingDown,
  RefreshCw,
  UtensilsCrossed,
  Palmtree,
  Headphones,
  FlaskConical,
  ClipboardCheck,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { format, startOfDay, endOfMonth, parseISO } from "date-fns";
import { tr } from "date-fns/locale";
import { useAuthStore } from "../store/authStore";
import { PageHeader } from "@/components/layout/PageHeader";
import apiClient from "@/lib/api";
import { useFoodMenu } from "@/hooks/useFoodMenu";
import { hasPermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import QuickShortcutsWidget from "@/components/dashboard/QuickShortcutsWidget";

interface CalendarEvent {
  id: number;
  event_date: string;
  event_type: string;
  title: string;
  description: string;
  is_half_day: boolean;
  color_code: string;
}

interface CurrencyRate {
  Alış: string;
  Satış: string;
  Değişim: string;
  Tür: string;
}

interface ITRequestSummary {
  id: number;
  status: string;
}

interface LeaveSummaryItem {
  id: number;
  leave_status_id?: number;
  LeaveStatus?: { code?: string; label?: string };
}

function parseLocalEventDate(dateStr: string): Date {
  // YYYY-MM-DD formatını UTC kayması olmadan yerel tarih olarak parse et
  const ymd = dateStr.slice(0, 10);
  const parts = ymd.split("-").map(Number);
  if (parts.length === 3 && parts.every((n) => !Number.isNaN(n))) {
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }
  return parseISO(dateStr);
}

// Bu Ayki Etkinlikler Widget
function UpcomingEventsWidget() {
  const { data: events = [], isLoading } = useQuery<CalendarEvent[]>({
    queryKey: ["dashboard-calendar-events"],
    queryFn: async () => {
      const res = await apiClient.get("/calendar");
      const all: CalendarEvent[] = Array.isArray(res.data?.data)
        ? res.data.data
        : [];

      const today = startOfDay(new Date());
      const monthEnd = endOfMonth(today);

      return all
        .filter((e) => {
          const d = startOfDay(parseLocalEventDate(e.event_date));
          return d >= today && d <= monthEnd;
        })
        .sort((a, b) => a.event_date.localeCompare(b.event_date));
    },
    staleTime: 1000 * 60 * 5,
  });

  const getIcon = (type: string) => {
    switch (type) {
      case "SALARY":
        return <Banknote size={14} className="text-success" />;
      case "HOLIDAY":
        return <PartyPopper size={14} className="text-warning" />;
      case "CLOSURE":
      case "CLOSURE_HALF":
        return <AlertTriangle size={14} className="text-destructive" />;
      default:
        return <CalendarDays size={14} className="text-muted-foreground" />;
    }
  };

  const todayKey = format(new Date(), "yyyy-MM-dd");
  const monthName = format(new Date(), "MMMM yyyy", { locale: tr });

  return (
    <div className="h-full rounded-2xl bg-card border border-border flex flex-col overflow-hidden">
      {/* Başlık */}
      <div className="flex items-center justify-between p-4 border-b border-border shrink-0">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-primary/10">
            <CalendarDays size={16} className="text-primary" />
          </div>
          <div>
            <h3 className="font-black text-sm text-foreground">Bu Ay</h3>
            <p className="text-[10px] text-muted-foreground capitalize">
              {monthName}
            </p>
          </div>
        </div>
        <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground py-1 px-2 bg-muted rounded-md">
          {events.length} Etkinlik
        </span>
      </div>

      {/* Liste */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2 custom-scrollbar">
        {isLoading ? (
          <div className="flex justify-center items-center h-full">
            <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        ) : events.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full gap-2 text-muted-foreground">
            <CalendarDays size={32} className="opacity-20" />
            <p className="text-xs font-bold">Bu ay için yaklaşan etkinlik yok</p>
          </div>
        ) : (
          events.map((event) => {
            const date = parseLocalEventDate(event.event_date);
            const isToday = format(date, "yyyy-MM-dd") === todayKey;
            return (
              <div
                key={event.id}
                className={cn(
                  "flex items-center gap-3 p-2.5 rounded-xl transition-colors",
                  isToday
                    ? "bg-primary/10 border border-primary/20"
                    : "hover:bg-muted/50",
                )}
              >
                {/* Tarih Kutusu */}
                <div
                  className="w-10 h-10 rounded-xl flex flex-col items-center justify-center shrink-0 shadow-sm"
                  style={{ backgroundColor: event.color_code || "#888" }}
                >
                  <span className="text-[9px] font-black text-primary-foreground opacity-80 uppercase leading-none">
                    {format(date, "MMM", { locale: tr })}
                  </span>
                  <span className="text-base font-black text-primary-foreground leading-none">
                    {format(date, "dd")}
                  </span>
                </div>

                {/* Bilgi */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    {getIcon(event.event_type)}
                    <p className="text-xs font-bold text-foreground truncate">
                      {event.title}
                    </p>
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-0.5 capitalize">
                    {format(date, "EEEE", { locale: tr })}
                    {event.is_half_day && (
                      <span className="ml-1 text-warning font-bold normal-case">
                        · Yarım Gün
                      </span>
                    )}
                    {isToday && (
                      <span className="ml-1 text-primary font-bold normal-case">
                        · Bugün!
                      </span>
                    )}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

const TRACKED = [
  { key: "gram-altin", label: "Gram Altın", flag: "🪙" },
  { key: "USD", label: "ABD Doları", flag: "🇺🇸" },
  { key: "EUR", label: "Euro", flag: "🇪🇺" },
  { key: "GBP", label: "Sterlin", flag: "🇬🇧" },
  { key: "CHF", label: "İsviçre Frangı", flag: "🇨🇭" },
  { key: "gram-gumus", label: "Gümüş (Gram)", flag: "⚪" },
];

function CurrencyWidget() {
  const {
    data: ratesPayload,
    isLoading,
    isFetching,
    refetch,
  } = useQuery<Record<string, CurrencyRate | string>>({
    queryKey: ["dashboard-currency-rates"],
    queryFn: async () => {
      const res = await apiClient.get("/rates/rates");
      return res.data?.data || {};
    },
    staleTime: 1000 * 60 * 3,
    refetchInterval: 1000 * 60 * 5,
  });

  const lastUpdate =
    typeof ratesPayload?.update_date === "string"
      ? ratesPayload.update_date
      : "";

  return (
    <div className="h-full rounded-2xl bg-card border border-border flex flex-col overflow-hidden">
      {/* Başlık */}
      <div className="flex items-center justify-between p-4 border-b border-border shrink-0">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-success/10">
            <TrendingUp size={16} className="text-success" />
          </div>
          <div>
            <h3 className="font-black text-sm text-foreground">
              Döviz &amp; Altın
            </h3>
            <p className="text-[10px] text-muted-foreground">
              Nadir Döviz / Kapalıçarşı
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="text-[9px] font-black uppercase tracking-widest text-muted-foreground py-1 px-2 bg-muted rounded-md flex items-center gap-1 hover:text-foreground transition-colors cursor-pointer disabled:opacity-60"
          title="Kurları yenile"
        >
          <RefreshCw size={10} className={cn(isFetching && "animate-spin")} />
          {lastUpdate ? lastUpdate.split(" ")[1] || lastUpdate : "..."}
        </button>
      </div>

      {/* Liste */}
      <div className="flex-1 overflow-y-auto p-3 space-y-1.5 custom-scrollbar">
        {isLoading ? (
          <div className="space-y-2 pt-2">
            {TRACKED.map((c) => (
              <div
                key={c.key}
                className="flex items-center gap-3 p-2.5 rounded-xl animate-pulse"
              >
                <div className="w-8 h-8 bg-muted rounded-lg shrink-0" />
                <div className="flex-1 space-y-1">
                  <div className="h-3 bg-muted rounded w-20" />
                  <div className="h-2.5 bg-muted rounded w-14" />
                </div>
                <div className="h-4 bg-muted rounded w-16" />
              </div>
            ))}
          </div>
        ) : !ratesPayload || Object.keys(ratesPayload).length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full gap-2 text-muted-foreground">
            <TrendingDown size={32} className="opacity-20" />
            <p className="text-xs font-bold">Veri alınamadı</p>
          </div>
        ) : (
          TRACKED.map((currency) => {
            const rawRate = ratesPayload[currency.key];
            if (!rawRate || typeof rawRate === "string") return null;
            const rate = rawRate;

            const degisim = rate.Değişim || "";
            const isPositive = !degisim.startsWith("%-");
            const degisimText = degisim.replace("%-", "-").replace("%", "+");

            return (
              <div
                key={currency.key}
                className="flex items-center gap-3 p-2 rounded-xl hover:bg-muted/50 transition-colors border border-transparent hover:border-border"
              >
                {/* Bayrak / Sembol */}
                <div className="w-10 h-10 rounded-xl bg-muted flex items-center justify-center shrink-0 text-xl shadow-inner">
                  {currency.flag}
                </div>

                {/* İsim */}
                <div className="flex-1 min-w-0">
                  <p className="text-[11px] font-black text-foreground truncate uppercase tracking-tight">
                    {currency.label}
                  </p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span
                      className={cn(
                        "text-[9px] font-black px-1 rounded flex items-center gap-0.5",
                        isPositive
                          ? "text-success bg-success/10"
                          : "text-destructive bg-destructive/10",
                      )}
                    >
                      {isPositive ? "▲" : "▼"} {degisimText}
                    </span>
                  </div>
                </div>

                {/* Alış & Satış */}
                <div className="flex gap-4 shrink-0 pr-1 text-right">
                  <div>
                    <p className="text-[8px] font-black text-muted-foreground uppercase tracking-widest leading-none mb-1">
                      Alış
                    </p>
                    <p className="text-xs font-black text-foreground tabular-nums">
                      {rate.Alış}
                    </p>
                  </div>
                  <div>
                    <p className="text-[8px] font-black text-muted-foreground uppercase tracking-widest leading-none mb-1">
                      Satış
                    </p>
                    <p className="text-xs font-black text-foreground tabular-nums">
                      {rate.Satış}
                    </p>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function TodaysMenuWidget() {
  const { todayQuery } = useFoodMenu();
  const menu = todayQuery.data;

  return (
    <div className="h-full rounded-2xl bg-card border border-border flex flex-col overflow-hidden group">
      <div className="flex items-center justify-between p-4 border-b border-border shrink-0">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-primary text-primary-foreground shadow-lg shadow-primary/20">
            <UtensilsCrossed size={16} />
          </div>
          <div>
            <h3 className="font-black text-sm text-foreground">Günün Menüsü</h3>
            <p className="text-[10px] text-muted-foreground uppercase tracking-widest">
              {format(new Date(), "d MMMM EEEE", { locale: tr })}
            </p>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
        {todayQuery.isLoading ? (
          <div className="flex items-center justify-center h-full">
            <RefreshCw
              className="animate-spin text-primary opacity-20"
              size={32}
            />
          </div>
        ) : !menu || menu.parsedItems.every((i) => i.trim() === "") ? (
          <div className="flex flex-col items-center justify-center h-full gap-2 text-muted-foreground opacity-30 italic">
            <UtensilsCrossed size={32} />
            <p className="text-xs font-bold">Menü henüz girilmemiş</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2 h-full">
            {menu.parsedItems.map(
              (item, idx) =>
                item.trim() !== "" && (
                  <div
                    key={idx}
                    className="flex flex-col items-center justify-center gap-1.5 p-2 rounded-xl transition-all text-center group"
                  >
                    <span className="text-lg transition-all transform group-hover:scale-110">
                      {["🍜", "🍗", "🍚", "🥗", "🍰", "🥛", "🥐"][idx] || "🍽️"}
                    </span>
                    <p className="text-[10px] font-bold text-foreground leading-tight line-clamp-2">
                      {item}
                    </p>
                  </div>
                ),
            )}
          </div>
        )}
      </div>

      <div className="p-3 bg-muted/30 border-t border-border mt-auto">
        <p className="text-[9px] font-black text-center text-muted-foreground uppercase tracking-[0.2em]">
          Afiyet Olsun!
        </p>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuthStore();
  const navigate = useNavigate();

  const canApproveLeave = hasPermission(user, "leave.approve");
  const canManageIT = hasPermission(user, "it.manage");
  const canViewMilyem = hasPermission(user, "reports.milyem");

  // Kart 2: Onay bekleyen izinler (yöneticiyse) veya kullanıcının kendi izin talepleri
  const { data: leaveSummary, isLoading: isLeaveSummaryLoading } = useQuery({
    queryKey: [
      "dashboard-leave-summary",
      user?.id_dec,
      canApproveLeave ? "approvals" : "own",
    ],
    enabled: Boolean(user?.id_dec),
    staleTime: 1000 * 60,
    queryFn: async () => {
      if (canApproveLeave) {
        const res = await apiClient.get("/leave", {
          params: {
            approver_id: user?.id_dec,
            is_history: false,
            page: 1,
            limit: 1,
          },
        });
        return {
          mode: "approvals" as const,
          count: Number(res.data?.totalCount ?? 0),
          total: Number(res.data?.totalCount ?? 0),
        };
      }

      const res = await apiClient.get("/leave", {
        params: {
          user_id: user?.id_dec,
          page: 1,
          limit: 50,
        },
      });
      const rows: LeaveSummaryItem[] = Array.isArray(res.data?.data)
        ? res.data.data
        : [];
      const pendingCount = rows.filter((l) => {
        const code = String(l.LeaveStatus?.code || "").toUpperCase();
        if (code) {
          return code.includes("PENDING") || code === "WAITING";
        }
        return l.leave_status_id === 1 || l.leave_status_id === 2;
      }).length;

      return {
        mode: "own" as const,
        count: pendingCount,
        total: Number(res.data?.totalCount ?? rows.length),
      };
    },
  });

  // Kart 3: IT Destek Talepleri (IT ekibiyse tüm açık talepler, değilse kendi açık talepleri)
  const { data: itSummary, isLoading: isItSummaryLoading } = useQuery({
    queryKey: ["dashboard-it-summary", user?.id_dec, canManageIT],
    enabled: Boolean(user?.id_dec),
    staleTime: 1000 * 60,
    queryFn: async () => {
      const res = await apiClient.get("/it-requests");
      const rows: ITRequestSummary[] = Array.isArray(res.data?.data)
        ? res.data.data
        : [];
      const openCount = rows.filter(
        (r) => r.status !== "Çözüldü" && r.status !== "İptal Edildi",
      ).length;
      return {
        openCount,
        totalCount: rows.length,
      };
    },
  });

  // Kart 4A: Açık Milyem Sapmaları (reports.milyem yetkisi varsa)
  const { data: openMilyemCount = 0, isLoading: isMilyemLoading } = useQuery({
    queryKey: ["dashboard-milyem-open-cases"],
    enabled: Boolean(user?.id_dec) && canViewMilyem,
    staleTime: 1000 * 60,
    queryFn: async () => {
      const res = await apiClient.get("/milyem-mail/cases", {
        params: { status: "OPEN" },
      });
      return Array.isArray(res.data?.data) ? res.data.data.length : 0;
    },
  });

  // Kart 4B: Okunmamış Bildirimler (reports.milyem yetkisi yoksa)
  const { data: unreadNotifications = 0, isLoading: isNotifLoading } = useQuery({
    queryKey: ["dashboard-unread-notifications", user?.id_dec],
    enabled: Boolean(user?.id_dec) && !canViewMilyem,
    staleTime: 1000 * 60,
    queryFn: async () => {
      const res = await apiClient.get("/notifications/my");
      return Number(res.data?.unreadCount ?? 0);
    },
  });

  const now = new Date();
  const hour = now.getHours();
  const greeting =
    hour < 12 ? "Günaydın" : hour < 18 ? "İyi günler" : "İyi akşamlar";
  const todayFormatted = format(now, "d MMMM yyyy, EEEE", { locale: tr });
  const initials = `${user?.name?.[0] || ""}${user?.surname?.[0] || ""}`
    .trim()
    .toUpperCase() || "P";
  const displayName = (user?.name || "").trim();

  return (
    <div className="flex flex-col gap-5 pb-6 animate-in fade-in slide-in-from-bottom-2 duration-500">
      {/* ÜST BÖLÜM: Sabit Kalacak Kısım */}
      <div className="flex flex-col gap-4 shrink-0">
        <div className="flex items-center gap-3.5 rounded-2xl bg-card border border-border px-4 py-3.5 shadow-sm">
          {user?.photo_url ? (
            <div className="w-12 h-12 shrink-0 rounded-xl bg-muted border border-primary/20 overflow-hidden shadow-sm">
              <img
                src={`${apiClient.defaults.baseURL?.replace("/api", "")}/photos/${user.photo_url}`}
                alt="Profil"
                className="w-full h-full object-cover"
              />
            </div>
          ) : (
            <div className="w-12 h-12 shrink-0 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center font-black text-sm tracking-tight shadow-sm">
              {initials}
            </div>
          )}
          <PageHeader
            title="Portal Özeti"
            description={
              <span className="normal-case tracking-normal font-medium text-xs text-muted-foreground">
                {greeting}{" "}
                <strong className="font-bold text-foreground">
                  {displayName}
                </strong>
                , bugün her şey yolunda görünüyor.
              </span>
            }
            action={
              <div className="flex flex-wrap items-center gap-2">
                {user?.department && (
                  <span className="px-2.5 py-1 rounded-lg bg-muted text-muted-foreground text-[11px] font-bold">
                    {user.department}
                  </span>
                )}
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-muted/60 border border-border text-xs font-bold text-foreground capitalize">
                  <CalendarDays size={14} className="text-primary shrink-0" />
                  <span>{todayFormatted}</span>
                </div>
              </div>
            }
          />
        </div>

        {/* Hızlı İstatistik Kartları (Canlı & Yetkiye Göre Tıklanabilir) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Kalan Yıllık İzin"
            value={`${user?.leave_balance ?? 0} Gün`}
            icon={Palmtree}
            trend="Güncel Bakiye"
            badge="İzinlerim"
            color="bg-emerald-500"
            onClick={() => navigate("/leaves")}
          />

          <StatCard
            title={canApproveLeave ? "Onay Bekleyen İzin" : "İzin Taleplerim"}
            value={
              isLeaveSummaryLoading
                ? "..."
                : canApproveLeave
                  ? `${leaveSummary?.count ?? 0} Talep`
                  : `${leaveSummary?.count ?? 0} Bekleyen`
            }
            icon={canApproveLeave ? ClipboardCheck : Clock}
            trend={
              canApproveLeave
                ? (leaveSummary?.count ?? 0) > 0
                  ? "Onayınızı bekliyor"
                  : "Bekleyen onay yok"
                : `Toplam ${leaveSummary?.total ?? 0} izin kaydı`
            }
            badge={canApproveLeave ? "Onaylar" : "Taleplerim"}
            color="bg-orange-500"
            onClick={() =>
              navigate(canApproveLeave ? "/leave-approvals" : "/leaves")
            }
          />

          <StatCard
            title={canManageIT ? "Açık IT Talepleri" : "IT Destek Taleplerim"}
            value={
              isItSummaryLoading ? "..." : `${itSummary?.openCount ?? 0} Açık`
            }
            icon={Headphones}
            trend={`Toplam ${itSummary?.totalCount ?? 0} destek kaydı`}
            badge={canManageIT ? "Yönetim" : "Destek"}
            color="bg-sky-500"
            onClick={() =>
              navigate(canManageIT ? "/settings/it-support" : "/it-requests")
            }
          />

          {canViewMilyem ? (
            <StatCard
              title="Açık Milyem Sapması"
              value={isMilyemLoading ? "..." : `${openMilyemCount} Sipariş`}
              icon={FlaskConical}
              trend={
                openMilyemCount > 0
                  ? "Netice / tekrar kontrol bekliyor"
                  : "Açık sapma bulunmuyor"
              }
              badge="FR.KL.76"
              color="bg-amber-500"
              onClick={() => navigate("/milyem-kontrol")}
            />
          ) : (
            <StatCard
              title="Okunmamış Bildirim"
              value={isNotifLoading ? "..." : `${unreadNotifications} Adet`}
              icon={Bell}
              trend={
                unreadNotifications > 0
                  ? "Yeni portal bildiriminiz var"
                  : "Tüm bildirimler okundu"
              }
              badge="Bildirimler"
              color="bg-purple-500"
            />
          )}
        </div>
      </div>

      {/* ALT BÖLÜM: İçerik / Widget'lar (Üst üste binmeden ekran boyutuna uyumlu) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Üst Satır: Kişisel Hızlı Kısayollar (2) + Etkinlikler (1) */}
        <div className="lg:col-span-2 min-h-[240px] lg:h-[260px] min-w-0">
          <QuickShortcutsWidget />
        </div>
        <div className="h-[260px] min-w-0">
          <UpcomingEventsWidget />
        </div>

        {/* Alt Satır: Yemek Menüsü (2) + Döviz (1) */}
        <div className="lg:col-span-2 min-h-[260px] lg:h-[320px] min-w-0">
          <TodaysMenuWidget />
        </div>
        <div className="h-[320px] min-w-0">
          <CurrencyWidget />
        </div>
      </div>
    </div>
  );
}

interface StatCardProps {
  title: string;
  value: string;
  icon: LucideIcon;
  trend: string;
  badge?: string;
  color: string;
  onClick?: () => void;
}

function StatCard({
  title,
  value,
  icon: Icon,
  trend,
  badge,
  color,
  onClick,
}: StatCardProps) {
  return (
    <div
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={cn(
        "bg-card p-4 rounded-2xl border border-border shadow-sm hover:shadow-md transition-all group",
        onClick && "cursor-pointer hover:border-primary/40",
      )}
    >
      <div className="flex justify-between items-start mb-3">
        <div className={cn("p-2.5 rounded-xl text-card shadow-lg", color)}>
          <Icon size={20} />
        </div>
        {badge && (
          <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground py-1 px-2 bg-muted rounded-md hidden lg:inline-block group-hover:text-foreground transition-colors">
            {badge}
          </span>
        )}
      </div>
      <div>
        <h3 className="text-muted-foreground text-[10px] font-black uppercase tracking-[0.15em] mb-1">
          {title}
        </h3>
        <p className="text-2xl font-black text-foreground tracking-tighter">
          {value}
        </p>
        <p className="text-[10px] font-bold text-muted-foreground/60 mt-1 italic">
          {trend}
        </p>
      </div>
    </div>
  );
}
