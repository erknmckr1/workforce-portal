import React from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "@/store/authStore";
import { hasPermission } from "@/lib/permissions";
import {
  Settings,
  Droplets,
  Zap,
  Hammer,
  Scissors,
  Activity,
  ShieldCheck,
  ChevronRight,
  Monitor,
  Scale,
  Layers,
  AlertTriangle,
  QrCode,
  BarChart3,
} from "lucide-react";

interface ScreenCard {
  id: string;
  title: string;
  area: string;
  section: string;
  icon: React.ReactNode;
  color: string;
  description: string;
}

const screens: ScreenCard[] = [
  {
    id: "taslama",
    title: "Taslama",
    area: "taslama",
    section: "atolye",
    icon: <Settings size={32} />,
    color: "from-amber-500 to-orange-600",
    description: "Taslama istasyonundaki işlerinizi ve ayarlarınızı yönetin.",
  },
  {
    id: "tezgah",
    title: "Tezgah",
    area: "tezgah",
    section: "atolye",
    icon: <Monitor size={32} />,
    color: "from-blue-500 to-indigo-600",
    description: "Tezgah ekranında üretim ve parça durumlarını takip edin.",
  },
  {
    id: "cila",
    title: "Cila",
    area: "cila",
    section: "atolye",
    icon: <Zap size={32} />,
    color: "from-purple-500 to-pink-600",
    description: "Cila istasyonu aktif operasyonları ve durum izleme.",
  },
  {
    id: "kalite",
    title: "Kalite Kontrol",
    area: "kalite",
    section: "atolye",
    icon: <ShieldCheck size={32} />,
    color: "from-emerald-500 to-teal-600",
    description: "Kalite kontrol süreçlerini ve standartları doğrulayın.",
  },
  {
    id: "buzlama",
    title: "Buzlama",
    area: "buzlama",
    section: "atolye",
    icon: <Droplets size={32} />,
    color: "from-cyan-500 to-blue-600",
    description: "Buzlama ünitesi parça ölçüm ve süreç takibi.",
  },
  {
    id: "dokum",
    title: "Döküm",
    area: "dokum",
    section: "atolye",
    icon: <Droplets size={32} />,
    color: "from-cyan-500 to-pink-600",
    description: "Döküm ünitesi parça ölçüm ve süreç takibi.",
  },
  {
    id: "cekic",
    title: "Çekiç",
    area: "cekic",
    section: "atolye",
    icon: <Hammer size={32} />,
    color: "from-red-500 to-rose-600",
    description: "Çekiç istasyonu operatör ve makine yönetim paneli.",
  },
  {
    id: "kurutiras",
    title: "Kuru Tıraş",
    area: "kurutiras",
    section: "atolye",
    icon: <Scissors size={32} />,
    color: "from-lime-500 to-green-600",
    description: "Kuru tıraş istasyonu iş emirleri ve mola durumları.",
  },
  {
    id: "telcekme",
    title: "Tel Çekme",
    area: "telcekme",
    section: "atolye",
    icon: <Activity size={32} />,
    color: "from-orange-500 to-amber-600",
    description: "Tel çekme hattı süreç izleme ve makine performansları.",
  },
  {
    id: "olcum-takip",
    title: "Ölçüm Takip",
    area: "olcum-takip",
    section: "atolye",
    icon: <Scale size={32} />,
    color: "from-orange-500 to-yellow-600",
    description: "Malzeme kodu ile istasyonların ölçüm geçmişini inceleyin.",
  },
  {
    id: "parti-takibi",
    title: "Parti Takibi",
    area: "parti-takibi",
    section: "atolye",
    icon: <Layers size={32} />,
    color: "from-indigo-500 to-violet-600",
    description: "Üretim partilerini, lot aşamalarını ve süreç takibini inceleyin.",
  },
  {
    id: "hurda-takibi",
    title: "Hurda Takibi",
    area: "hurda-takibi",
    section: "atolye",
    icon: <AlertTriangle size={32} />,
    color: "from-rose-500 to-red-600",
    description: "Hatalı ve hurdaya ayrılan parçaların fotoğraflı ve nedenli takibini yapın.",
  },
  {
    id: "qr-olusturucu",
    title: "Ücretsiz QR Oluşturucu",
    area: "qr-olusturucu",
    section: "atolye",
    icon: <QrCode size={32} />,
    color: "from-teal-500 to-emerald-600",
    description: "Malzeme numarası ve gramaj bilgileriyle hızlı QR kodlu etiket oluşturup yazdırın.",
  },
  {
    id: "orme-isyuku",
    title: "Örme İş Yükü",
    area: "orme-isyuku",
    section: "atolye",
    icon: <BarChart3 size={32} />,
    color: "from-sky-500 to-indigo-600",
    description: "Örme işyeri yükü, set bazlı dağılım ve örme ana tablosunu yönetin.",
  },
];

