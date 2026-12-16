import { Request, Response } from "express";
import {
    Operator,
    Role,
    Permission,
    Section,
    Department,
    JobTitle,
    SystemAuditLog,
    LeaveRecord,
    LeaveActivityLog,
    Notification
} from "../models";
import { clearRbacCache, isAdminRole } from "../services/rbacService";
import {
    logApprovalHierarchyChange,
    fetchApproverName,
    logPersonnelCreate,
    logPersonnelUpdate,
    logPersonnelDelete
} from "../services/auditService";
import bcrypt from "bcryptjs";
import { Op } from "sequelize";
import fs from "fs";
import path from "path";
import * as XLSX from "xlsx";
import { syncLeaveBalancesFromBuffer, syncLeaveBalancesFromLocalFile } from "../services/leaveBalanceSyncService";

const ROLE_PERSONEL = 1;
const ROLE_YONETICI = 2;
const ROLE_MUDUR = 3;
const ROLE_USTABASI = 9;

// Aday onaycılardan boşları, kişinin kendisini ve tekrarları eleyerek boşluksuz [auth1, auth2] üretir
const compactApprovers = (
    candidates: Array<string | null | undefined>,
    selfId: string
): { auth1: string | null; auth2: string | null } => {
    const unique: string[] = [];
    for (const raw of candidates) {
        const id = raw ? String(raw).trim() : "";
        if (!id || id === "0" || id === selfId) continue;
        if (!unique.includes(id)) unique.push(id);
        if (unique.length === 2) break;
    }
    return {
        auth1: unique[0] || null,
        auth2: unique[1] || null
    };
};

const resolveApprovalChain = (operator: Pick<Operator, "id_dec" | "role_id" | "auth1" | "auth2">, dept?: Department | null, section?: Section | null) => {
    const roleId = Number(operator.role_id);
    const operatorId = String(operator.id_dec);
    const departmentUstabasi = dept?.ustabasi_id ? String(dept.ustabasi_id) : null;
    const departmentSupervisor = dept?.supervisor_id ? String(dept.supervisor_id) : null;
    const sectionManager = section?.manager_id ? String(section.manager_id) : null;
    const isSectionManager = sectionManager === operatorId; // İlgili bölümün müdürü mü izin alıyor?
    const isDepartmentSupervisor = departmentSupervisor === operatorId; // Birim yöneticisi mi izin alıyor?
    const isDepartmentUstabasi = departmentUstabasi === operatorId; // Birim ustabaşısı mı izin alıyor?

    // Bölüm müdürü / Müdür rolü: mevcut kural gereği onaysız (otomatik onay)
    if (isSectionManager || roleId === ROLE_MUDUR) {
        return {
            auth1: null,
            auth2: null
        };
    }

    // Birim yöneticisi / Yönetici rolü: doğrudan Bölüm Müdürüne (1. onaycı)
    if (isDepartmentSupervisor || roleId === ROLE_YONETICI) {
        return compactApprovers([sectionManager], operatorId);
    }

    // Ustabaşı: Yönetici -> Bölüm Müdürü (Yönetici yoksa Bölüm Müdürü 1. onaycıya yükselir)
    if (isDepartmentUstabasi || roleId === ROLE_USTABASI) {
        return compactApprovers([departmentSupervisor, sectionManager], operatorId);
    }

    // Normal personel ve diğer roller:
    // - Hem Ustabaşı hem Yönetici tanımlıysa: Ustabaşı (1) -> Yönetici (2) (Müdüre çıkmaz)
    // - En az biri boşsa: mevcut olanlar + Bölüm Müdürü boşluksuz sıkıştırılır (auth1 asla boş kalmaz)
    if (roleId === ROLE_PERSONEL || roleId > 0) {
        if (departmentUstabasi && departmentSupervisor) {
            return compactApprovers([departmentUstabasi, departmentSupervisor], operatorId);
        }
        return compactApprovers([departmentUstabasi, departmentSupervisor, sectionManager], operatorId);
    }

    return compactApprovers([operator.auth1, operator.auth2], operatorId);
};

