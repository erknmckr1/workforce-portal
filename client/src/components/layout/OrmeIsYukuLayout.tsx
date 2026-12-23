import { useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { BarChart3, Layers } from "lucide-react";
import TerminalHeader from "./TerminalHeader";
import OrmeGrupSetModal from "@/components/orme/OrmeGrupSetModal";

export interface OrmeIsYukuOutletContext {
  openGrupSetModal: () => void;
}

export default function OrmeIsYukuLayout() {
  const location = useLocation();
  const [isGrupSetModalOpen, setIsGrupSetModalOpen] = useState(false);
  const isFromReports = location.pathname.startsWith("/reports/");

  return (
    <div className="flex flex-col h-screen w-screen min-w-full bg-background overflow-hidden relative">
      {/* REUSABLE TERMINAL HEADER */}
      <TerminalHeader
        title="Örme İş Yükü"
        badgeText="Üretim Planlama"
        icon={<BarChart3 size={16} />}
        accentColor="blue"
        backUrl={isFromReports ? "/reports" : "/mes-screens"}
        backLabel={isFromReports ? "Raporlar" : "Üretim Ekranları"}
        showKioskButton={false}
        customAction={{
          label: "Gruplama & Set Yönetimi",
          icon: <Layers size={14} />,
          onClick: () => setIsGrupSetModalOpen(true),
        }}
      />

      {/* SAYFA İÇERİĞİ - TAM EKRAN */}
      <main className="flex-1 overflow-y-auto bg-muted/20 custom-scrollbar p-2.5 sm:p-4 w-full min-w-full">
        <div className="w-full min-w-full h-full">
          <Outlet
            context={
              {
                openGrupSetModal: () => setIsGrupSetModalOpen(true),
              } satisfies OrmeIsYukuOutletContext
            }
          />
        </div>
      </main>

      {/* GRUPLAMA & SET YÖNETİMİ MODALI */}
      <OrmeGrupSetModal
        open={isGrupSetModalOpen}
        onClose={() => setIsGrupSetModalOpen(false)}
      />
    </div>
  );
}