const MesScreensNavigator = () => {
  const navigate = useNavigate();
  const { user } = useAuthStore();

  const visibleScreens = screens.filter((s) =>
    s.id === "orme-isyuku" ? hasPermission(user, "reports.orme_isyuku") : true
  );

  return (
    <div className="flex flex-col space-y-8">
      {/* Header Area */}
      <div className="relative overflow-hidden p-8 rounded-[2rem] bg-linear-to-br from-primary/10 via-primary/5 to-transparent border border-primary/10">
        <div className="absolute top-0 right-0 w-64 h-64 bg-primary/10 blur-[80px] -mr-32 -mt-32 rounded-full" />
        <div className="relative z-10 flex flex-col md:flex-row items-center gap-6 text-center md:text-left">
          <div className="p-5 bg-primary rounded-3xl shadow-xl shadow-primary/20">
            <Monitor size={40} className="text-primary-foreground" />
          </div>
          <div className="space-y-1">
            <h1 className="text-3xl font-black tracking-tight uppercase">
              MES Terminal Gezgini
            </h1>
            <p className="text-sm text-muted-foreground font-medium max-w-xl">
              Üretim bölümlerine hızlı erişim sağlayın. İzlemek veya veri girişi
              yapmak istediğiniz terminali aşağıdan seçebilirsiniz.
            </p>
          </div>
        </div>
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {visibleScreens.map((screen) => (
          <button
            key={screen.id}
            onClick={() => {
              if (screen.id === "olcum-takip") {
                navigate("/mes-measurements");
              } else if (screen.id === "parti-takibi") {
                navigate("/parti-takibi");
              } else if (screen.id === "hurda-takibi") {
                navigate("/hurda-takibi");
              } else if (screen.id === "qr-olusturucu") {
                navigate("/mes-qr-generator");
              } else if (screen.id === "orme-isyuku") {
                navigate("/orme-isyuku");
              } else {
                navigate(`/uretim/${screen.section}/${screen.area}`);
              }
            }}
            className="group relative flex flex-col items-start p-6 bg-card border border-border rounded-[2.5rem] text-left transition-all hover:shadow-2xl hover:shadow-primary/5 hover:border-primary/50 overflow-hidden cursor-pointer"
          >
            <div
              className={`p-4 bg-linear-to-br ${screen.color} text-card rounded-2xl mb-6 shadow-lg shadow-black/5 group-hover:scale-110 transition-transform duration-500`}
            >
              {screen.icon}
            </div>

            <div className="space-y-2 relative z-10 flex-1">
              <h3 className="text-xl font-black uppercase tracking-tight group-hover:text-primary transition-colors">
                {screen.title}
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed font-medium">
                {screen.description}
              </p>
            </div>

            <div className="mt-6 flex items-center gap-2 text-xs font-black uppercase tracking-widest text-primary opacity-0 group-hover:opacity-100 transition-all transform -translate-x-2.5 group-hover:translate-x-0 duration-500">
              {screen.id === "olcum-takip" || screen.id === "parti-takibi" || screen.id === "hurda-takibi" || screen.id === "qr-olusturucu" || screen.id === "orme-isyuku" ? "İncele" : "Giriş Yap"}{" "}
              <ChevronRight size={14} />
            </div>

            {/* Decorative corner element */}
            <div className="absolute bottom-0 right-0 p-1 opacity-10">
              {screen.id === "olcum-takip" ? (
                <Scale size={48} className="text-muted-foreground" />
              ) : screen.id === "parti-takibi" ? (
                <Layers size={48} className="text-muted-foreground" />
              ) : screen.id === "hurda-takibi" ? (
                <AlertTriangle size={48} className="text-muted-foreground" />
              ) : screen.id === "qr-olusturucu" ? (
                <QrCode size={48} className="text-muted-foreground" />
              ) : screen.id === "orme-isyuku" ? (
                <BarChart3 size={48} className="text-muted-foreground" />
              ) : (
                <Monitor size={48} className="text-muted-foreground" />
              )}
            </div>
          </button>
        ))}
      </div>

    </div>
  );
};

export default MesScreensNavigator;
