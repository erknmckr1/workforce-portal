import { useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { useAuthStore } from "./store/authStore";
import apiClient from "./lib/api";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import PersonnelManagement from "./pages/PersonnelManagement";
import MainLayout from "./components/layout/MainLayout";
import PartiTakibiLayout from "./components/layout/PartiTakibiLayout";
import HurdaTakibiLayout from "./components/layout/HurdaTakibiLayout";
import QrGeneratorLayout from "./components/layout/QrGeneratorLayout";
import MeasurementLayout from "./components/layout/MeasurementLayout";
import OrmeIsYukuLayout from "./components/layout/OrmeIsYukuLayout";
import VisitorTrackingLayout from "./components/layout/VisitorTrackingLayout";
import VisitorPublicLayout from "./components/layout/VisitorPublicLayout";
import VisitorTrackingPage from "./pages/VisitorTrackingPage";
import VisitorRegisterPage from "./pages/VisitorRegisterPage";
import LeaveAnalyticsLayout from "./components/layout/LeaveAnalyticsLayout";
import KaliteRaporuLayout from "./components/layout/KaliteRaporuLayout";
import MilyemRaporuLayout from "./components/layout/MilyemRaporuLayout";
import LeaveKPIsPage from "./pages/LeaveKPIsPage";
import ProtectedRoute from "./components/layout/ProtectedRoute";
import SettingsIndex from "./pages/settings/SettingsIndex";
import Approvals from "./pages/settings/Approvals";
import RolesMatrix from "./pages/settings/RolesMatrix";
import { REPORT_PERMISSIONS } from "./lib/permissions";
import Leaves from "./pages/Leaves";
import LeaveApprovals from "./pages/LeaveApprovals";
import AllLeaves from "./pages/AllLeaves";
import SecurityScreen from "./pages/SecurityScreen";
import Infirmary from "./pages/Infirmary";
import KioskPage from "./pages/KioskPage";
import CompanyCalendarManager from "./pages/CompanyCalendarManager";
import YearlyCalendarPage from "./pages/YearlyCalendarPage";
import FoodMenuPage from "./pages/FoodMenuPage";
import FoodMenuManager from "./pages/settings/FoodMenuManager";
import Home from "./pages/Home";
import UretimTerminal from "./pages/UretimTerminal";
import MesScreensNavigator from "./pages/MesScreensNavigator";
import OrmeIsYukuPage from "./pages/OrmeIsYukuPage";
import MesQrGeneratorPage from "./pages/MesQrGeneratorPage";
import MeasurementMonitoring from "./pages/MeasurementMonitoring";
import PartiTakibi from "./pages/PartiTakibi";
import PartiRaporuPage from "./pages/PartiRaporuPage";
import HurdaTakibi from "./pages/HurdaTakibi";
import HurdaRaporuPage from "./pages/HurdaRaporuPage";
import Reports from "./pages/Reports";
import PersonnelMovementReport from "./pages/PersonnelMovementReport";
import KaliteKontrolRaporu from "./pages/KaliteKontrolRaporu";
import MilyemKontrolPage from "./pages/MilyemKontrolPage";
import PhoneDirectoryPage from "./pages/PhoneDirectoryPage";
import PhoneDirectoryManager from "./pages/settings/PhoneDirectoryManager";
import DocumentManager from "./pages/settings/DocumentManager";
import VisitorContactsSettings from "./pages/settings/VisitorContactsSettings";
import SurveyManager from "./pages/settings/SurveyManager";
import ITRequests from "./pages/ITRequests";
import ITSupportDashboard from "./pages/settings/ITSupportDashboard";
import DataExport from "./pages/DataExport";
import { ThemeProvider } from "./components/theme-provider";
import { ConfirmProvider } from "@/providers/ConfirmProvider";
import "./App.css";

import { Toaster } from "@/components/ui/sonner"; 
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes standard stale time
      retry: 1,
    },
  },
});

