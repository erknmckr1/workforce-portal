export interface PermissionUserLike {
  role_id?: number;
  role?: string;
  permissions?: string[];
  department?: string;
}

export const REPORT_PERMISSIONS: string[] = [
  "reports.quality_control",
  "reports.milyem",
  "reports.parti_takibi",
  "reports.orme_isyuku",
  "reports.scrap",
  "reports.leave_kpis",
  "reports.personnel_movement",
];

export const isAdminUser = (user?: PermissionUserLike | null): boolean => {
  if (!user) return false;
  return Number(user.role_id) === 7 || String(user.role || "").trim().toLowerCase() === "admin";
};

/**
 * Kullanıcının verilen yetki kodlarından (veya tek koddan) herhangi birine sahip olup olmadığını döner.
 * Admin her zaman tam yetkilidir.
 */
export const hasPermission = (
  user: PermissionUserLike | null | undefined,
  required?: string | string[],
): boolean => {
  if (!user) return false;
  if (isAdminUser(user)) return true;
  if (!required) return true;

  const list = Array.isArray(required) ? required : [required];
  if (list.length === 0) return true;

  const userPerms = user.permissions || [];
  return list.some((code) => userPerms.includes(code));
};
