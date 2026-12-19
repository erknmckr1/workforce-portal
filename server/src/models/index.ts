import sequelize from "../config/database";
import { Section, Department, JobTitle, Role, Permission, RolePermission } from "./lookups";
import { LeaveStatus, LeaveReason, LeaveDurationType } from "./leaveLookups";
import { Operator } from "./Operator";
import { LeaveRecord } from "./LeaveRecord";
import { LeaveBalanceLog } from "./LeaveBalanceLog";
import { LeaveActivityLog } from "./LeaveActivityLog";
import Notification from "./Notification";
import { CompanyCalendar } from "./CompanyCalendar";
import { PasswordResetRequest } from "./PasswordResetRequest";
import { FoodMenu } from "./FoodMenu";
import { SapOrder } from "./SapOrder";
import { MesRepairReason } from "./MesRepairReason";
import { MesStopReason } from "./MesStopReason";
import { MesProcess } from "./MesProcess";
import { WorkLog } from "./WorkLog";
import { WorkLogPause } from "./WorkLogPause";
import { WorkLogRepair } from "./WorkLogRepair";
import { OperatorBreak } from "./OperatorBreak";
import ScrapMeasurement from "./ScrapMeasurement";
import ScrapTracking from "./ScrapTracking";
import { Status } from "./Status";
import { MesMachine } from "./MesMachine";
import { Measurement } from "./Measurement";
import { PhoneDirectory } from "./PhoneDirectory";
import { GameScore } from "./GameScore";
import { GameProfile } from "./GameProfile";
import { GameSession } from "./GameSession";
import { SectionParticipationLog } from "./SectionParticipationLog";
import { IntranetDocument } from "./IntranetDocument";
import { ITRequest } from "./ITRequest";
import { ITRequestMessage } from "./ITRequestMessage";
import { MesPartiLog, PartiActionType, PARTI_ACTION_LABELS } from "./MesPartiLog";
import SystemAuditLog from "./SystemAuditLog";
import MesLabelPrintLog from "./MesLabelPrintLog";
import Visitor from "./Visitor";
import VisitorContact from "./VisitorContact";
import CompanySurvey from "./CompanySurvey";
import MilyemMaterialRule from "./MilyemMaterialRule";
import MilyemDeviationCase from "./MilyemDeviationCase";
import MilyemMailLog from "./MilyemMailLog";
import OrmeTablo from "./OrmeTablo";

// --- Lookups & Operator Associations ---
Section.hasMany(Department, { foreignKey: "section_id" });
Department.belongsTo(Section, { foreignKey: "section_id" });

Role.belongsToMany(Permission, { through: RolePermission, foreignKey: "role_id" });
Permission.belongsToMany(Role, { through: RolePermission, foreignKey: "permission_id" });

Operator.belongsTo(Role, { foreignKey: "role_id" });
Role.hasMany(Operator, { foreignKey: "role_id" });

Operator.belongsTo(Section, { foreignKey: "section" });
Section.hasMany(Operator, { foreignKey: "section" });

Operator.belongsTo(Department, { foreignKey: "department" });
Department.hasMany(Operator, { foreignKey: "department" });

Operator.belongsTo(JobTitle, { foreignKey: "title" });
JobTitle.hasMany(Operator, { foreignKey: "title" });

Operator.belongsTo(Operator, { as: "Auth1", foreignKey: "auth1" });
Operator.belongsTo(Operator, { as: "Auth2", foreignKey: "auth2" });

// --- WorkLog Associations ---
WorkLog.belongsTo(Operator, { as: "Operator", foreignKey: "operator_id", targetKey: "id_dec" });
Operator.hasMany(WorkLog, { foreignKey: "operator_id", sourceKey: "id_dec" });

WorkLog.belongsTo(Status, { as: "StatusDetail", foreignKey: "status", targetKey: "id" });
Status.hasMany(WorkLog, { foreignKey: "status", sourceKey: "id" });

WorkLog.hasMany(WorkLogPause, { as: "Pauses", foreignKey: "work_log_id" });
WorkLogPause.belongsTo(WorkLog, { foreignKey: "work_log_id" });

// --- LeaveRecord Associations ---
LeaveRecord.belongsTo(Operator, { as: "User", foreignKey: "user_id" });
Operator.hasMany(LeaveRecord, { as: "Leaves", foreignKey: "user_id" });

LeaveRecord.belongsTo(Operator, { as: "Approver1", foreignKey: "auth1_user_id" });
LeaveRecord.belongsTo(Operator, { as: "Approver2", foreignKey: "auth2_user_id" });
LeaveRecord.belongsTo(Operator, { as: "Creator", foreignKey: "created_by" });
LeaveRecord.belongsTo(Operator, { as: "Canceller", foreignKey: "cancelled_by" });

LeaveRecord.belongsTo(LeaveReason, { foreignKey: "leave_reason_id" });
LeaveReason.hasMany(LeaveRecord, { foreignKey: "leave_reason_id" });

LeaveRecord.belongsTo(LeaveStatus, { foreignKey: "leave_status_id" });
LeaveStatus.hasMany(LeaveRecord, { foreignKey: "leave_status_id" });

LeaveRecord.belongsTo(LeaveDurationType, { foreignKey: "leave_duration_type_id" });
LeaveDurationType.hasMany(LeaveRecord, { foreignKey: "leave_duration_type_id" });