// Personelin onay bekleyen izinlerindeki (status 1 veya 2) onaycıları güncel hiyerarşiye göre aktarır
const syncPendingLeavesForOperator = async (
    operator: Pick<Operator, "id_dec" | "name" | "surname">,
    nextAuth1: string | null,
    nextAuth2: string | null,
    performedBy?: string | null
): Promise<number> => {
    const pendingLeaves = await LeaveRecord.findAll({
        where: {
            user_id: String(operator.id_dec),
            leave_status_id: { [Op.in]: [1, 2] }
        }
    });

    if (!pendingLeaves.length) return 0;

    const actorId = performedBy || String(operator.id_dec);
    const fullName = `${operator.name || ""} ${operator.surname || ""}`.trim() || String(operator.id_dec);
    let reassignedCount = 0;

    for (const leave of pendingLeaves) {
        const leaveId = Number(leave.getDataValue("id"));
        const statusId = Number(leave.getDataValue("leave_status_id"));
        const prevAuth1 = leave.getDataValue("auth1_user_id") ? String(leave.getDataValue("auth1_user_id")) : null;
        const prevAuth2 = leave.getDataValue("auth2_user_id") ? String(leave.getDataValue("auth2_user_id")) : null;

        if (statusId === 1) {
            // 1. onay beklenirken yeni 1. onaycı tanımlıysa hem 1. hem 2. onaycıyı güncelle
            if (!nextAuth1) continue;
            const targetAuth2 = nextAuth2 && nextAuth2 !== nextAuth1 ? nextAuth2 : null;
            if (prevAuth1 === nextAuth1 && prevAuth2 === targetAuth2) continue;

            await leave.update({
                auth1_user_id: nextAuth1,
                auth2_user_id: targetAuth2
            });
            reassignedCount++;

            if (prevAuth1 !== nextAuth1) {
                const [oldName, newName] = await Promise.all([
                    fetchApproverName(prevAuth1),
                    fetchApproverName(nextAuth1)
                ]);
                await LeaveActivityLog.create({
                    leave_record_id: leaveId,
                    performed_by: actorId,
                    action: "APPROVER_REASSIGNED",
                    old_status_id: 1,
                    new_status_id: 1,
                    target_user_id: nextAuth1,
                    details: `Onay hiyerarşisi güncellemesiyle 1. onaycı değiştirildi: ${oldName || prevAuth1 || "Yok"} -> ${newName || nextAuth1}`
                });
                await Notification.create({
                    user_id: nextAuth1,
                    title: "İzin Onayı Size Aktarıldı",
                    message: `${fullName} personelin bekleyen izin talebi onay hiyerarşisi güncellemesiyle sizin onayınıza aktarıldı.`,
                    type: "LEAVE_REQUEST",
                    related_id: leaveId
                });
            }
        } else if (statusId === 2) {
            // 2. onay beklenirken yeni 2. onaycıyı belirle (1. onayı veren kişiyle aynı olmamalı)
            const candidateAuth2 =
                nextAuth2 && nextAuth2 !== prevAuth1
                    ? nextAuth2
                    : nextAuth1 && nextAuth1 !== prevAuth1
                        ? nextAuth1
                        : null;

            if (!candidateAuth2 || candidateAuth2 === prevAuth2) continue;

            await leave.update({ auth2_user_id: candidateAuth2 });
            reassignedCount++;

            const [oldName, newName] = await Promise.all([
                fetchApproverName(prevAuth2),
                fetchApproverName(candidateAuth2)
            ]);
            await LeaveActivityLog.create({
                leave_record_id: leaveId,
                performed_by: actorId,
                action: "APPROVER_REASSIGNED",
                old_status_id: 2,
                new_status_id: 2,
                target_user_id: candidateAuth2,
                details: `Onay hiyerarşisi güncellemesiyle 2. onaycı değiştirildi: ${oldName || prevAuth2 || "Yok"} -> ${newName || candidateAuth2}`
            });
            await Notification.create({
                user_id: candidateAuth2,
                title: "İzin Onayı Size Aktarıldı",
                message: `${fullName} personelin 2. aşama bekleyen izin talebi onay hiyerarşisi güncellemesiyle sizin onayınıza aktarıldı.`,
                type: "APPROVAL_STEP1",
                related_id: leaveId
            });
        }
    }

    return reassignedCount;
};

interface SyncApprovalResult {
    updatedOperators: number;
    updatedPendingLeaves: number;
}

const syncOperatorApprovalChains = async (where: any = {}, performedBy?: string | null): Promise<SyncApprovalResult> => {
    const operators = await Operator.findAll({
        where: { is_active: 1, ...where }
    });

    if (!operators.length) return { updatedOperators: 0, updatedPendingLeaves: 0 };

    const departments = await Department.findAll();
    const sections = await Section.findAll();
    const departmentMap = new Map(departments.map(dept => [Number(dept.id), dept]));
    const sectionMap = new Map(sections.map(section => [Number(section.id), section]));

    let updatedOperators = 0;
    let updatedPendingLeaves = 0;

    for (const operator of operators) {
        const dept = operator.department ? departmentMap.get(Number(operator.department)) : null;
        const sectionId = dept?.section_id || operator.section;
        const section = sectionId ? sectionMap.get(Number(sectionId)) : null;
        const nextApproval = resolveApprovalChain(operator, dept, section);

        const authChanged =
            (operator.auth1 || null) !== nextApproval.auth1 ||
            (operator.auth2 || null) !== nextApproval.auth2;

        if (authChanged) {
            await operator.update(nextApproval);
            updatedOperators++;
        }

        // Bekleyen izinlerin de güncel onay zinciriyle tutarlı kalmasını sağla
        const reassigned = await syncPendingLeavesForOperator(
            operator,
            nextApproval.auth1,
            nextApproval.auth2,
            performedBy
        );
        updatedPendingLeaves += reassigned;
    }

    return { updatedOperators, updatedPendingLeaves };
};

const syncDepartmentApprovalChains = async (departmentId: string | number, performedBy?: string | null): Promise<SyncApprovalResult> => {
    return syncOperatorApprovalChains({ department: departmentId }, performedBy);
};

const syncSectionApprovalChains = async (sectionId: string | number, performedBy?: string | null): Promise<SyncApprovalResult> => {
    const departments = await Department.findAll({ where: { section_id: sectionId } });
    const departmentIds = departments.map(dept => dept.id);

    return syncOperatorApprovalChains({
        [Op.or]: [
            { section: sectionId },
            ...(departmentIds.length ? [{ department: { [Op.in]: departmentIds } }] : [])
        ]
    }, performedBy);
};

// Gelen base64 resmi masaüstü klasörüne kaydeder ve dosya adını döner
const savePhotoToDisk = (photoData: string, personnelId: string): string | null => {
    try {
        if (!photoData || !photoData.startsWith("data:image")) return null;
        
        const matches = photoData.match(/^data:image\/([A-Za-z-+\/]+);base64,(.+)$/);
        if (!matches || matches.length !== 3) return null;
        
        let ext = matches[1];
        if (ext === 'jpeg') ext = 'jpg';
        
        const photoBuffer = Buffer.from(matches[2], 'base64');
        const fileName = `${personnelId}_${Date.now()}.${ext}`;
        
        const saveDir = process.env.PHOTO_STORAGE_PATH || 'C:\\Users\\ecakir\\Desktop\\PersonelFotograflari';
        
        if (!fs.existsSync(saveDir)) {
            fs.mkdirSync(saveDir, { recursive: true });
        }
        
        const filePath = path.join(saveDir, fileName);
        fs.writeFileSync(filePath, photoBuffer);
        
        return fileName;
    } catch (err) {
        console.error("Fotoğraf kaydedilemedi:", err);
        return null;
    }
};

