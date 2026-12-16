import { useState, useEffect } from "react";
import { useLocation, Link } from "react-router-dom";
import {
  LayoutDashboard,
  CalendarDays,
  Users,
  Settings,
  LogOut,
  ChevronLeft,
  ChevronDown,
  FileText,
  ShieldCheck,
  MonitorSmartphone,
  Wrench,
  CalendarRange,
  Phone,
  LifeBuoy,
  FileSpreadsheet,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/authStore";
import { hasPermission, isAdminUser, REPORT_PERMISSIONS } from "@/lib/permissions";
import apiClient from "@/lib/api";
import { toast } from "sonner";
import { useModuleStore } from "@/store/moduleStore";

interface SidebarChildItem {
  title: string;
  path: string;
  icon?: typeof CalendarRange;
  permission?: string | string[];
}

interface SidebarMenuItem {
  title: string;
  icon: typeof LayoutDashboard;
  path?: string;
  permission?: string | string[];
  children?: SidebarChildItem[];
}

const menuItems: SidebarMenuItem[] = [
  {
    title: "Panel",
    icon: LayoutDashboard,
    path: "/panel",
    permission: "portal.dashboard",
  },
  {
    title: "İzin İşlemleri",
    icon: CalendarDays,
    children: [
      {
        title: "İzinlerim",
        path: "/leaves",
        permission: "leave.own",
      },
      {
        title: "Onay Bekleyenler",
        path: "/leave-approvals",
        permission: "leave.approve",
      },
      {
        title: "Tüm İzinler",
        path: "/all-leaves",
        permission: "leave.view_all",
      },
      {
        title: "Revir İşlemleri",
        path: "/infirmary",
        permission: "infirmary.manage",
      },
    ],
  },
  {
    title: "Personel Yönetimi",
    icon: Users,
    path: "/management",
    permission: "personnel.manage",
  },
  {
    title: "Güvenlik Paneli",
    icon: ShieldCheck,
    children: [
      {
        title: "Personel Çıkışları",
        path: "/security",
        permission: "security.exits",
      },
      {
        title: "Ziyaretçi Takibi",
        path: "/visitors",
        permission: "security.visitors",
      },
    ],
  },
  {
    title: "Üretim Ekranları",
    icon: MonitorSmartphone,
    path: "/mes-screens",
    permission: "mes.screens",
  },
  {
    title: "IT Desteği",
    icon: LifeBuoy,
    children: [
      {
        title: "Destek Taleplerim",
        path: "/it-requests",
        permission: "it.requests",
      },
      {
        title: "Talep Yönetimi",
        path: "/settings/it-support",
        permission: "it.manage",
      },
    ],
  },
  {
    title: "Araçlar",
    icon: Wrench,
    children: [
      {
        title: "Senelik Plan",
        path: "/yearly-plan",
        icon: CalendarRange,
        permission: "tools.yearly_plan",
      },
      {
        title: "Yemek Menüsü",
        path: "/food-menu",
        icon: FileText,
        permission: "tools.food_menu",
      },
      {
        title: "Telefon Rehberi",
        path: "/phone-directory",
        icon: Phone,
        permission: "tools.phone_directory",
      },
      {
        title: "Raporlar",
        path: "/reports",
        permission: REPORT_PERMISSIONS,
      },
      {
        title: "Veri Dışa Aktarma",
        path: "/export-data",
        icon: FileSpreadsheet,
        permission: "reports.export_data",
      },
    ],
  },
  {
    title: "Ayarlar",
    icon: Settings,
    children: [
      {
        title: "Genel Ayarlar",
        path: "/settings/general",
        permission: "settings.general",
      },
      {
        title: "Rol & Yetki Matrisi",
        path: "/settings/roles",
        permission: "settings.roles",
      },
      {
        title: "Onay Hiyerarşisi",
        path: "/settings/approvals",
        permission: "settings.approvals",
      },
      {
        title: "Takvim Yönetimi",
        path: "/calendar-manager",
        permission: "settings.calendar",
      },
      {
        title: "Şifre Talepleri",
        path: "/password-resets",
        permission: "settings.password_resets",
      },
      {
        title: "Yemek Yönetimi",
        path: "/settings/food-menu",
        permission: "settings.food_menu",
      },
      {
        title: "Rehber Yönetimi",
        path: "/settings/phone-directory",
        permission: "settings.phone_directory",
      },
      {
        title: "Döküman Yönetimi",
        path: "/settings/documents",
        permission: "settings.documents",
      },
      {
        title: "Ziyaretçi Görüşme Ayarları",
        path: "/settings/visitor-contacts",
        permission: "settings.visitor_contacts",
      },
      {
        title: "Anket Yönetimi",
        path: "/settings/surveys",
        permission: "settings.surveys",
      },
    ],
  },
];

interface SidebarProps {
  isOpen: boolean;
  onToggle: () => void;
  collapsed: boolean;
  onCollapse: (val: boolean) => void;
}

export default function Sidebar({
  isOpen,
  onToggle,
  collapsed,
  onCollapse,
}: SidebarProps) {
  const location = useLocation();
  const { user, logout } = useAuthStore();
  const [expandedMenu, setExpandedMenu] = useState<string | null>(
    location.pathname.startsWith("/it-requests") ||
      location.pathname.startsWith("/settings/it-support")
      ? "IT Desteği"
      : location.pathname.startsWith("/settings") ||
        location.pathname.startsWith("/calendar-manager") ||
        location.pathname.startsWith("/password-resets")
        ? "Ayarlar"
        : location.pathname.startsWith("/yearly-plan") ||
          location.pathname.startsWith("/food-menu") ||
          location.pathname.startsWith("/phone-directory") ||
          location.pathname.startsWith("/reports")
          ? "Araçlar"
          : location.pathname.startsWith("/leaves") ||
            location.pathname.startsWith("/leave-approvals") ||
            location.pathname.startsWith("/all-leaves") ||
            location.pathname.startsWith("/infirmary")
            ? "İzin İşlemleri"
            : location.pathname.startsWith("/security") ||
              location.pathname.startsWith("/visitors")
              ? "Güvenlik Paneli"
              : null,
  );

  useEffect(() => {
    if (
      location.pathname.startsWith("/security") ||
      location.pathname.startsWith("/visitors")
    ) {
      setExpandedMenu("Güvenlik Paneli");
    } else if (
      location.pathname.startsWith("/it-requests") ||
      location.pathname.startsWith("/settings/it-support")
    ) {
      setExpandedMenu("IT Desteği");
    } else if (
      location.pathname.startsWith("/settings") ||
      location.pathname.startsWith("/calendar-manager") ||
      location.pathname.startsWith("/password-resets")
    ) {
      setExpandedMenu("Ayarlar");
    } else if (
      location.pathname.startsWith("/yearly-plan") ||
      location.pathname.startsWith("/food-menu") ||
      location.pathname.startsWith("/phone-directory") ||
      location.pathname.startsWith("/reports")
    ) {
      setExpandedMenu("Araçlar");
    } else if (
      location.pathname.startsWith("/leaves") ||
      location.pathname.startsWith("/leave-approvals") ||
      location.pathname.startsWith("/all-leaves") ||
      location.pathname.startsWith("/infirmary")
    ) {
      setExpandedMenu("İzin İşlemleri");
    }
  }, [location.pathname]);

  const handleLogout = async () => {
    try {
      sessionStorage.setItem("redirect_after_login", location.pathname + location.search);
      await apiClient.post("/auth/logout");
      logout();
      toast.success("Güvenli çıkış yapıldı.");
    } catch (error) {
      console.log(error);
      toast.error("Çıkış yapılırken bir hata oluştu.");
    }
  };

  return (
    <>
      {/* Mobile Overlay */}
      <div
        className={cn(
          "fixed inset-0 bg-background/80 backdrop-blur-sm z-40 lg:hidden transition-opacity duration-300",
          isOpen ? "opacity-100" : "opacity-0 pointer-events-none",
        )}
        onClick={onToggle}
      />

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex flex-col h-screen bg-card border-r border-border transition-all duration-300 ease-in-out lg:relative",
          collapsed ? "w-20" : "w-70",
          isOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
        )}
      >
        {/* Logo Alanı */}
        <div
          className={cn(
            "relative flex items-center justify-center border-b border-border/50 overflow-hidden shrink-0 h-20",
            collapsed ? "px-2" : "px-5"
          )}
        >
          <Link
            to="/panel"
            className="flex items-center justify-center transition-transform active:scale-95"
            title="Ana Panel"
          >
            <img
              src="/midas-logo.png"
              alt="Midas"
              className={cn(
                "object-contain select-none drop-shadow-sm transition-all duration-300",
                collapsed ? "w-15 h-auto" : "h-14 w-auto max-w-52"
              )}
            />
          </Link>

          {/* Mobile Close Button */}
          <button
            onClick={onToggle}
            className="absolute right-3 p-2 rounded-xl hover:bg-muted lg:hidden"
          >
            <ChevronLeft size={20} />
          </button>
        </div>

        {/* Menü Öğeleri */}
        <nav className={cn("flex-1 overflow-y-auto py-6 space-y-2 custom-scrollbar", collapsed ? "px-2" : "px-4")}>
          {(() => {
            const visibleMenuItems = menuItems
              .map((item) => {
                if (item.children) {
                  const allowedChildren = item.children.filter((child) =>
                    hasPermission(user, child.permission),
                  );
                  if (allowedChildren.length === 0) return null;
                  return { ...item, children: allowedChildren };
                }
                return hasPermission(user, item.permission) ? item : null;
              })
              .filter((item): item is SidebarMenuItem => item !== null);

            return visibleMenuItems.map((item) => {
                const hasChildren = !!item.children && item.children.length > 0;
                const isActive = hasChildren
                  ? item.children!.some(
                      (child) => location.pathname === child.path,
                    )
                  : location.pathname === item.path;
                const isExpanded = expandedMenu === item.title;
                const Icon = item.icon;

              return (
                <div key={item.title} className="flex flex-col space-y-1">
                  {hasChildren ? (
                    <button
                      type="button"
                      title={collapsed ? item.title : undefined}
                      onClick={() => {
                        if (collapsed) onCollapse(false);
                        setExpandedMenu(isExpanded ? null : item.title);
                      }}
                      className={cn(
                        "flex items-center rounded-xl transition-all group relative overflow-hidden h-12 cursor-pointer",
                        collapsed ? "justify-center px-0 w-12 mx-auto" : "gap-3 px-4 w-full",
                        isActive && !isExpanded
                          ? "bg-primary/10 text-primary"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      <Icon
                        size={20}
                        className={cn(
                          "shrink-0 transition-transform",
                          isActive ? "text-primary" : "group-hover:scale-110",
                        )}
                      />
                      {!collapsed && (
                        <>
                          <span className="font-bold text-sm tracking-tight whitespace-nowrap text-left flex-1 truncate">
                            {item.title}
                          </span>
                          <ChevronDown
                            size={16}
                            className={cn(
                              "shrink-0 transition-transform text-muted-foreground group-hover:text-foreground",
                              isExpanded ? "rotate-180" : "rotate-0",
                            )}
                          />
                        </>
                      )}
                    </button>
                  ) : (
                    <Link
                      to={item.path!}
                      title={collapsed ? item.title : undefined}
                      onClick={() => {
                        if (window.innerWidth < 1024) onToggle();
                      }}
                      className={cn(
                        "flex items-center rounded-xl transition-all group relative overflow-hidden h-12",
                        collapsed ? "justify-center px-0 w-12 mx-auto" : "gap-3 px-4 w-full",
                        isActive
                          ? "bg-primary text-primary-foreground shadow-lg shadow-primary/20"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      <Icon
                        size={20}
                        className={cn(
                          "shrink-0",
                          isActive
                            ? "scale-110"
                            : "group-hover:scale-110 transition-transform",
                        )}
                      />
                      {!collapsed && (
                        <span className="font-bold text-sm tracking-tight whitespace-nowrap truncate">
                          {item.title}
                        </span>
                      )}

                      {isActive && !collapsed && (
                        <div className="absolute left-0 w-1 h-6 bg-primary-foreground rounded-r-full transition-all duration-300" />
                      )}
                    </Link>
                  )}

                  {hasChildren && isExpanded && !collapsed && (
                    <div className="flex flex-col space-y-1 pl-12 pr-2 animate-in slide-in-from-top-2 duration-200">
                      {item.children!.map((child) => {
                          const isChildActive =
                            location.pathname === child.path;
                          return (
                            <Link
                              key={child.path}
                              to={child.path}
                              onClick={() => {
                                if (window.innerWidth < 1024) onToggle();
                              }}
                              className={cn(
                                "flex items-center h-10 px-4 rounded-xl text-sm font-bold transition-all relative overflow-hidden",
                                isChildActive
                                  ? "bg-primary text-primary-foreground shadow-md shadow-primary/20"
                                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
                              )}
                            >
                              <span>{child.title}</span>
                              {isChildActive && (
                                <div className="absolute left-0 w-1 h-4 bg-primary-foreground rounded-r-full" />
                              )}
                            </Link>
                          );
                        })}
                    </div>
                  )}
                </div>
              );
            });
          })()}
        </nav>

        {/* Alt Kısım: İşlemler & Çıkış */}
        <div className={cn("border-t border-border/50 space-y-2 py-4", collapsed ? "px-2" : "px-4")}>
          {/* Kiosk Açma Butonu */}
          {isAdminUser(user) && (
            <button
              type="button"
              title={collapsed ? "Kiosk Ekranı" : undefined}
              onClick={() => useModuleStore.getState().openPopup()}
              className={cn(
                "flex items-center h-12 rounded-xl transition-all bg-orange-500/10 hover:bg-orange-500 text-foreground hover:text-card group cursor-pointer",
                collapsed ? "justify-center px-0 w-12 mx-auto" : "gap-3 px-4 w-full",
              )}
            >
              <MonitorSmartphone
                size={20}
                className="shrink-0 group-hover:scale-110 transition-transform"
              />
              {!collapsed && (
                <span className="font-bold text-sm tracking-tight whitespace-nowrap">
                  Kiosk Ekranı
                </span>
              )}
            </button>
          )}

          {/* Oturumu Kapat */}
          <button
            type="button"
            title={collapsed ? "Oturumu Kapat" : undefined}
            onClick={handleLogout}
            className={cn(
              "flex items-center rounded-xl transition-all text-muted-foreground hover:bg-destructive/10 hover:text-destructive active:scale-95 h-12 cursor-pointer",
              collapsed ? "justify-center px-0 w-12 mx-auto" : "gap-3 px-4 w-full",
            )}
          >
            <LogOut size={20} className="shrink-0" />
            {!collapsed && (
              <span className="font-bold text-sm tracking-tight whitespace-nowrap">
                Oturumu Kapat
              </span>
            )}
          </button>
        </div>

        {/* Daraltma Butonu (Desktop Only — Logo alt çizgisiyle tam hizalı) */}
        <button
          type="button"
          onClick={() => onCollapse(!collapsed)}
          className="absolute -right-3 top-20 -translate-y-1/2 w-6 h-6 rounded-full bg-background border border-border hidden lg:flex items-center justify-center hover:bg-primary hover:text-primary-foreground transition-colors shadow-sm z-50 cursor-pointer"
        >
          <ChevronLeft
            size={14}
            className={cn(
              "transition-transform",
              collapsed ? "rotate-180" : "rotate-0",
            )}
          />
        </button>
      </aside>
    </>
  );
}