function AuthLayoutWrapper({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuthStore();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
}

function App() {
  const { isLoading, login, logout, setCheckingAuth } = useAuthStore();

  useEffect(() => {
    // Uygulama yüklendiğinde Cookie'deki oturumu kontrol et (checkAuth endpointi)
    const checkUserAuth = async () => {
      try {
        setCheckingAuth(true);
        const response = await apiClient.get("/auth/check");
        if (response.data.authenticated) {
          login(response.data.user);
        } else {
          logout();
        }
      } catch {
        // Oturum yoksa veya hata varsa logouthale getir
        logout();
      } finally {
        setCheckingAuth(false);
      }
    };

    checkUserAuth();
  }, [login, logout, setCheckingAuth]);

  // Sayfa İlk Yüklenirken (API Cevabı Bekleniyor)
  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <svg className="animate-spin h-8 w-8 text-primary" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <span className="text-muted-foreground font-medium ">Oturum kontrol ediliyor...</span>
        </div>
      </div>
    );
  }

  return (
    <ThemeProvider defaultTheme="system" storageKey="midas-theme">
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <Toaster position="top-center" richColors />
          <ConfirmProvider>
          <Routes>
            {/* 1. Herkese Açık Ana Sayfa (Intranet) */}
            <Route path="/" element={<Home />} />

            {/* 2. Giriş Sayfası */}
            <Route
              path="/login"
              element={<Login />}
            />

            <Route path="/kiosk-terminal" element={<KioskPage />} />
            
            {/* 2.5 MES Terminal (Üretim Ekranları) - Tam Ekran */}
            <Route path="/uretim/:section/:areaName" element={<UretimTerminal />} />

            {/* 2.6 Parti Takibi - Bağımsız Kiosk Terminal (Şifresiz / Doğrudan Erişim) */}
            <Route element={<PartiTakibiLayout />}>
              <Route path="/parti-takibi" element={<PartiTakibi />} />
            </Route>

            {/* 2.6.1 Parti Süre Raporu - Yetki Korumalı (reports.parti_takibi) */}
            <Route
              element={
                <AuthLayoutWrapper>
                  <ProtectedRoute requiredPermission="reports.parti_takibi" />
                </AuthLayoutWrapper>
              }
            >
              <Route element={<PartiTakibiLayout />}>
                <Route path="/parti-raporu" element={<PartiRaporuPage />} />
                <Route path="/reports/parti-takibi" element={<PartiRaporuPage />} />
              </Route>
            </Route>

            {/* 2.7 Hurda Takibi - Kendine Özgü Layout ile */}
            <Route
              element={
                <AuthLayoutWrapper>
                  <HurdaTakibiLayout />
                </AuthLayoutWrapper>
              }
            >
              <Route path="/hurda-takibi" element={<HurdaTakibi />} />
            </Route>

            {/* 2.7.1 Hurda Raporu - Yetki Korumalı (reports.scrap) */}
            <Route
              element={
                <AuthLayoutWrapper>
                  <ProtectedRoute requiredPermission="reports.scrap" />
                </AuthLayoutWrapper>
              }
            >
              <Route element={<HurdaTakibiLayout />}>
                <Route path="/hurda-raporu" element={<HurdaRaporuPage />} />
                <Route path="/reports/hurda-raporu" element={<HurdaRaporuPage />} />
              </Route>
            </Route>

            {/* 2.8 QR Etiket Oluşturucu - Bağımsız Terminal Layout ile */}
            <Route element={<QrGeneratorLayout />}>
              <Route path="/mes-qr-generator" element={<MesQrGeneratorPage />} />
            </Route>

            {/* 2.8.1 MES Ölçüm Takip & Tolerans İzleme - Bağımsız Terminal Layout ile */}
            <Route element={<MeasurementLayout />}>
              <Route path="/mes-measurements" element={<MeasurementMonitoring />} />
            </Route>

            {/* 2.8.2 Örme İş Yükü - Yetki Korumalı (reports.orme_isyuku) */}
            <Route
              element={
                <AuthLayoutWrapper>
                  <ProtectedRoute requiredPermission="reports.orme_isyuku" />
                </AuthLayoutWrapper>
              }
            >
              <Route element={<OrmeIsYukuLayout />}>
                <Route path="/orme-isyuku" element={<OrmeIsYukuPage />} />
                <Route path="/reports/orme-isyuku" element={<OrmeIsYukuPage />} />
              </Route>
            </Route>

            {/* 2.9 Dış Ziyaretçi QR Kayıt - Bağımsız Public Mobil Layout (Şifresiz) */}
            <Route element={<VisitorPublicLayout />}>
              <Route path="/ziyaretci-kayit" element={<VisitorRegisterPage />} />
              <Route path="/midas-ziyaretci-form" element={<VisitorRegisterPage />} />
              <Route path="/qr" element={<VisitorRegisterPage />} />
            </Route>

            {/* 2.10 Ziyaretçi Takip Sistemi - Bağımsız Güvenlik Terminal Layout */}
            <Route
              element={
                <AuthLayoutWrapper>
                  <ProtectedRoute requiredPermission="security.visitors" />
                </AuthLayoutWrapper>
              }
            >
              <Route element={<VisitorTrackingLayout />}>
                <Route path="/visitors" element={<VisitorTrackingPage />} />
                <Route path="/security/visitors" element={<Navigate to="/visitors" replace />} />
              </Route>
            </Route>

            {/* 2.11 İzin & Devamsızlık Süreç Analitiği - Bağımsız Raporlama Layout */}
            <Route
              element={
                <AuthLayoutWrapper>
                  <ProtectedRoute requiredPermission="reports.leave_kpis" />
                </AuthLayoutWrapper>
              }
            >
              <Route element={<LeaveAnalyticsLayout />}>
                <Route path="/reports/leave-kpis" element={<LeaveKPIsPage />} />
              </Route>
            </Route>

            {/* 2.12 Kalite Kontrol & Tamir Analizi - Bağımsız Tam Ekran Raporlama Layout (Sidebar Yok) */}
            <Route
              element={
                <AuthLayoutWrapper>
                  <ProtectedRoute requiredPermission="reports.quality_control" />
                </AuthLayoutWrapper>
              }
            >
              <Route element={<KaliteRaporuLayout />}>
                <Route path="/kalite-kontrol-raporu" element={<KaliteKontrolRaporu />} />
                <Route path="/reports/quality" element={<KaliteKontrolRaporu />} />
                <Route path="/reports/quality-control" element={<KaliteKontrolRaporu />} />
              </Route>
            </Route>

            {/* 2.13 Atölye Günlük Milyem Kontrolü (FR.KL.76) - Bağımsız Tam Ekran Layout */}
            <Route
              element={
                <AuthLayoutWrapper>
                  <ProtectedRoute requiredPermission="reports.milyem" />
                </AuthLayoutWrapper>
              }
            >
              <Route element={<MilyemRaporuLayout />}>
                <Route path="/milyem-kontrol" element={<MilyemKontrolPage />} />
                <Route path="/reports/milyem-kontrol" element={<MilyemKontrolPage />} />
              </Route>
            </Route>

            {/* 3. Korumalı Rotalar (Layout ile birlikte) */}
            <Route
              element={
                <AuthLayoutWrapper>
                  <MainLayout />
                </AuthLayoutWrapper>
              }
            >
              {/* Panel (Eski Dashboard) */}
              <Route element={<ProtectedRoute requiredPermission="portal.dashboard" />}>
                <Route path="panel" element={<Dashboard />} />
              </Route>

              {/* İzinlerim */}
              <Route element={<ProtectedRoute requiredPermission="leave.own" />}>
                <Route path="leaves" element={<Leaves />} />
              </Route>

              {/* Onay Bekleyenler */}
              <Route element={<ProtectedRoute requiredPermission="leave.approve" />}>
                <Route path="leave-approvals" element={<LeaveApprovals />} />
              </Route>

              {/* Tüm İzinler */}
              <Route element={<ProtectedRoute requiredPermission="leave.view_all" />}>
                <Route path="all-leaves" element={<AllLeaves />} />
              </Route>

              {/* Personel Yönetimi */}
              <Route element={<ProtectedRoute requiredPermission="personnel.manage" />}>
                <Route path="management" element={<PersonnelManagement />} />
              </Route>

              {/* Güvenlik Paneli */}
              <Route element={<ProtectedRoute requiredPermission="security.exits" />}>
                <Route path="security" element={<SecurityScreen />} />
              </Route>

              {/* Revir İşlemleri */}
              <Route element={<ProtectedRoute requiredPermission="infirmary.manage" />}>
                <Route path="infirmary" element={<Infirmary />} />
              </Route>

              {/* Raporlar */}
              <Route element={<ProtectedRoute requiredPermission={REPORT_PERMISSIONS} />}>
                <Route path="reports" element={<Reports />} />
              </Route>
              <Route element={<ProtectedRoute requiredPermission="reports.personnel_movement" />}>
                <Route path="reports/personnel-movement" element={<PersonnelMovementReport />} />
              </Route>
              
              {/* Sistem Ayarları */}
              <Route element={<ProtectedRoute requiredPermission="settings.general" />}>
                <Route path="settings" element={<Navigate to="/settings/general" replace />} />
                <Route path="settings/general" element={<SettingsIndex />} />
              </Route>
              <Route element={<ProtectedRoute requiredPermission="settings.roles" />}>
                <Route path="settings/roles" element={<RolesMatrix />} />
              </Route>
              <Route element={<ProtectedRoute requiredPermission="settings.approvals" />}>
                <Route path="settings/approvals" element={<Approvals />} />
              </Route>
              
              {/* Ayarlar ve Yönetim Ekranları */}
              <Route element={<ProtectedRoute requiredPermission="settings.food_menu" />}>
                <Route path="settings/food-menu" element={<FoodMenuManager />} />
              </Route>
              <Route element={<ProtectedRoute requiredPermission="settings.phone_directory" />}>
                <Route path="settings/phone-directory" element={<PhoneDirectoryManager />} />
              </Route>
              <Route element={<ProtectedRoute requiredPermission="settings.documents" />}>
                <Route path="settings/documents" element={<DocumentManager />} />
              </Route>
              <Route element={<ProtectedRoute requiredPermission="settings.visitor_contacts" />}>
                <Route path="settings/visitor-contacts" element={<VisitorContactsSettings />} />
              </Route>
              <Route element={<ProtectedRoute requiredPermission="settings.surveys" />}>
                <Route path="settings/surveys" element={<SurveyManager />} />
              </Route>
              {/* Takvim Yönetimi */}
              <Route element={<ProtectedRoute requiredPermission="settings.calendar" />}>
                <Route path="calendar-manager" element={<CompanyCalendarManager />} />
              </Route>

              {/* Araçlar & IT */}
              <Route element={<ProtectedRoute requiredPermission="tools.yearly_plan" />}>
                <Route path="yearly-plan" element={<YearlyCalendarPage />} />
              </Route>
              <Route element={<ProtectedRoute requiredPermission="tools.food_menu" />}>
                <Route path="food-menu" element={<FoodMenuPage />} />
              </Route>
              <Route element={<ProtectedRoute requiredPermission="tools.phone_directory" />}>
                <Route path="phone-directory" element={<PhoneDirectoryPage />} />
              </Route>
              <Route element={<ProtectedRoute requiredPermission="it.requests" />}>
                <Route path="it-requests" element={<ITRequests />} />
              </Route>

              {/* Üretim Ekranları Gezgini */}
              <Route element={<ProtectedRoute requiredPermission="mes.screens" />}>
                <Route path="mes-screens" element={<MesScreensNavigator />} />
              </Route>

              {/* Veri Dışa Aktarma Merkezi */}
              <Route element={<ProtectedRoute requiredPermission="reports.export_data" />}>
                <Route path="export-data" element={<DataExport />} />
              </Route>

              {/* IT Destek Yönetim Paneli */}
              <Route element={<ProtectedRoute requiredPermission="it.manage" />}>
                <Route path="settings/it-support" element={<ITSupportDashboard />} />
              </Route>

              {/* 404 Yönlendirme */}
              <Route path="*" element={<Navigate to="/" />} />
            </Route>
          </Routes>
          </ConfirmProvider>
        </BrowserRouter>
        <ReactQueryDevtools initialIsOpen={false} />
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;