// Tüm aktif personeli getir (is_active = 1) - Sayfalama ve Arama Desteği ile
export const getAllPersonnel = async (req: Request, res: Response): Promise<Response> => {
    try {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 50;
        const isApprover = req.query.isApprover === "true";
        const search = (req.query.search as string) || "";
        const offset = (page - 1) * limit;

        const whereCondition: any = { is_active: 1 };

        if (isApprover) {
            // RBAC yetki matrisi: Admin veya 'leave.approve' yetkisine sahip tüm roller onaycı olarak listelenir
            const rolesWithPerms: any[] = await Role.findAll({
                include: [{ model: Permission, attributes: ["code"], required: false }]
            });
            const approverRoleIds = rolesWithPerms
                .filter((r) =>
                    isAdminRole(Number(r.id), r.name) ||
                    (r.Permissions || []).some((p: any) => p.code === "leave.approve")
                )
                .map((r) => Number(r.id));

            whereCondition.role_id = { [Op.in]: approverRoleIds.length > 0 ? approverRoleIds : [-1] };
        }

        // Birebir id_dec filtresi (Kiosk hızlı arama) veya genel Arama filtresi
        if (req.query.id_dec) {
            whereCondition.id_dec = String(req.query.id_dec).trim();
        } else if (search) {
            whereCondition[Op.or] = [
                { name: { [Op.like]: `%${search}%` } },
                { surname: { [Op.like]: `%${search}%` } },
                { id_dec: { [Op.like]: `%${search}%` } }
            ];
        }

        const { count, rows: personnel } = await Operator.findAndCountAll({
            where: whereCondition,
            include: [
                { 
                    model: Role, 
                    attributes: ["id", "name"]
                },
                { model: Section, attributes: ["id", "name"] },
                { model: Department, attributes: ["id", "name"] },
                { model: JobTitle, attributes: ["id", "name"] },
                { model: Operator, as: "Auth1", attributes: ["name", "surname"] },
                { model: Operator, as: "Auth2", attributes: ["name", "surname"] }
            ],
            attributes: { exclude: ["op_password"] },
            order: [["name", "ASC"]],
            limit: limit,
            offset: offset
        });

        return res.status(200).json({
            data: personnel,
            total: count,
            page: page,
            totalPages: Math.ceil(count / limit)
        });
    } catch (error) {
        console.error("GetAllPersonnel Hatası:", error);
        return res.status(500).json({ message: "Personel listesi çekilirken hata oluştu." });
    }
};

// Yeni personel oluştur
export const createPersonnel = async (req: Request, res: Response): Promise<Response> => {
    try {
        const { 
            id_dec, id_hex, name, surname, nick_name, short_name, 
            password, email, gender, address, role_id, 
            section, department, title, leave_balance, route, stop_name,
            auth1, auth2, photo_data, tc_no, external_id
        } = req.body;

        // Gerekli alan kontrolü
        if (!id_dec || !id_hex || !name || !surname || !role_id) {
            return res.status(400).json({ message: "Zorunlu alanlar eksik (ID, İsim, Soyisim, Rol)." });
        }

        // Mevcut kullanıcı kontrolü
        const existing = await Operator.findOne({ where: { [Op.or]: [{ id_dec }, { id_hex }] } });
        if (existing) {
            return res.status(400).json({ message: "Bu ID (Dec veya Hex) zaten kullanımda." });
        }

        // Şifre hash'leme
        const hashedPassword = password ? await bcrypt.hash(password, 10) : await bcrypt.hash("123456", 10);

        // Fotoğraf Kaydetme
        let finalPhotoName = null;
        if (photo_data) {
            finalPhotoName = savePhotoToDisk(photo_data, id_dec);
        }

        // Manuel onaycı verilmediyse bölüm/birim/role göre onay zincirini otomatik hesapla
        let resolvedAuth1 = auth1 || null;
        let resolvedAuth2 = auth2 || null;
        let resolvedSection = section || null;

        if (department) {
            const deptRecord = await Department.findByPk(Number(department));
            if (deptRecord && !resolvedSection && deptRecord.section_id) {
                resolvedSection = deptRecord.section_id;
            }
            if (!resolvedAuth1 && !resolvedAuth2) {
                const effectiveSectionId = deptRecord?.section_id || resolvedSection;
                const sectionRecord = effectiveSectionId ? await Section.findByPk(Number(effectiveSectionId)) : null;
                const autoChain = resolveApprovalChain(
                    { id_dec: String(id_dec), role_id: Number(role_id), auth1: undefined, auth2: undefined },
                    deptRecord,
                    sectionRecord
                );
                resolvedAuth1 = autoChain.auth1;
                resolvedAuth2 = autoChain.auth2;
            }
        } else if (resolvedSection && !resolvedAuth1 && !resolvedAuth2) {
            const sectionRecord = await Section.findByPk(Number(resolvedSection));
            const autoChain = resolveApprovalChain(
                { id_dec: String(id_dec), role_id: Number(role_id), auth1: undefined, auth2: undefined },
                null,
                sectionRecord
            );
            resolvedAuth1 = autoChain.auth1;
            resolvedAuth2 = autoChain.auth2;
        }

        const newOperator = await Operator.create({
            id_dec,
            id_hex,
            name,
            surname,
            nick_name: nick_name || null,
            short_name: short_name || null,
            op_password: hashedPassword,
            email: email || null,
            gender: gender || null,
            address: address || null,
            role_id,
            section: resolvedSection,
            department: department || null,
            title: title || null,
            auth1: resolvedAuth1,
            auth2: resolvedAuth2,
            leave_balance: leave_balance || 0,
            route: route || null,
            stop_name: stop_name || null,
            photo_url: finalPhotoName,
            is_active: 1,
            tc_no: tc_no || null,
            external_id: external_id || null
        });

        // Denetim loguna kaydet
        await logPersonnelCreate(req, newOperator);

        return res.status(201).json({ message: "Personel başarıyla oluşturuldu.", id: newOperator.id_dec });
    } catch (error) {
        console.error("CreatePersonnel Hatası:", error);
        return res.status(500).json({ message: "Personel oluşturulurken hata oluştu." });
    }
};

