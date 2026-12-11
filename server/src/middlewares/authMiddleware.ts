import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { getEffectiveUserAccess } from "../services/rbacService";

const JWT_SECRET = process.env.SECRET_KEY || "super_secret_jwt_key_degistir";

// Express Request nesnesine "user" objesini tanımlıyoruz
declare global {
  namespace Express {
    interface Request {
      user?: any;
    }
  }
}

export const requireAuth = (req: Request, res: Response, next: NextFunction): any => {
    const token = req.cookies.auth_token;
    
    if (!token) {
        return res.status(401).json({ message: "Erişim reddedildi. Geçerli bir oturumunuz yok." });
    }

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        req.user = decoded; // { id_dec, name, surname, role_id } bilgileri burada var
        next();
    } catch {
        return res.status(401).json({ message: "Oturum süresi dolmuş veya geçersiz bir yetki." });
    }
};


export const requireRoles = (allowedRoles: number[]) => {
    return async (req: Request, res: Response, next: NextFunction): Promise<any> => {
        if (!req.user?.id_dec) {
            return res.status(401).json({ message: "Erişim reddedildi. Geçerli bir oturumunuz yok." });
        }
        try {
            const access = await getEffectiveUserAccess(String(req.user.id_dec));
            if (!access) {
                return res.status(401).json({ message: "Kullanıcı bulunamadı veya oturum geçersiz." });
            }
            req.user.role_id = access.roleId;
            if (access.isAdmin || allowedRoles.includes(access.roleId)) {
                return next();
            }
            return res.status(403).json({ message: "Backend Reddi: Bu API işlemine erişmek için yetki seviyeniz yetersiz." });
        } catch (err) {
            console.error("requireRoles Hatası:", err);
            return res.status(500).json({ message: "Yetki doğrulaması sırasında hata oluştu." });
        }
    };
};

/**
 * Dinamik yetki kodu (permission code) kontrolü.
 * Kullanıcının güncel rol ve yetkilerini DB'den (kısa önbellekli) doğrular.
 * Birden fazla kod verilirse herhangi birine sahip olması yeterlidir (OR mantığı).
 */
export const requirePermission = (required: string | string[]) => {
    const requiredList = Array.isArray(required) ? required : [required];

    return async (req: Request, res: Response, next: NextFunction): Promise<any> => {
        if (!req.user?.id_dec) {
            return res.status(401).json({ message: "Erişim reddedildi. Geçerli bir oturumunuz yok." });
        }

        try {
            const access = await getEffectiveUserAccess(String(req.user.id_dec));
            if (!access) {
                return res.status(401).json({ message: "Kullanıcı bulunamadı veya oturum geçersiz." });
            }

            // Token içindeki eski role_id yerine güncel DB rolünü yansıt
            req.user.role_id = access.roleId;
            req.user.permissions = access.permissions;

            if (access.isAdmin) {
                return next();
            }

            const hasAny = requiredList.some((code) => access.permissions.includes(code));
            if (!hasAny) {
                return res.status(403).json({
                    message: "Bu işlem için gerekli yetkiye (Yetki Matrisi) sahip değilsiniz.",
                });
            }

            return next();
        } catch (err) {
            console.error("requirePermission Hatası:", err);
            return res.status(500).json({ message: "Yetki doğrulaması sırasında hata oluştu." });
        }
    };
};
