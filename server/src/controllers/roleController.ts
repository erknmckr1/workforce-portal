import { Request, Response } from "express";
import { Op } from "sequelize";
import { Role, Permission, RolePermission, Operator } from "../models";
import {
  PERMISSION_CATALOG,
  ALL_CATALOG_PERMISSION_CODES,
} from "../config/permissionsCatalog";
import { clearRbacCache, isAdminRole } from "../services/rbacService";
import { writeAuditLog } from "../services/auditService";

const CATALOG_CODE_SET = new Set<string>(ALL_CATALOG_PERMISSION_CODES);

/**
 * GET /api/roles/matrix
 * Tüm rolleri, kullanıcı sayılarını, katalog yetkilerini ve rol-yetki eşleşmelerini döner.
 */
export const getRoleMatrix = async (_req: Request, res: Response): Promise<Response> => {
  try {
    const roles: any[] = await Role.findAll({
      include: [Permission],
      order: [["id", "ASC"]],
    });

    // Her rolün aktif kullanıcı sayısını hesapla
    const operators: any[] = await Operator.findAll({
      attributes: ["role_id"],
    });
    const countByRoleId = new Map<number, number>();
    for (const op of operators) {
      const rid = Number(op.role_id);
      countByRoleId.set(rid, (countByRoleId.get(rid) || 0) + 1);
    }

    const formattedRoles = roles.map((r) => {
      const rid = Number(r.id);
      const rname = String(r.name || "");
      const admin = isAdminRole(rid, rname);
      const dbCodes: string[] = (r.Permissions || [])
        .map((p: any) => String(p.code))
        .filter((code: string) => CATALOG_CODE_SET.has(code));

      return {
        id: rid,
        name: rname,
        description: r.description || "",
        isAdmin: admin,
        isSystemRole: rid <= 10 || admin,
        userCount: countByRoleId.get(rid) || 0,
        permissions: admin ? [...ALL_CATALOG_PERMISSION_CODES] : dbCodes,
      };
    });

    // Katalog yetkilerini modül bazında grupla
    const moduleMap = new Map<
      string,
      { module: string; moduleLabel: string; permissions: typeof PERMISSION_CATALOG }
    >();
    for (const perm of PERMISSION_CATALOG) {
      if (!moduleMap.has(perm.module)) {
        moduleMap.set(perm.module, {
          module: perm.module,
          moduleLabel: perm.moduleLabel,
          permissions: [],
        });
      }
      moduleMap.get(perm.module)!.permissions.push(perm);
    }

    return res.status(200).json({
      roles: formattedRoles,
      catalog: PERMISSION_CATALOG,
      modules: Array.from(moduleMap.values()),
    });
  } catch (error) {
    console.error("getRoleMatrix Hatası:", error);
    return res.status(500).json({ message: "Rol ve yetki matrisi alınırken hata oluştu." });
  }
};

/**
 * POST /api/roles
 * Yeni rol oluşturur ve opsiyonel başlangıç yetkilerini atar.
 */
export const createRole = async (req: Request, res: Response): Promise<Response> => {
  try {
    const rawName = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const rawDesc =
      typeof req.body?.description === "string" ? req.body.description.trim() : null;
    const initialPermissions: string[] = Array.isArray(req.body?.permissions)
      ? req.body.permissions.filter(
          (code: unknown): code is string =>
            typeof code === "string" && CATALOG_CODE_SET.has(code),
        )
      : [];

    if (!rawName || rawName.length < 2 || rawName.length > 50) {
      return res.status(400).json({
        message: "Rol adı 2 ile 50 karakter arasında olmalıdır.",
      });
    }

    const existing = await Role.findOne({ where: { name: rawName } });
    if (existing) {
      return res.status(409).json({ message: `"${rawName}" adında bir rol zaten mevcut.` });
    }

    const newRole: any = await Role.create({
      name: rawName,
      description: rawDesc || null,
    });

    if (initialPermissions.length > 0) {
      const perms: any[] = await Permission.findAll({
        where: { code: { [Op.in]: initialPermissions } },
      });
      for (const perm of perms) {
        await RolePermission.findOrCreate({
          where: { role_id: newRole.id, permission_id: perm.id },
          defaults: { role_id: newRole.id, permission_id: perm.id },
        });
      }
    }

    clearRbacCache();

    await writeAuditLog({
      req,
      module: "RBAC_MANAGEMENT",
      actionType: "CREATE_ROLE",
      description: `Yeni rol oluşturuldu: ${rawName} (${initialPermissions.length} yetki)`,
      details: {
        roleId: newRole.id,
        name: rawName,
        description: rawDesc,
        permissions: initialPermissions,
      },
    });

    return res.status(201).json({
      id: Number(newRole.id),
      name: newRole.name,
      description: newRole.description || "",
      isAdmin: false,
      isSystemRole: false,
      userCount: 0,
      permissions: initialPermissions,
    });
  } catch (error) {
    console.error("createRole Hatası:", error);
    return res.status(500).json({ message: "Rol oluşturulurken hata oluştu." });
  }
};

