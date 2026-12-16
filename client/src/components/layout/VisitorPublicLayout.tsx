import { Outlet } from "react-router-dom";

export default function VisitorPublicLayout() {
  return (
    <div className="min-h-screen w-full bg-muted/30 flex flex-col items-center justify-start py-6 sm:py-8 px-4 sm:px-6">
      {/* Üst Logo ve Kurumsal Başlık */}
      <div className="w-full max-w-xl flex flex-col items-center mb-5 text-center">
        <img
          src="/midas-logo.png"
          alt="Midas Hediyelik Eşya"
          className="h-16 sm:h-20 w-auto object-contain mb-2.5 drop-shadow-sm select-none"
        />
        <h1 className="text-lg sm:text-xl font-black tracking-tight text-foreground">
          Midas Hediyelik Eşya
        </h1>
        <p className="text-xs font-semibold text-muted-foreground mt-0.5 uppercase tracking-wider">
          Ziyaretçi Kayıt ve Bilgilendirme Sistemi
        </p>
      </div>

      {/* Form & İçerik Alanı */}
      <div className="w-full max-w-xl bg-card border border-border/80 shadow-lg shadow-black/5 rounded-2xl p-5 sm:p-7">
        <Outlet />
      </div>

      <footer className="mt-8 text-center text-[11px] text-muted-foreground font-semibold">
        © {new Date().getFullYear()} Midas Hediyelik Eşya San. ve Tic. A.Ş. • Bilgi İşlem Departmanı
      </footer>
    </div>
  );
}
