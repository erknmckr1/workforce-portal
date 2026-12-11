import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Shield,
  ShieldCheck,
  Plus,
  Save,
  RotateCcw,
  Trash2,
  Edit3,
  Users,
  Search,
  CheckCheck,
  Lock,
  Loader2,
  Sparkles,
} from "lucide-react";
import apiClient from "@/lib/api";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useConfirm } from "@/providers/ConfirmProvider";

interface PermissionItem {
  code: string;
  module: string;
  moduleLabel: string;
  label: string;
  description: string;
}

interface PermissionModuleGroup {
  module: string;
  moduleLabel: string;
  permissions: PermissionItem[];
}

interface RoleItem {
  id: number;
  name: string;
  description: string;
  isAdmin: boolean;
  isSystemRole: boolean;
  userCount: number;
  permissions: string[];
}

interface RoleMatrixResponse {
  roles: RoleItem[];
  catalog: PermissionItem[];
  modules: PermissionModuleGroup[];
}

export default function RolesMatrix() {
  const queryClient = useQueryClient();
  const { confirm } = useConfirm();

  const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null);
  const [draftByRole, setDraftByRole] = useState<Record<number, string[]>>({});
  const [permSearch, setPermSearch] = useState("");

  // Yeni / Düzenle Rol Modalı
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleItem | null>(null);
  const [roleNameInput, setRoleNameInput] = useState("");
  const [roleDescInput, setRoleDescInput] = useState("");

  const { data, isLoading, isError } = useQuery<RoleMatrixResponse>({
    queryKey: ["roles-matrix"],
    queryFn: async () => {
      const res = await apiClient.get<RoleMatrixResponse>("/roles/matrix");
      return res.data;
    },
  });

  const roles = useMemo(() => data?.roles || [], [data?.roles]);
  const modules = useMemo(() => data?.modules || [], [data?.modules]);
  const totalCatalogCount = data?.catalog?.length || 0;

  // İlk yüklemede Kalite Mühendisi veya ilk Admin-olmayan rolü seç
  const activeRole = useMemo(() => {
    if (roles.length === 0) return null;
    if (selectedRoleId !== null) {
      const found = roles.find((r) => r.id === selectedRoleId);
      if (found) return found;
    }
    return roles.find((r) => !r.isAdmin) || roles[0];
  }, [roles, selectedRoleId]);

  const draftPermissions = useMemo(() => {
    if (!activeRole) return [];
    return draftByRole[activeRole.id] ?? activeRole.permissions;
  }, [activeRole, draftByRole]);

  const setActiveDraft = (updater: (prev: string[]) => string[]) => {
    if (!activeRole || activeRole.isAdmin) return;
    setDraftByRole((prev) => {
      const current = prev[activeRole.id] ?? activeRole.permissions;
      return { ...prev, [activeRole.id]: updater(current) };
    });
  };

  const clearActiveDraft = (roleId: number) => {
    setDraftByRole((prev) => {
      const next = { ...prev };
      delete next[roleId];
      return next;
    });
  };

  const hasUnsavedChanges = useMemo(() => {
    if (!activeRole || activeRole.isAdmin) return false;
    const orig = [...activeRole.permissions].sort();
    const draft = [...draftPermissions].sort();
    if (orig.length !== draft.length) return true;
    return orig.some((code, i) => code !== draft[i]);
  }, [activeRole, draftPermissions]);

  const savePermissionsMutation = useMutation({
    mutationFn: async ({ roleId, permissions }: { roleId: number; permissions: string[] }) => {
      const res = await apiClient.put(`/roles/${roleId}/permissions`, { permissions });
      return res.data;
    },
    onSuccess: (res, variables) => {
      toast.success(res?.message || "Yetkiler başarıyla kaydedildi.");
      clearActiveDraft(variables.roleId);
      queryClient.invalidateQueries({ queryKey: ["roles-matrix"] });
    },
    onError: (err: unknown) => {
      const errObj = err as { response?: { data?: { message?: string } } };
      toast.error(errObj?.response?.data?.message || "Yetkiler kaydedilemedi.");
    },
  });

  const createRoleMutation = useMutation({
    mutationFn: async (payload: { name: string; description: string }) => {
      const res = await apiClient.post<RoleItem>("/roles", payload);
      return res.data;
    },
    onSuccess: (created) => {
      toast.success(`"${created.name}" rolü oluşturuldu.`);
      setIsRoleModalOpen(false);
      setSelectedRoleId(created.id);
      queryClient.invalidateQueries({ queryKey: ["roles-matrix"] });
    },
    onError: (err: unknown) => {
      const errObj = err as { response?: { data?: { message?: string } } };
      toast.error(errObj?.response?.data?.message || "Rol oluşturulamadı.");
    },
  });

  const updateRoleMutation = useMutation({
    mutationFn: async ({ id, name, description }: { id: number; name: string; description: string }) => {
      const res = await apiClient.put(`/roles/${id}`, { name, description });
      return res.data;
    },
    onSuccess: () => {
      toast.success("Rol bilgileri güncellendi.");
      setIsRoleModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ["roles-matrix"] });
    },
    onError: (err: unknown) => {
      const errObj = err as { response?: { data?: { message?: string } } };
      toast.error(errObj?.response?.data?.message || "Rol güncellenemedi.");
    },
  });

  const deleteRoleMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await apiClient.delete(`/roles/${id}`);
      return res.data;
    },
    onSuccess: (res) => {
      toast.success(res?.message || "Rol silindi.");
      setSelectedRoleId(null);
      queryClient.invalidateQueries({ queryKey: ["roles-matrix"] });
    },
    onError: (err: unknown) => {
      const errObj = err as { response?: { data?: { message?: string } } };
      toast.error(errObj?.response?.data?.message || "Rol silinemedi.");
    },
  });

  const handleTogglePermission = (code: string) => {
    setActiveDraft((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  };

  const handleToggleModuleAll = (group: PermissionModuleGroup) => {
    const codes = group.permissions.map((p) => p.code);
    const allEnabled = codes.every((c) => draftPermissions.includes(c));
    if (allEnabled) {
      setActiveDraft((prev) => prev.filter((c) => !codes.includes(c)));
    } else {
      setActiveDraft((prev) => Array.from(new Set([...prev, ...codes])));
    }
  };

  const openCreateModal = () => {
    setEditingRole(null);
    setRoleNameInput("");
    setRoleDescInput("");
    setIsRoleModalOpen(true);
  };

  const openEditModal = (role: RoleItem) => {
    setEditingRole(role);
    setRoleNameInput(role.name);
    setRoleDescInput(role.description || "");
    setIsRoleModalOpen(true);
  };

  const handleRoleModalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleNameInput.trim()) {
      toast.error("Lütfen bir rol adı giriniz.");
      return;
    }
    if (editingRole) {
      updateRoleMutation.mutate({
        id: editingRole.id,
        name: roleNameInput.trim(),
        description: roleDescInput.trim(),
      });
    } else {
      createRoleMutation.mutate({
        name: roleNameInput.trim(),
        description: roleDescInput.trim(),
      });
    }
  };

  const handleDeleteRole = async (role: RoleItem) => {
    const confirmed = await confirm({
      title: "Rolü Sil",
      description: `"${role.name}" rolünü kalıcı olarak silmek istediğinize emin misiniz?`,
      confirmText: "Evet, Sil",
      cancelText: "Vazgeç",
      variant: "destructive",
    });
    if (confirmed) {
      deleteRoleMutation.mutate(role.id);
    }
  };

  const filteredModules = useMemo(() => {
    const q = permSearch.trim().toLowerCase();
    if (!q) return modules;
    return modules
      .map((group) => ({
        ...group,
        permissions: group.permissions.filter(
          (p) =>
            p.label.toLowerCase().includes(q) ||
            p.description.toLowerCase().includes(q) ||
            p.code.toLowerCase().includes(q) ||
            group.moduleLabel.toLowerCase().includes(q),
        ),
      }))
      .filter((group) => group.permissions.length > 0);
  }, [modules, permSearch]);

  if (isLoading) {
    return (
      <div className="h-[60vh] flex flex-col items-center justify-center gap-3 text-muted-foreground">
        <Loader2 className="animate-spin text-primary" size={32} />
        <span className="text-xs font-bold uppercase tracking-widest">
          Rol & Yetki Matrisi Yükleniyor...
        </span>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-8 text-center text-destructive font-bold">
        Rol ve yetki matrisi yüklenirken bir hata oluştu.
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col gap-5 animate-in fade-in duration-300">
      {/* ÜST BAŞLIK */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
            <ShieldCheck size={24} />
          </div>
          <div>
            <h1 className="text-xl font-black tracking-tight text-foreground uppercase">
              Rol & Yetki Matrisi
            </h1>
            <p className="text-xs text-muted-foreground font-medium">
              Her rolün görebileceği ekranları, raporları ve API yetkilerini tek merkezden yönetin.
            </p>
          </div>
        </div>

        <Button
          type="button"
          onClick={openCreateModal}
          className="gap-2 rounded-xl font-bold text-xs uppercase tracking-wider h-10 px-4 cursor-pointer"
        >
          <Plus size={16} />
          <span>Yeni Rol Ekle</span>
        </Button>
      </div>

      {/* ANA İKİ SÜTUNLU YAPILANDIRMA */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* SOL PANEL: ROLLER LİSTESİ */}
        <div className="lg:col-span-4 bg-card border border-border rounded-2xl p-4 space-y-2.5 shadow-xs">
          <div className="flex items-center justify-between px-1 pb-1">
            <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              Tanımlı Roller ({roles.length})
            </span>
          </div>

          <div className="space-y-1.5 max-h-[68vh] overflow-y-auto pr-1">
            {roles.map((role) => {
              const isSelected = activeRole?.id === role.id;
              return (
                <div
                  key={role.id}
                  onClick={() => setSelectedRoleId(role.id)}
                  className={cn(
                    "p-3 rounded-xl border transition-all cursor-pointer group",
                    isSelected
                      ? "bg-primary/10 border-primary shadow-xs"
                      : "bg-background/60 border-border/70 hover:border-primary/40 hover:bg-muted/40",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {role.isAdmin ? (
                          <Lock size={13} className="text-amber-500 shrink-0" />
                        ) : (
                          <Shield size={13} className="text-primary shrink-0" />
                        )}
                        <span className="font-bold text-sm text-foreground truncate">
                          {role.name}
                        </span>
                      </div>
                      {role.description && (
                        <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1">
                          {role.description}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditModal(role);
                        }}
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                        title="Rol bilgilerini düzenle"
                      >
                        <Edit3 size={13} />
                      </button>
                      {!role.isSystemRole && role.userCount === 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteRole(role);
                          }}
                          className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                          title="Rolü sil"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-border/40 text-[10px] font-bold">
                    <span className="flex items-center gap-1 text-muted-foreground">
                      <Users size={11} />
                      {role.userCount} personel
                    </span>
                    <Badge
                      variant={role.isAdmin ? "default" : "secondary"}
                      className="text-[10px] font-black px-2 py-0"
                    >
                      {role.isAdmin
                        ? "Tam Yetki"
                        : `${role.permissions.length} / ${totalCatalogCount} Yetki`}
                    </Badge>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* SAĞ PANEL: SEÇİLİ ROLÜN YETKİ MATRİSİ */}
        <div className="lg:col-span-8 bg-card border border-border rounded-2xl overflow-hidden shadow-xs flex flex-col">
          {activeRole && (
            <>
              {/* Sağ Üst Aksiyon Çubuğu */}
              <div className="p-4 sm:p-5 border-b border-border bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-black text-foreground">
                      {activeRole.name}
                    </h2>
                    {hasUnsavedChanges && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                        Kaydedilmemiş Değişiklik
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {activeRole.description || "Bu rol için izinli ekran ve raporları aşağıdan seçin."}
                  </p>
                </div>

                {!activeRole.isAdmin && (
                  <div className="flex items-center gap-2 shrink-0">
                    {hasUnsavedChanges && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => clearActiveDraft(activeRole.id)}
                        className="gap-1.5 text-xs rounded-xl cursor-pointer"
                      >
                        <RotateCcw size={13} />
                        <span>Geri Al</span>
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      disabled={!hasUnsavedChanges || savePermissionsMutation.isPending}
                      onClick={() =>
                        savePermissionsMutation.mutate({
                          roleId: activeRole.id,
                          permissions: draftPermissions,
                        })
                      }
                      className="gap-1.5 text-xs font-bold rounded-xl px-4 cursor-pointer"
                    >
                      {savePermissionsMutation.isPending ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <Save size={14} />
                      )}
                      <span>Yetkileri Kaydet</span>
                    </Button>
                  </div>
                )}
              </div>

              {/* Admin Bilgilendirme veya Arama Barı */}
              <div className="px-4 sm:px-5 pt-4 space-y-3">
                {activeRole.isAdmin && (
                  <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center gap-3 text-xs text-amber-700 dark:text-amber-300 font-semibold">
                    <Sparkles size={18} className="shrink-0" />
                    <span>
                      Admin rolü sistem güvenliği gereği tüm ekran, rapor ve API uçlarında her zaman tam yetkilidir ve kısıtlanamaz.
                    </span>
                  </div>
                )}

                <div className="relative">
                  <Search
                    size={15}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                  />
                  <Input
                    value={permSearch}
                    onChange={(e) => setPermSearch(e.target.value)}
                    placeholder="Yetki, rapor veya ekran ara... (örn: milyem, kalite, ziyaretçi)"
                    className="pl-9 h-9 text-xs rounded-xl bg-background"
                  />
                </div>
              </div>

              {/* Modül Kartları */}
              <div className="p-4 sm:p-5 space-y-4 max-h-[60vh] overflow-y-auto">
                {filteredModules.map((group) => {
                  const groupCodes = group.permissions.map((p) => p.code);
                  const enabledCount = activeRole.isAdmin
                    ? groupCodes.length
                    : groupCodes.filter((c) => draftPermissions.includes(c)).length;
                  const allEnabled = enabledCount === groupCodes.length;

                  return (
                    <div
                      key={group.module}
                      className="rounded-2xl border border-border/80 bg-background/50 overflow-hidden"
                    >
                      <div className="px-4 py-2.5 bg-muted/40 border-b border-border/60 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black uppercase tracking-wider text-foreground">
                            {group.moduleLabel}
                          </span>
                          <Badge variant="outline" className="text-[10px] font-bold">
                            {enabledCount} / {groupCodes.length}
                          </Badge>
                        </div>

                        {!activeRole.isAdmin && (
                          <button
                            type="button"
                            onClick={() => handleToggleModuleAll(group)}
                            className="text-[11px] font-bold text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCheck size={13} />
                            <span>{allEnabled ? "Grubu Kapat" : "Tümünü Aç"}</span>
                          </button>
                        )}
                      </div>

                      <div className="divide-y divide-border/40">
                        {group.permissions.map((perm) => {
                          const checked = activeRole.isAdmin
                            ? true
                            : draftPermissions.includes(perm.code);

                          return (
                            <label
                              key={perm.code}
                              className={cn(
                                "px-4 py-3 flex items-center justify-between gap-4 transition-colors",
                                activeRole.isAdmin
                                  ? "cursor-default"
                                  : "cursor-pointer hover:bg-muted/30",
                              )}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs font-bold text-foreground">
                                    {perm.label}
                                  </span>
                                  <code className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                                    {perm.code}
                                  </code>
                                </div>
                                <p className="text-[11px] text-muted-foreground mt-0.5">
                                  {perm.description}
                                </p>
                              </div>

                              <Switch
                                checked={checked}
                                disabled={activeRole.isAdmin}
                                onCheckedChange={() => handleTogglePermission(perm.code)}
                              />
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* YENİ ROL / ROL DÜZENLE MODALI */}
      <Dialog open={isRoleModalOpen} onOpenChange={setIsRoleModalOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-black uppercase tracking-tight">
              {editingRole ? "Rol Bilgilerini Düzenle" : "Yeni Rol Oluştur"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {editingRole
                ? "Rol adını veya açıklamasını güncelleyebilirsiniz."
                : "Yeni rol oluşturduktan sonra sağdaki matristen ekran ve rapor yetkilerini seçebilirsiniz."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleRoleModalSubmit} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-foreground">Rol Adı *</label>
              <Input
                value={roleNameInput}
                onChange={(e) => setRoleNameInput(e.target.value)}
                disabled={editingRole?.isAdmin}
                placeholder="Örn: Kalite Uzmanı, Planlama Sorumlusu..."
                maxLength={50}
                className="rounded-xl"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-foreground">Açıklama</label>
              <Input
                value={roleDescInput}
                onChange={(e) => setRoleDescInput(e.target.value)}
                placeholder="Rolün sorumluluk alanı hakkında kısa not"
                maxLength={200}
                className="rounded-xl"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsRoleModalOpen(false)}
                className="rounded-xl text-xs cursor-pointer"
              >
                Vazgeç
              </Button>
              <Button
                type="submit"
                disabled={createRoleMutation.isPending || updateRoleMutation.isPending}
                className="rounded-xl text-xs font-bold cursor-pointer"
              >
                {editingRole ? "Güncelle" : "Oluştur"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
