import { DataTypes, Model, Optional } from "sequelize";
import sequelize from "../config/database";

export type MilyemMailKind = "INITIAL" | "REMINDER" | "MANUAL";
export type MilyemMailTriggerType = "AUTO" | "MANUAL";
export type MilyemMailDeliveryStatus = "SENT" | "FAILED";

export interface MilyemMailLogAttributes {
  id: number;
  batchId: string;
  caseId?: number | null;
  orderNo: string;
  materialNo: string;
  materialShortText?: string | null;
  readingTag?: string | null;
  productionDate?: string | null;
  analysisDate?: string | null;
  ayarlananMilyem?: number | null;
  labMilyem?: number | null;
  fark?: number | null;
  evalStatus: string;
  appliedRuleSummary?: string | null;
  mailKind: MilyemMailKind;
  triggerType: MilyemMailTriggerType;
  recipientsTo: string;
  recipientsCc?: string | null;
  subject: string;
  note?: string | null;
  deliveryStatus: MilyemMailDeliveryStatus;
  smtpMessageId?: string | null;
  errorMessage?: string | null;
  sentBy: string;
  createdAt?: Date;
}

export type MilyemMailLogCreationAttributes = Optional<
  MilyemMailLogAttributes,
  | "id"
  | "caseId"
  | "materialShortText"
  | "readingTag"
  | "productionDate"
  | "analysisDate"
  | "ayarlananMilyem"
  | "labMilyem"
  | "fark"
  | "appliedRuleSummary"
  | "recipientsCc"
  | "note"
  | "smtpMessageId"
  | "errorMessage"
  | "createdAt"
>;

export class MilyemMailLog
  extends Model<MilyemMailLogAttributes, MilyemMailLogCreationAttributes>
  implements MilyemMailLogAttributes
{
  public id!: number;
  public batchId!: string;
  public caseId!: number | null;
  public orderNo!: string;
  public materialNo!: string;
  public materialShortText!: string | null;
  public readingTag!: string | null;
  public productionDate!: string | null;
  public analysisDate!: string | null;
  public ayarlananMilyem!: number | null;
  public labMilyem!: number | null;
  public fark!: number | null;
  public evalStatus!: string;
  public appliedRuleSummary!: string | null;
  public mailKind!: MilyemMailKind;
  public triggerType!: MilyemMailTriggerType;
  public recipientsTo!: string;
  public recipientsCc!: string | null;
  public subject!: string;
  public note!: string | null;
  public deliveryStatus!: MilyemMailDeliveryStatus;
  public smtpMessageId!: string | null;
  public errorMessage!: string | null;
  public sentBy!: string;
  public readonly createdAt!: Date;
}

MilyemMailLog.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    batchId: {
      type: DataTypes.STRING(40),
      allowNull: false,
      field: "batch_id",
    },
    caseId: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: "case_id",
    },
    orderNo: {
      type: DataTypes.STRING(30),
      allowNull: false,
      field: "order_no",
    },
    materialNo: {
      type: DataTypes.STRING(50),
      allowNull: false,
      field: "material_no",
    },
    materialShortText: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: "material_short_text",
    },
    readingTag: {
      type: DataTypes.STRING(30),
      allowNull: true,
      field: "reading_tag",
    },
    productionDate: {
      type: DataTypes.STRING(20),
      allowNull: true,
      field: "production_date",
    },
    analysisDate: {
      type: DataTypes.STRING(20),
      allowNull: true,
      field: "analysis_date",
    },
    ayarlananMilyem: {
      type: DataTypes.DECIMAL(10, 4),
      allowNull: true,
      field: "ayarlanan_milyem",
      get() {
        const raw = this.getDataValue("ayarlananMilyem");
        return raw !== null && raw !== undefined ? Number(raw) : null;
      },
    },
    labMilyem: {
      type: DataTypes.DECIMAL(10, 4),
      allowNull: true,
      field: "lab_milyem",
      get() {
        const raw = this.getDataValue("labMilyem");
        return raw !== null && raw !== undefined ? Number(raw) : null;
      },
    },
    fark: {
      type: DataTypes.DECIMAL(10, 4),
      allowNull: true,
      field: "fark",
      get() {
        const raw = this.getDataValue("fark");
        return raw !== null && raw !== undefined ? Number(raw) : null;
      },
    },
    evalStatus: {
      type: DataTypes.STRING(20),
      allowNull: false,
      field: "eval_status",
    },
    appliedRuleSummary: {
      type: DataTypes.STRING(120),
      allowNull: true,
      field: "applied_rule_summary",
    },
    mailKind: {
      type: DataTypes.STRING(20),
      allowNull: false,
      field: "mail_kind",
    },
    triggerType: {
      type: DataTypes.STRING(20),
      allowNull: false,
      field: "trigger_type",
    },
    recipientsTo: {
      type: DataTypes.STRING(500),
      allowNull: false,
      field: "recipients_to",
    },
    recipientsCc: {
      type: DataTypes.STRING(500),
      allowNull: true,
      field: "recipients_cc",
    },
    subject: {
      type: DataTypes.STRING(255),
      allowNull: false,
      field: "subject",
    },
    note: {
      type: DataTypes.STRING(1000),
      allowNull: true,
      field: "note",
    },
    deliveryStatus: {
      type: DataTypes.STRING(20),
      allowNull: false,
      field: "delivery_status",
    },
    smtpMessageId: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: "smtp_message_id",
    },
    errorMessage: {
      type: DataTypes.STRING(1000),
      allowNull: true,
      field: "error_message",
    },
    sentBy: {
      type: DataTypes.STRING(150),
      allowNull: false,
      field: "sent_by",
    },
  },
  {
    sequelize,
    tableName: "milyem_mail_logs",
    modelName: "MilyemMailLog",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: false,
    indexes: [
      { name: "idx_milyem_mail_logs_batch", fields: ["batch_id"] },
      { name: "idx_milyem_mail_logs_order", fields: ["order_no"] },
      { name: "idx_milyem_mail_logs_material", fields: ["material_no"] },
      { name: "idx_milyem_mail_logs_status", fields: ["delivery_status"] },
      { name: "idx_milyem_mail_logs_created", fields: ["created_at"] },
    ],
  }
);

export default MilyemMailLog;