// Personel güncelle
export const updatePersonnel = async (req: Request, res: Response): Promise<Response> => {
    try {
        const { id_dec } = req.params;
        const updateData = { ...req.body };

        const operator = await Operator.findByPk(id_dec as string);
        if (!operator) {
            return res.status(404).json({ message: "Personel bulunamadı." });
        }

        // Şifre güncellemesi kontrolü ve sanal (virtual) alanları temizleme
        if (updateData.password) {
            updateData.op_password = await bcrypt.hash(updateData.password, 10);
        }
        // password kolonu DB'de yok, op_password var. Error vermemesi için uçur:
        delete updateData.password;
        
        // Güvenlik ve çakışma riski için kritik verilerin (Birincil Anahtar) güncellenmesini engelle
        delete updateData.id_dec;
        delete updateData.id_hex;

        // Fotoğraf Güncelleme
        if (updateData.photo_data) {
            const savedName = savePhotoToDisk(updateData.photo_data, id_dec as string);
            if (savedName) updateData.photo_url = savedName;
            delete updateData.photo_data;
        } else if (updateData.photo_data === null) {
            updateData.photo_url = null; // Fotoğrafı silmişse
            delete updateData.photo_data;
        }

        // SQL Server (Tedious) hatalarını (özellikle Foreign Key) engellemek için boş stringleri null'a çeviriyoruz
        for (const key in updateData) {
            if (updateData[key] === "") {
                updateData[key] = null;
            }
        }

        const oldAuth1 = operator.auth1;
        const oldAuth2 = operator.auth2;
        const oldDepartment = operator.department;
        const oldSection = operator.section;
        const oldRoleId = operator.role_id;
        const isAuth1Changed = updateData.auth1 !== undefined && (updateData.auth1 || null) !== (oldAuth1 || null);
        const isAuth2Changed = updateData.auth2 !== undefined && (updateData.auth2 || null) !== (oldAuth2 || null);
        const isDepartmentChanged = updateData.department !== undefined && Number(updateData.department || 0) !== Number(oldDepartment || 0);
        const isSectionChanged = updateData.section !== undefined && Number(updateData.section || 0) !== Number(oldSection || 0);
        const isRoleChanged = updateData.role_id !== undefined && Number(updateData.role_id || 0) !== Number(oldRoleId || 0);

        // Değişiklikleri karşılaştırmak için mevcut durumun anlık görüntüsü
        const oldSnapshot = { ...operator.get() };

        await operator.update(updateData);
        clearRbacCache(String(id_dec));

        const actorId = req.user?.id_dec ? String(req.user.id_dec) : null;

        // Eğer onaycılar doğrudan değiştirildiyse onay hiyerarşisi loguna kaydet ve bekleyen izinleri aktar
        if (isAuth1Changed || isAuth2Changed) {
            await syncPendingLeavesForOperator(
                operator,
                operator.auth1 || null,
                operator.auth2 || null,
                actorId
            );

            const [oldAuth1Name, newAuth1Name, oldAuth2Name, newAuth2Name] = await Promise.all([
                fetchApproverName(oldAuth1),
                fetchApproverName(updateData.auth1),
                fetchApproverName(oldAuth2),
                fetchApproverName(updateData.auth2),
            ]);

            const notesArr: string[] = [];
            if (isAuth1Changed) {
                notesArr.push(`1. Onaycı: ${oldAuth1Name || oldAuth1 || "Yok"} ➔ ${newAuth1Name || updateData.auth1 || "Yok"}`);
            }
            if (isAuth2Changed) {
                notesArr.push(`2. Onaycı: ${oldAuth2Name || oldAuth2 || "Yok"} ➔ ${newAuth2Name || updateData.auth2 || "Yok"}`);
            }

            await logApprovalHierarchyChange({
                req,
                actionType: "UPDATE_OPERATOR_AUTH",
                targetType: "OPERATOR",
                targetId: operator.id_dec,
                targetName: `${operator.name} ${operator.surname}`,
                notes: notesArr.join(", "),
                affectedCount: 1,
            });
        } else if (isDepartmentChanged || isSectionChanged || isRoleChanged) {
            // Bölüm, birim veya rol değiştiyse (manuel onaycı verilmediği sürece) onay zincirini otomatik senkronize et
            await syncOperatorApprovalChains({ id_dec: operator.id_dec }, actorId);
        }

        // Personel profil alanı değişikliklerini denetim loguna kaydet
        await logPersonnelUpdate(
            req,
            operator.id_dec,
            oldSnapshot,
            updateData,
            `${operator.name} ${operator.surname}`
        );

        return res.status(200).json({ message: "Personel bilgileri güncellendi." });
    } catch (error) {
        console.error("UpdatePersonnel Hatası:", error);
        return res.status(500).json({ message: "Güncelleme sırasında hata oluştu." });
    }
};

