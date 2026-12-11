import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { BarChart3, Layers, ListFilter } from "lucide-react";
import TerminalHeader from "./TerminalHeader";
import { useAuthStore } from "@/store/authStore";
import { hasPermission } from "@/lib/permissions";

export default function PartiTakibiLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const isReportPage =
    location.pathname.includes("/parti-raporu") ||
    location.pathname.includes("/reports/parti-takibi");
  const canViewReport = hasPermission(user, "reports.parti_takibi");

  return (
    <div className="flex flex-col h-screen w-screen min-w-full bg-background overflow-hidden relative">
      <TerminalHeader
        title={isReportPage ? "Parti Süre Raporu" : "Parti Takibi Kiosk"}
        badgeText={isReportPage ? "Süre Analizi" : "Kayıt Terminali"}
        icon={isReportPage ? <BarChart3 size={16} /> : <Layers size={16} />}
        accentColor="indigo"
        backUrl={isReportPage ? "/reports" : undefined}
        backLabel={isReportPage ? "Raporlar Merkezi" : undefined}
        showKioskButton={!isReportPage}
        customAction={
          isReportPage
            ? {
                label: "Parti Girişi",
                icon: <ListFilter size={14} />,
                onClick: () => navigate("/parti-takibi"),
              }
            : canViewReport
            ? {
                label: "Parti Raporu",
                icon: <BarChart3 size={14} />,
                onClick: () => navigate("/parti-raporu"),
              }
            : undefined
        }
      />

      {/* SAYFA İÇERİĞİ (Full Width / Split View Ready) */}
      <main
        className={
          isReportPage
            ? "flex-1 overflow-y-auto lg:overflow-hidden bg-muted/20 custom-scrollbar p-2 sm:p-2.5 lg:p-3 w-full"
            : "flex-1 overflow-y-auto bg-muted/20 custom-scrollbar p-2.5 sm:p-4 lg:p-6 w-full"
        }
      >
        <div className="w-full h-full min-h-0">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