/**
 * PUT /api/roles/:id
 * Rol adı veya açıklamasını günceller (mevcut rol ID'si korunur).
 */
export const updateRole = async (req: Request, res: Response): Promise<Response> => {
  try {
    const roleId = Number(req.params.id);
    if (isNaN(roleId)) {
      return res.status(400).json({ message: "Geçersiz rol kimliği." });
    }

    const role: any = await Role.findByPk(roleId);
    if (!role) {
      return res.status(404).json({ message: "Rol bulunamadı." });
    }

    const rawName = typeof req.body?.name === "string" ? req.body.name.trim() : role.name;
    const rawDesc =
      typeof req.body?.description === "string" ? req.body.description.trim() : role.description;

    if (!rawName || rawName.length < 2 || rawName.length > 50) {
      return res.status(400).json({ message: "Rol adı 2 ile 50 karakter arasında olmalıdır." });
    }

    if (isAdminRole(roleId, role.name) && rawName.toLowerCase() !== "admin") {
      return res.status(400).json({ message: "Admin rolünün adı değiştirilemez." });
    }

    if (rawName !== role.name) {
      const duplicate = await Role.findOne({
        where: { name: rawName, id: { [Op.ne]: roleId } },
      });
      if (duplicate) {
        return res.status(409).json({ message: `"${rawName}" adında başka bir rol zaten mevcut.` });
      }
    }

    const oldName = role.name;
    const oldDesc = role.description;
    await role.update({ name: rawName, description: rawDesc || null });
    clearRbacCache();

    await writeAuditLog({
      req,
      module: "RBAC_MANAGEMENT",
      actionType: "UPDATE_ROLE",
      description: `Rol güncellendi: ${oldName} -> ${rawName}`,
      details: { roleId, oldName, newName: rawName, oldDesc, newDesc: rawDesc },
    });

    return res.status(200).json({
      id: roleId,
      name: role.name,
      description: role.description || "",
    });
  } catch (error) {
    console.error("updateRole Hatası:", error);
    return res.status(500).json({ message: "Rol güncellenirken hata oluştu." });
  }
};

/**
 * PUT /api/roles/:id/permissions
 * Seçili rolün katalog yetkilerini günceller.
 * Legacy (katalog dışı) özel izinler (örn. leave.view_doctor_reasons) korunur!
 */