// Soft delete (is_active = 0) — pasif yapılan kişi onaycıysa Bölüm/Birim atamalarından otomatik çıkar ve zinciri güncelle
export const deletePersonnel = async (req: Request, res: Response): Promise<Response> => {
    try {
        const { id_dec } = req.params;
        const targetId = String(id_dec);

        const operator = await Operator.findByPk(targetId);
        if (!operator) {
            return res.status(404).json({ message: "Personel bulunamadı." });
        }

        const actorId = req.user?.id_dec ? String(req.user.id_dec) : null;
        const operatorFullName = `${operator.name} ${operator.surname}`.trim();

        await operator.update({ is_active: 0 });
        clearRbacCache(targetId);

        // 1. Bu kişinin onaycı olarak atandığı Bölüm ve Birimleri temizle
        const [managedSections, supervisedDepts, ustabasiDepts] = await Promise.all([
            Section.findAll({ where: { manager_id: targetId } }),
            Department.findAll({ where: { supervisor_id: targetId } }),
            Department.findAll({ where: { ustabasi_id: targetId } }),
        ]);

        let clearedAssignments = 0;
        let updatedOperatorsTotal = 0;
        let updatedPendingLeavesTotal = 0;

        for (const sec of managedSections) {
            await sec.update({ manager_id: null });
            clearedAssignments++;
            const syncRes = await syncSectionApprovalChains(sec.id, actorId);
            updatedOperatorsTotal += syncRes.updatedOperators;
            updatedPendingLeavesTotal += syncRes.updatedPendingLeaves;
            await logApprovalHierarchyChange({
                req,
                actionType: "UPDATE_MANAGER",
                targetType: "SECTION",
                targetId: sec.id,
                targetName: sec.name,
                oldApproverId: targetId,
                oldApproverName: operatorFullName,
                newApproverId: null,
                newApproverName: null,
                notes: "Onaycı pasif duruma getirildiği için bölüm müdürlüğü otomatik kaldırıldı.",
                affectedCount: syncRes.updatedOperators,
            });
        }

        for (const dept of supervisedDepts) {
            await dept.update({ supervisor_id: null });
            clearedAssignments++;
            const syncRes = await syncDepartmentApprovalChains(dept.id, actorId);
            updatedOperatorsTotal += syncRes.updatedOperators;
            updatedPendingLeavesTotal += syncRes.updatedPendingLeaves;
            await logApprovalHierarchyChange({
                req,
                actionType: "UPDATE_SUPERVISOR",
                targetType: "DEPARTMENT",
                targetId: dept.id,
                targetName: dept.name,
                oldApproverId: targetId,
                oldApproverName: operatorFullName,
                newApproverId: null,
                newApproverName: null,
                notes: "Onaycı pasif duruma getirildiği için birim yöneticiliği otomatik kaldırıldı.",
                affectedCount: syncRes.updatedOperators,
            });
        }

        for (const dept of ustabasiDepts) {
            await dept.update({ ustabasi_id: null });
            clearedAssignments++;
            const syncRes = await syncDepartmentApprovalChains(dept.id, actorId);
            updatedOperatorsTotal += syncRes.updatedOperators;
            updatedPendingLeavesTotal += syncRes.updatedPendingLeaves;
            await logApprovalHierarchyChange({
                req,
                actionType: "UPDATE_USTABASI",
                targetType: "DEPARTMENT",
                targetId: dept.id,
                targetName: dept.name,
                oldApproverId: targetId,
                oldApproverName: operatorFullName,
                newApproverId: null,
                newApproverName: null,
                notes: "Onaycı pasif duruma getirildiği için birim ustabaşılığı otomatik kaldırıldı.",
                affectedCount: syncRes.updatedOperators,
            });
        }

        // 2. Özel/manuel olarak bu pasif kişiyi auth1/auth2 gösteren aktif personeller varsa onları da yeniden hesapla
        const residualSync = await syncOperatorApprovalChains(
            { [Op.or]: [{ auth1: targetId }, { auth2: targetId }] },
            actorId
        );
        updatedOperatorsTotal += residualSync.updatedOperators;
        updatedPendingLeavesTotal += residualSync.updatedPendingLeaves;

        // Denetim loguna kaydet
        await logPersonnelDelete(req, operator);

        const extraNotes: string[] = [];
        if (clearedAssignments > 0) extraNotes.push(`${clearedAssignments} onaycı ataması kaldırıldı`);
        if (updatedOperatorsTotal > 0) extraNotes.push(`${updatedOperatorsTotal} personelin onay zinciri güncellendi`);
        if (updatedPendingLeavesTotal > 0) extraNotes.push(`${updatedPendingLeavesTotal} bekleyen izin yeni onaycıya aktarıldı`);

        return res.status(200).json({
            message: extraNotes.length > 0
                ? `Personel pasif duruma getirildi (${extraNotes.join(", ")}).`
                : "Personel pasif duruma getirildi (Soft-Delete)."
        });
    } catch (error) {
        console.error("DeletePersonnel Hatası:", error);
        return res.status(500).json({ message: "Silme işlemi sırasında hata oluştu." });
    }
};

// Yardımcı lookupları getir (aktif personel sayıları dahil)
export const getPersonnelLookups = async (req: Request, res: Response): Promise<Response> => {
    try {
        const [roles, sections, departments, titles, activeOperators] = await Promise.all([
            Role.findAll(),
            Section.findAll(),
            Department.findAll(),
            JobTitle.findAll(),
            Operator.findAll({
                where: { is_active: 1 },
                attributes: ["id_dec", "section", "department"],
                raw: true
            })
        ]);

        const deptToSectionMap = new Map<number, number>();
        for (const dept of departments) {
            if (dept.section_id) {
                deptToSectionMap.set(Number(dept.id), Number(dept.section_id));
            }
        }

        const deptCounts = new Map<number, number>();
        const sectionCounts = new Map<number, number>();

        for (const op of activeOperators as any[]) {
            const dId = op.department ? Number(op.department) : null;
            if (dId) {
                deptCounts.set(dId, (deptCounts.get(dId) || 0) + 1);
            }
            const effectiveSecId = (dId ? deptToSectionMap.get(dId) : null) || (op.section ? Number(op.section) : null);
            if (effectiveSecId) {
                sectionCounts.set(effectiveSecId, (sectionCounts.get(effectiveSecId) || 0) + 1);
            }
        }

        const enrichedSections = sections.map((s) => ({
            ...s.toJSON(),
            personnel_count: sectionCounts.get(Number(s.id)) || 0
        }));

        const enrichedDepartments = departments.map((d) => ({
            ...d.toJSON(),
            personnel_count: deptCounts.get(Number(d.id)) || 0
        }));

        return res.status(200).json({
            roles,
            sections: enrichedSections,
            departments: enrichedDepartments,
            titles
        });
    } catch (error) {
        console.error("GetLookups Hatası:", error);
        return res.status(500).json({ message: "Lookup verileri çekilirken hata oluştu." });
    }
};

