import { Operator, Role, Permission, RolePermission, Department } from "../models";
import {
  PERMISSION_CATALOG,
  ALL_CATALOG_PERMISSION_CODES,
  DEFAULT_ROLE_PERMISSIONS_BY_NAME,
} from "../config/permissionsCatalog";

export interface EffectiveUserAccess {
  operatorId: string;
  roleId: number;
  roleName: string;
  isAdmin: boolean;
  isITDept: boolean;
  permissions: string[];
}

interface CacheEntry {
  data: EffectiveUserAccess;
  expiresAt: number;
}

const CACHE_TTL_MS = 30 * 1000; // 30 saniye (rol/yetki değişince anında temizlenir)
const userAccessCache = new Map<string, CacheEntry>();

export const clearRbacCache = (operatorId?: string): void => {
  if (operatorId) {
    userAccessCache.delete(String(operatorId));
  } else {
    userAccessCache.clear();
  }
};

const isITDepartmentName = (deptName?: string | null): boolean => {
  if (!deptName) return false;
  const normalized = deptName
    .toLowerCase()
    .replace(/ı/g, "i")
    .replace(/ş/g, "s")
    .replace(/\s+/g, "");
  return normalized.includes("bilgiislem") || normalized.includes("bilgislem");
};

export const isAdminRole = (roleId?: number | null, roleName?: string | null): boolean => {
  return Number(roleId) === 7 || String(roleName || "").trim().toLowerCase() === "admin";
};

/**
 * Kullanıcının güncel rol ve yetki listesini DB'den (30sn önbellekli) getirir.
 * Admin her zaman tüm katalog yetkilerine sahiptir.
 */
export const getEffectiveUserAccess = async (
  operatorId: string,
): Promise<EffectiveUserAccess | null> => {
  const key = String(operatorId);
  const now = Date.now();
  const cached = userAccessCache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  const user: any = await Operator.findOne({
    where: { id_dec: key },
    include: [
      {
        model: Role,
        include: [Permission],
      },
      {
        model: Department,
      },
    ],
  });

  if (!user) return null;

  const roleId = Number(user.role_id);
  const roleName = String(user.Role?.name || "");
  const isAdmin = isAdminRole(roleId, roleName);
  const isITDept = isITDepartmentName(user.Department?.name);

  const permSet = new Set<string>();

  if (isAdmin) {
    for (const code of ALL_CATALOG_PERMISSION_CODES) {
      permSet.add(code);
    }
  }

  // DB'deki role_permissions kayıtları (eski legacy izinler dahil, örn: leave.view_doctor_reasons)
  const dbPerms: any[] = user.Role?.Permissions || [];
  for (const p of dbPerms) {
    if (p?.code) permSet.add(String(p.code));
  }

  // Geriye dönük uyum: Departmanı Bilgi İşlem olan personel (role_id=10 atanmamış olsa bile) IT erişimini korur
  if (isITDept) {
    permSet.add("it.manage");
    permSet.add("reports.milyem");
  }

  const result: EffectiveUserAccess = {
    operatorId: key,
    roleId,
    roleName,
    isAdmin,
    isITDept,
    permissions: Array.from(permSet),
  };

  userAccessCache.set(key, {
    data: result,
    expiresAt: now + CACHE_TTL_MS,
  });

  return result;
};

/**
 * Sunucu başlangıcında katalog yetkilerini permissions tablosuna güvenli şekilde ekler
 * ve henüz katalog yetkisi atanmamış mevcut rolleri varsayılan haklarıyla doldurur.
 * Mevcut izinleri ve rol ID'lerini asla silmez/değiştirmez.
 */
export const ensureRbacSeeded = async (): Promise<void> => {
  // 1. Katalogdaki tüm yetkileri upsert et (code bazlı, mevcut ID'lere dokunmadan)
  const codeToPermissionId = new Map<string, number>();
  const newlyCreatedCodes = new Set<string>();

  for (const item of PERMISSION_CATALOG) {
    const [perm, created] = await Permission.findOrCreate({
      where: { code: item.code },
      defaults: {
        module: item.module,
        code: item.code,
        label: item.label,
      },
    });
    if (created) {
      newlyCreatedCodes.add(item.code);
    }
    const permAny = perm as any;
    if (permAny.module !== item.module || permAny.label !== item.label) {
      await permAny.update({ module: item.module, label: item.label });
    }
    codeToPermissionId.set(item.code, Number(permAny.id));
  }

  const catalogPermIds = new Set<number>(codeToPermissionId.values());

  // 2. Mevcut tüm rolleri kontrol et; henüz katalog yetkisi atanmamış olanlara varsayılanlarını yaz
  const roles: any[] = await Role.findAll({
    include: [Permission],
  });

  for (const role of roles) {
    const roleId = Number(role.id);
    const roleName = String(role.name || "").trim();
    const existingPermIds = new Set<number>(
      (role.Permissions || []).map((p: any) => Number(p.id)),
    );

    const hasAnyCatalogPerm = Array.from(existingPermIds).some((pid) =>
      catalogPermIds.has(pid),
    );

    const defaultCodes = isAdminRole(roleId, roleName)
      ? ALL_CATALOG_PERMISSION_CODES
      : DEFAULT_ROLE_PERMISSIONS_BY_NAME[roleName];

    if (!defaultCodes || defaultCodes.length === 0) {
      continue;
    }

    // Eğer bu rol daha önce katalog yetkileriyle kurulduysa (panelden düzenlenmiş olabilir),
    // mevcut tercihlerine dokunma; yalnızca kataloğa YENİ eklenen yetkileri ilk kez varsayılan olarak tanımla.
    const codesToGrant =
      hasAnyCatalogPerm && !isAdminRole(roleId, roleName)
        ? defaultCodes.filter((code) => newlyCreatedCodes.has(code))
        : defaultCodes;

    for (const code of codesToGrant) {
      const permId = codeToPermissionId.get(code);
      if (permId && !existingPermIds.has(permId)) {
        await RolePermission.findOrCreate({
          where: { role_id: roleId, permission_id: permId },
          defaults: { role_id: roleId, permission_id: permId },
        });
      }
    }
  }

  clearRbacCache();
};