export const updateRolePermissions = async (req: Request, res: Response): Promise<Response> => {
  try {
    const roleId = Number(req.params.id);
    if (isNaN(roleId)) {
      return res.status(400).json({ message: "Geçersiz rol kimliği." });
    }

    const role: any = await Role.findByPk(roleId, { include: [Permission] });
    if (!role) {
      return res.status(404).json({ message: "Rol bulunamadı." });
    }

    if (isAdminRole(roleId, role.name)) {
      return res.status(400).json({
        message: "Admin rolü her zaman tam yetkilidir ve kısıtlanamaz.",
      });
    }

    if (!Array.isArray(req.body?.permissions)) {
      return res.status(400).json({ message: "Yetki listesi geçerli bir dizi olmalıdır." });
    }

    const requestedCodes = Array.from(
      new Set<string>(
        req.body.permissions.filter(
          (code: unknown): code is string =>
            typeof code === "string" && CATALOG_CODE_SET.has(code),
        ),
      ),
    );

    // Katalog izinlerinin DB ID'lerini çek
    const catalogPermissions: any[] = await Permission.findAll({
      where: { code: { [Op.in]: ALL_CATALOG_PERMISSION_CODES } },
    });
    const catalogPermIds = catalogPermissions.map((p) => Number(p.id));
    const codeToId = new Map<string, number>();
    for (const p of catalogPermissions) {
      codeToId.set(String(p.code), Number(p.id));
    }

    const previousCodes: string[] = (role.Permissions || [])
      .map((p: any) => String(p.code))
      .filter((code: string) => CATALOG_CODE_SET.has(code));

    // Sadece katalog kapsamındaki role_permissions kayıtlarını yenile (legacy izinlere dokunma!)
    if (catalogPermIds.length > 0) {
      await RolePermission.destroy({
        where: {
          role_id: roleId,
          permission_id: { [Op.in]: catalogPermIds },
        },
      });
    }

    for (const code of requestedCodes) {
      const permId = codeToId.get(code);
      if (permId) {
        await RolePermission.create({
          role_id: roleId,
          permission_id: permId,
        });
      }
    }

    clearRbacCache();

    const added = requestedCodes.filter((c) => !previousCodes.includes(c));
    const removed = previousCodes.filter((c) => !requestedCodes.includes(c));

    await writeAuditLog({
      req,
      module: "RBAC_MANAGEMENT",
      actionType: "UPDATE_ROLE_PERMISSIONS",
      description: `"${role.name}" rolünün yetkileri güncellendi (+${added.length} / -${removed.length})`,
      details: {
        roleId,
        roleName: role.name,
        added,
        removed,
        totalPermissions: requestedCodes.length,
      },
    });

    return res.status(200).json({
      message: `"${role.name}" rolünün yetkileri başarıyla kaydedildi.`,
      roleId,
      permissions: requestedCodes,
    });
  } catch (error) {
    console.error("updateRolePermissions Hatası:", error);
    return res.status(500).json({ message: "Rol yetkileri güncellenirken hata oluştu." });
  }
};

/**
 * DELETE /api/roles/:id
 * Yalnızca özel (sistem dışı) ve hiçbir personele atanmamış rolleri siler.
 */
export const deleteRole = async (req: Request, res: Response): Promise<Response> => {
  try {
    const roleId = Number(req.params.id);
    if (isNaN(roleId)) {
      return res.status(400).json({ message: "Geçersiz rol kimliği." });
    }

    const role: any = await Role.findByPk(roleId);
    if (!role) {
      return res.status(404).json({ message: "Rol bulunamadı." });
    }

    if (roleId <= 10 || isAdminRole(roleId, role.name)) {
      return res.status(400).json({
        message: "Sistemin çekirdek rolleri (izin/onay hiyerarşisini korumak için) silinemez.",
      });
    }

    const assignedCount = await Operator.count({ where: { role_id: roleId } });
    if (assignedCount > 0) {
      return res.status(409).json({
        message: `Bu role atanmış ${assignedCount} personel bulunuyor. Silmeden önce personellerin rolünü değiştirin.`,
      });
    }

    const roleName = role.name;
    await RolePermission.destroy({ where: { role_id: roleId } });
    await role.destroy();
    clearRbacCache();

    await writeAuditLog({
      req,
      module: "RBAC_MANAGEMENT",
      actionType: "DELETE_ROLE",
      description: `Özel rol silindi: ${roleName}`,
      details: { roleId, roleName },
    });

    return res.status(200).json({ message: `"${roleName}" rolü başarıyla silindi.` });
  } catch (error) {
    console.error("deleteRole Hatası:", error);
    return res.status(500).json({ message: "Rol silinirken hata oluştu." });
  }
};