// Bölüm Yöneticisini (manager_id) Güncelle (2. Onaycı)
export const updateSectionManager = async (req: Request, res: Response): Promise<Response> => {
    try {
        const { id } = req.params;
        const { manager_id } = req.body;
        
        const section = await Section.findByPk(id as string);
        if (!section) return res.status(404).json({ message: "Bölüm (Section) bulunamadı." });

        const oldManagerId = section.manager_id;
        const [oldManagerName, newManagerName] = await Promise.all([
            fetchApproverName(oldManagerId),
            fetchApproverName(manager_id)
        ]);
        
        await section.update({ manager_id: manager_id || null });
        
        const actorId = req.user?.id_dec ? String(req.user.id_dec) : null;
        const { updatedOperators, updatedPendingLeaves } = await syncSectionApprovalChains(String(id), actorId);

        // Denetim loguna kaydet
        await logApprovalHierarchyChange({
            req,
            actionType: "UPDATE_MANAGER",
            targetType: "SECTION",
            targetId: section.id,
            targetName: section.name,
            oldApproverId: oldManagerId,
            oldApproverName: oldManagerName,
            newApproverId: manager_id || null,
            newApproverName: newManagerName,
            affectedCount: updatedOperators
        });
        
        const pendingSuffix = updatedPendingLeaves > 0 ? ` (${updatedPendingLeaves} bekleyen izin güncellendi)` : "";
        return res.status(200).json({ message: `Bölüm yöneticisi atandı ve ${updatedOperators} personelin onay zinciri güncellendi${pendingSuffix}.` });
    } catch(err) {
        console.error("UpdateSectionManager Hatası:", err);
        return res.status(500).json({ message: "Bölüm yöneticisi atanırken hata oluştu" });
    }
};

// Birim Sorumlusunu (supervisor_id) Güncelle (1. Onaycı)
export const updateDepartmentSupervisor = async (req: Request, res: Response): Promise<Response> => {
    try {
        const { id } = req.params;
        const { supervisor_id } = req.body;
        
        const dept = await Department.findByPk(id as string);
        if (!dept) return res.status(404).json({ message: "Birim (Department) bulunamadı." });

        const oldSupervisorId = dept.supervisor_id;
        const [oldSupervisorName, newSupervisorName] = await Promise.all([
            fetchApproverName(oldSupervisorId),
            fetchApproverName(supervisor_id)
        ]);
        
        await dept.update({ supervisor_id: supervisor_id || null });
        
        const actorId = req.user?.id_dec ? String(req.user.id_dec) : null;
        const { updatedOperators, updatedPendingLeaves } = await syncDepartmentApprovalChains(String(id), actorId);

        // Denetim loguna kaydet
        await logApprovalHierarchyChange({
            req,
            actionType: "UPDATE_SUPERVISOR",
            targetType: "DEPARTMENT",
            targetId: dept.id,
            targetName: dept.name,
            oldApproverId: oldSupervisorId,
            oldApproverName: oldSupervisorName,
            newApproverId: supervisor_id || null,
            newApproverName: newSupervisorName,
            affectedCount: updatedOperators
        });
        
        const pendingSuffix = updatedPendingLeaves > 0 ? ` (${updatedPendingLeaves} bekleyen izin güncellendi)` : "";
        return res.status(200).json({ message: `Birim sorumlusu atandı ve ${updatedOperators} personelin onay zinciri güncellendi${pendingSuffix}.` });
    } catch(err) {
        console.error("UpdateDepartmentSupervisor Hatası:", err);
        return res.status(500).json({ message: "Birim sorumlusu atanırken hata oluştu" });
    }
};

// Birim Ustabaşısını Güncelle
export const updateDepartmentUstabasi = async (req: Request, res: Response): Promise<Response> => {
    try {
        const { id } = req.params;
        const { ustabasi_id } = req.body;

        const dept = await Department.findByPk(id as string);
        if (!dept) return res.status(404).json({ message: "Birim (Department) bulunamadı." });

        const oldUstabasiId = dept.ustabasi_id;
        const [oldUstabasiName, newUstabasiName] = await Promise.all([
            fetchApproverName(oldUstabasiId),
            fetchApproverName(ustabasi_id)
        ]);

        await dept.update({ ustabasi_id: ustabasi_id || null });

        const actorId = req.user?.id_dec ? String(req.user.id_dec) : null;
        const { updatedOperators, updatedPendingLeaves } = await syncDepartmentApprovalChains(String(id), actorId);

        // Denetim loguna kaydet
        await logApprovalHierarchyChange({
            req,
            actionType: "UPDATE_USTABASI",
            targetType: "DEPARTMENT",
            targetId: dept.id,
            targetName: dept.name,
            oldApproverId: oldUstabasiId,
            oldApproverName: oldUstabasiName,
            newApproverId: ustabasi_id || null,
            newApproverName: newUstabasiName,
            affectedCount: updatedOperators
        });

        const pendingSuffix = updatedPendingLeaves > 0 ? ` (${updatedPendingLeaves} bekleyen izin güncellendi)` : "";
        return res.status(200).json({ message: `Birim ustabaşısı atandı ve ${updatedOperators} personelin onay zinciri güncellendi${pendingSuffix}.` });
    } catch(err) {
        console.error("UpdateDepartmentUstabasi Hatası:", err);
        return res.status(500).json({ message: "Birim ustabaşısı atanırken hata oluştu" });
    }
};

export const syncAllApprovals = async (req: Request, res: Response): Promise<Response> => {
    try {
        const actorId = req.user?.id_dec ? String(req.user.id_dec) : null;
        const { updatedOperators, updatedPendingLeaves } = await syncOperatorApprovalChains({}, actorId);

        // Denetim loguna kaydet
        await logApprovalHierarchyChange({
            req,
            actionType: "SYNC_APPROVALS",
            targetType: "GLOBAL",
            targetId: 0,
            targetName: "Tüm Organizasyon",
            affectedCount: updatedOperators
        });
        
        const pendingSuffix = updatedPendingLeaves > 0 ? `, güncellenen bekleyen izin: ${updatedPendingLeaves}` : "";
        return res.status(200).json({ message: `Tüm sistem yetki hiyerarşisi başarıyla senkronize edildi. Güncellenen personel: ${updatedOperators}${pendingSuffix}` });
    } catch(err) {
        console.error("SyncAllApprovals Hatası:", err);
        return res.status(500).json({ message: "Senkronizasyon işlemi sırasında hata oluştu" });
    }
};

