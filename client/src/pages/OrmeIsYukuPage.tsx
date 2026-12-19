import { useOutletContext } from "react-router-dom";
import { Layers, Database, SlidersHorizontal, ArrowUpRight } from "lucide-react";
import type { OrmeIsYukuOutletContext } from "@/components/layout/OrmeIsYukuLayout";

export default function OrmeIsYukuPage() {
  const { openGrupSetModal } = useOutletContext<OrmeIsYukuOutletContext>();

  return (
    <div className="flex flex-col space-y-4 w-full h-full">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={openGrupSetModal}
          className="group text-left p-5 rounded-2xl bg-card border border-amber-500/30 hover:border-amber-500 hover:shadow-lg hover:shadow-amber-500/5 transition-all flex items-start gap-4 cursor-pointer"
        >
          <div className="p-3 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 shrink-0 group-hover:scale-105 transition-transform">
            <Layers size={20} />
          </div>
          <div className="space-y-1 flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold text-sm uppercase tracking-tight group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                Gruplama &amp; Set Yönetimi
              </h3>
              <ArrowUpRight
                size={16}
                className="text-muted-foreground group-hover:text-amber-500 shrink-0"
              />
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              İşyeri No bazında hangi YZ kodlarının hangi makinede ve sette örüldüğünü görüntüleyin, düzenleyin ve yeni YZ ekleyin.
            </p>
          </div>
        </button>

        <div className="p-5 rounded-2xl bg-card border border-border/70 flex items-start gap-4 opacity-75">
          <div className="p-3 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 shrink-0">
            <SlidersHorizontal size={20} />
          </div>
          <div className="space-y-1">
            <h3 className="font-bold text-sm uppercase tracking-tight">
              İşyeri Yükü Dashboard
            </h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Sipariş hedef miktarları, işyeri yükü grafikleri ve set dağılımı (bir sonraki aşamada eklenecek).
            </p>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-card border border-border/70 flex items-start gap-4 opacity-75">
          <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
            <Database size={20} />
          </div>
          <div className="space-y-1">
            <h3 className="font-bold text-sm uppercase tracking-tight">
              Veri Kaynağı &amp; Aktarım
            </h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              <code>dbo.orme_tablo</code> aktif — 2.461 YZ kaydı hazır.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