// --- LeaveBalanceLog Associations ---
LeaveBalanceLog.belongsTo(Operator, { foreignKey: "user_id" });
Operator.hasMany(LeaveBalanceLog, { foreignKey: "user_id" });

LeaveBalanceLog.belongsTo(LeaveRecord, { foreignKey: "leave_record_id" });
LeaveRecord.hasMany(LeaveBalanceLog, { foreignKey: "leave_record_id" });

// --- LeaveActivityLog Associations ---
LeaveActivityLog.belongsTo(LeaveRecord, { foreignKey: "leave_record_id" });
LeaveRecord.hasMany(LeaveActivityLog, { foreignKey: "leave_record_id" });

LeaveActivityLog.belongsTo(Operator, { foreignKey: "performed_by" });
LeaveActivityLog.belongsTo(Operator, { as: "Performer", foreignKey: "performed_by" });
LeaveActivityLog.belongsTo(Operator, { as: "Recipient", foreignKey: "target_user_id" });
LeaveActivityLog.belongsTo(LeaveStatus, { as: "OldStatus", foreignKey: "old_status_id" });
LeaveActivityLog.belongsTo(LeaveStatus, { as: "NewStatus", foreignKey: "new_status_id" });

// --- Notification Associations ---
Notification.belongsTo(Operator, { as: "User", foreignKey: "user_id" });
Operator.hasMany(Notification, { as: "Notifications", foreignKey: "user_id" });

Notification.belongsTo(LeaveRecord, { as: "Leave", foreignKey: "related_id" });

// --- PasswordResetRequest Associations ---
PasswordResetRequest.belongsTo(Operator, { as: "User", foreignKey: "user_id" });
Operator.hasMany(PasswordResetRequest, { foreignKey: "user_id" });
PasswordResetRequest.belongsTo(Operator, { as: "Handler", foreignKey: "handled_by" });

// --- Break Associations ---
OperatorBreak.belongsTo(Operator, { as: "Operator", foreignKey: "operator_id", targetKey: "id_dec" });
Operator.hasMany(OperatorBreak, { foreignKey: "operator_id", sourceKey: "id_dec" });

// --- Measurement Associations ---
Measurement.belongsTo(Operator, { as: "OperatorDetail", foreignKey: "operator", targetKey: "id_dec" });
Operator.hasMany(Measurement, { foreignKey: "operator", sourceKey: "id_dec" });

// --- SectionParticipationLog Associations ---
SectionParticipationLog.belongsTo(Operator, { as: "Operator", foreignKey: "operator_id", targetKey: "id_dec" });
Operator.hasMany(SectionParticipationLog, { foreignKey: "operator_id", sourceKey: "id_dec" });

// --- IntranetDocument Associations ---
IntranetDocument.belongsTo(Operator, { as: "Creator", foreignKey: "created_by" });
Operator.hasMany(IntranetDocument, { foreignKey: "created_by" });

// --- ITRequest & ITRequestMessage Associations ---
ITRequest.hasMany(ITRequestMessage, { as: "Messages", foreignKey: "request_id" });
ITRequestMessage.belongsTo(ITRequest, { foreignKey: "request_id" });
ITRequest.belongsTo(Operator, { as: "Creator", foreignKey: "operator_id", targetKey: "id_dec" });
Operator.hasMany(ITRequest, { as: "ITRequests", foreignKey: "operator_id", sourceKey: "id_dec" });
ITRequestMessage.belongsTo(Operator, { as: "Sender", foreignKey: "sender_id", targetKey: "id_dec" });
Operator.hasMany(ITRequestMessage, { foreignKey: "sender_id", sourceKey: "id_dec" });

ITRequest.belongsTo(Operator, { as: "Assignee", foreignKey: "assigned_to", targetKey: "id_dec" });
Operator.hasMany(ITRequest, { as: "AssignedRequests", foreignKey: "assigned_to", sourceKey: "id_dec" });

// --- ScrapTracking Associations ---
ScrapTracking.belongsTo(Operator, { as: "Operator", foreignKey: "operator_id", targetKey: "id_dec" });
Operator.hasMany(ScrapTracking, { foreignKey: "operator_id", sourceKey: "id_dec" });

export {
    sequelize,
    Section,
    Department,
    JobTitle,
    Role,
    Permission,
    RolePermission,
    Operator,
    LeaveStatus,
    LeaveReason,
    LeaveDurationType,
    LeaveRecord,
    LeaveBalanceLog,
    LeaveActivityLog,
    Notification,
    CompanyCalendar,
    PasswordResetRequest,
    FoodMenu,
    SapOrder,
    MesRepairReason,
    MesStopReason,
    MesProcess,
    WorkLog,
    WorkLogPause,
    WorkLogRepair,
    OperatorBreak,
    ScrapMeasurement,
    ScrapTracking,
    Status,
    MesMachine,
    Measurement,
    PhoneDirectory,
    GameScore,
    GameProfile,
    GameSession,
    SectionParticipationLog,
    IntranetDocument,
    ITRequest,
    ITRequestMessage,
    MesPartiLog,
    PartiActionType,
    PARTI_ACTION_LABELS,
    SystemAuditLog,
    MesLabelPrintLog,
    Visitor,
    VisitorContact,
    CompanySurvey,
    MilyemMaterialRule,
    MilyemDeviationCase,
    MilyemMailLog,
    OrmeTablo
};