// Excel'den toplu izin bakiyesi güncelle
export const syncLeaveBalances = async (req: Request, res: Response): Promise<Response> => {
    try {
        if (!req.file) {
            return res.status(400).json({ message: "Lütfen bir Excel dosyası yükleyin." });
        }

        const summary = await syncLeaveBalancesFromBuffer(req.file.buffer, req.file.originalname);

        return res.status(200).json({
            message: `İşlem tamamlandı. ${summary.updated} personelin izin bakiyesi güncellendi.`,
            summary
        });
    } catch (error) {
        console.error("SyncLeaveBalances Hatası:", error);
        const errorMessage = error instanceof Error ? error.message : "Excel işlenirken bir hata oluştu.";
        return res.status(500).json({ message: errorMessage });
    }
};

// Sunucu üzerindeki sabit dosyadan izin bakiyesi senkronize et
export const syncLeaveBalancesLocal = async (req: Request, res: Response): Promise<Response> => {
    try {
        const summary = await syncLeaveBalancesFromLocalFile();

        return res.status(200).json({
            message: `Sunucu dosyasından senkronizasyon tamamlandı. ${summary.updated} personel güncellendi.`,
            summary
        });
    } catch (error) {
        console.error("SyncLeaveBalancesLocal Hatası:", error);
        const errorMessage = error instanceof Error ? error.message : "Dosya okunurken bir hata oluştu.";
        return res.status(500).json({ message: errorMessage });
    }
};

// --- BÖLÜM (SECTION) YÖNETİMİ ---

// Yeni Bölüm Ekle
export const createSection = async (req: Request, res: Response): Promise<Response> => {
    try {
        const { name, manager_id } = req.body;
        if (!name) {
            return res.status(400).json({ message: "Bölüm adı zorunludur." });
        }

        const section = await Section.create({
            name,
            manager_id: manager_id || null,
            is_active: true
        });

        return res.status(201).json({ message: "Bölüm başarıyla oluşturuldu.", data: section });
    } catch (error) {
        console.error("CreateSection Hatası:", error);
        return res.status(500).json({ message: "Bölüm oluşturulurken hata oluştu." });
    }
};

// Bölüm Güncelle
export const updateSection = async (req: Request, res: Response): Promise<Response> => {
    try {
        const { id } = req.params;
        const { name, manager_id, is_active } = req.body;

        const sectionId = parseInt(id as string, 10);
        const section = await Section.findByPk(sectionId);
        if (!section) {
            return res.status(404).json({ message: "Bölüm bulunamadı." });
        }

        const oldManagerId = section.manager_id;
        const isManagerChanged = manager_id !== undefined && (manager_id || null) !== (oldManagerId || null);

        await section.update({
            name: name !== undefined ? name : section.name,
            manager_id: manager_id !== undefined ? (manager_id || null) : section.manager_id,
            is_active: is_active !== undefined ? is_active : section.is_active
        });

        // Eğer onaycı değiştiyse ilgili kişilerin onay zincirlerini tetikle ve logla
        if (isManagerChanged) {
            const actorId = req.user?.id_dec ? String(req.user.id_dec) : null;
            const { updatedOperators } = await syncSectionApprovalChains(sectionId, actorId);
            const [oldManagerName, newManagerName] = await Promise.all([
                fetchApproverName(oldManagerId),
                fetchApproverName(manager_id)
            ]);

            await logApprovalHierarchyChange({
                req,
                actionType: "UPDATE_MANAGER",
                targetType: "SECTION",
                targetId: section.id,
                targetName: section.name,
                oldApproverId: oldManagerId,
                oldApproverName: oldManagerName,
                newApproverId: manager_id || null,
                newApproverName: newManagerName,
                affectedCount: updatedOperators
            });
        }

        return res.status(200).json({ message: "Bölüm başarıyla güncellendi.", data: section });
    } catch (error) {
        console.error("UpdateSection Hatası:", error);
        return res.status(500).json({ message: "Bölüm güncellenirken hata oluştu." });
    }
};

// --- BİRİM (DEPARTMENT) YÖNETİMİ ---

// Yeni Birim Ekle
export const createDepartment = async (req: Request, res: Response): Promise<Response> => {
    try {
        const { name, section_id, supervisor_id, ustabasi_id } = req.body;
        if (!name || !section_id) {
            return res.status(400).json({ message: "Birim adı ve Bölüm seçimi zorunludur." });
        }

        const department = await Department.create({
            name,
            section_id: Number(section_id),
            supervisor_id: supervisor_id || null,
            ustabasi_id: ustabasi_id || null,
            is_active: true
        });

        return res.status(201).json({ message: "Birim başarıyla oluşturuldu.", data: department });
    } catch (error) {
        console.error("CreateDepartment Hatası:", error);
        return res.status(500).json({ message: "Birim oluşturulurken hata oluştu." });
    }
};

// Birim Güncelle
export const updateDepartment = async (req: Request, res: Response): Promise<Response> => {
    try {
        const { id } = req.params;
        const { name, section_id, supervisor_id, ustabasi_id, is_active } = req.body;

        const departmentId = parseInt(id as string, 10);
        const department = await Department.findByPk(departmentId);
        if (!department) {
            return res.status(404).json({ message: "Birim bulunamadı." });
        }

        const oldSectionId = department.section_id;
        const oldSupervisorId = department.supervisor_id;
        const oldUstabasiId = department.ustabasi_id;
        const isSectionChanged = section_id !== undefined && Number(section_id) !== Number(oldSectionId);
        const isSupervisorChanged = supervisor_id !== undefined && (supervisor_id || null) !== (oldSupervisorId || null);
        const isUstabasiChanged = ustabasi_id !== undefined && (ustabasi_id || null) !== (oldUstabasiId || null);

        await department.update({
            name: name !== undefined ? name : department.name,
            section_id: section_id !== undefined ? Number(section_id) : department.section_id,
            supervisor_id: supervisor_id !== undefined ? (supervisor_id || null) : department.supervisor_id,
            ustabasi_id: ustabasi_id !== undefined ? (ustabasi_id || null) : department.ustabasi_id,
            is_active: is_active !== undefined ? is_active : department.is_active
        });

        // Birimin bağlı olduğu bölüm değiştiyse birimdeki aktif personellerin bölüm bilgisini de hizala
        if (isSectionChanged && section_id !== undefined) {
            await Operator.update(
                { section: Number(section_id) },
                { where: { department: departmentId, is_active: 1 } }
            );
        }

        // Onay zincirini senkronize et ve logla (bölüm değişiminde de bölüm müdürü değişebileceği için dahil)
        if (isSupervisorChanged || isUstabasiChanged || isSectionChanged) {
            const actorId = req.user?.id_dec ? String(req.user.id_dec) : null;
            const { updatedOperators } = await syncDepartmentApprovalChains(departmentId, actorId);

            if (isSectionChanged) {
                await logApprovalHierarchyChange({
                    req,
                    actionType: "UPDATE_DEPARTMENT_SECTION",
                    targetType: "DEPARTMENT",
                    targetId: department.id,
                    targetName: department.name,
                    notes: `Bağlı bölüm değişti (Bölüm #${oldSectionId ?? "Yok"} ➔ #${section_id}). Birim personellerinin bölüm ve onay zincirleri senkronize edildi.`,
                    affectedCount: updatedOperators
                });
            }

            if (isSupervisorChanged) {
                const [oldSupervisorName, newSupervisorName] = await Promise.all([
                    fetchApproverName(oldSupervisorId),
                    fetchApproverName(supervisor_id)
                ]);
                await logApprovalHierarchyChange({
                    req,
                    actionType: "UPDATE_SUPERVISOR",
                    targetType: "DEPARTMENT",
                    targetId: department.id,
                    targetName: department.name,
                    oldApproverId: oldSupervisorId,
                    oldApproverName: oldSupervisorName,
                    newApproverId: supervisor_id || null,
                    newApproverName: newSupervisorName,
                    affectedCount: updatedOperators
                });
            }

            if (isUstabasiChanged) {
                const [oldUstabasiName, newUstabasiName] = await Promise.all([
                    fetchApproverName(oldUstabasiId),
                    fetchApproverName(ustabasi_id)
                ]);
                await logApprovalHierarchyChange({
                    req,
                    actionType: "UPDATE_USTABASI",
                    targetType: "DEPARTMENT",
                    targetId: department.id,
                    targetName: department.name,
                    oldApproverId: oldUstabasiId,
                    oldApproverName: oldUstabasiName,
                    newApproverId: ustabasi_id || null,
                    newApproverName: newUstabasiName,
                    affectedCount: updatedOperators
                });
            }
        }

        return res.status(200).json({ message: "Birim başarıyla güncellendi.", data: department });
    } catch (error) {
        console.error("UpdateDepartment Hatası:", error);
        return res.status(500).json({ message: "Birim güncellenirken hata oluştu." });
    }
};

// Onay Hiyerarşisi Denetim Loglarını Getir
export const getApprovalAuditLogs = async (req: Request, res: Response): Promise<Response> => {
    try {
        const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
        const logs = await SystemAuditLog.findAll({
            where: { module: "APPROVAL_HIERARCHY" },
            order: [["createdAt", "DESC"]],
            limit
        });
        return res.status(200).json({ success: true, count: logs.length, logs });
    } catch (error) {
        console.error("getApprovalAuditLogs Hatası:", error);
        return res.status(500).json({ success: false, message: "Onay hiyerarşisi logları alınamadı." });
    }
};

// Genel / Modüle Göre Denetim Loglarını Getir
export const getSystemAuditLogs = async (req: Request, res: Response): Promise<Response> => {
    try {
        const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
        const moduleName = req.query.module ? String(req.query.module) : undefined;
        const whereCondition: any = {};
        if (moduleName) {
            whereCondition.module = moduleName;
        }

        const logs = await SystemAuditLog.findAll({
            where: whereCondition,
            order: [["createdAt", "DESC"]],
            limit
        });
        return res.status(200).json({ success: true, count: logs.length, logs });
    } catch (error) {
        console.error("getSystemAuditLogs Hatası:", error);
        return res.status(500).json({ success: false, message: "Denetim logları alınamadı." });
    }
};


// Tekil Personel Getir (id_dec veya id_hex ile - Kiosk ve tekil sorgular için)
export const getPersonnelById = async (req: Request, res: Response): Promise<Response> => {
    try {
        const { id } = req.params;
        if (!id) {
            return res.status(400).json({ success: false, message: "ID parametresi gereklidir." });
        }

        const trimmedId = String(id).trim();
        const operator = await Operator.findOne({
            where: {
                is_active: 1,
                [Op.or]: [
                    { id_dec: trimmedId },
                    { id_hex: trimmedId }
                ]
            },
            include: [
                { model: Role, attributes: ["id", "name"] },
                { model: Section, attributes: ["id", "name"] },
                { model: Department, attributes: ["id", "name"] },
                { model: JobTitle, attributes: ["id", "name"] },
                { model: Operator, as: "Auth1", attributes: ["name", "surname"] },
                { model: Operator, as: "Auth2", attributes: ["name", "surname"] },
            ]
        });

        if (!operator) {
            return res.status(404).json({ success: false, message: "Bu ID'ye ait aktif personel bulunamadı." });
        }

        return res.status(200).json({ success: true, data: operator });
    } catch (error) {
        console.error("getPersonnelById Hatası:", error);
        return res.status(500).json({ success: false, message: "Personel bilgisi alınırken hata oluştu." });
    }
};
