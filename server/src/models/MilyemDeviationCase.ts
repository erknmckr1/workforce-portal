import { DataTypes, Model, Optional } from "sequelize";
import sequelize from "../config/database";

export type MilyemCaseStatus = "OPEN" | "RESOLVED_RETEST" | "RESOLVED_MANUAL";
export type MilyemCaseEvalStatus = "LOW" | "HIGH";

export interface MilyemDeviationCaseAttributes {
  id: number;
  fingerprint: string;
  orderNo: string;
  materialNo: string;
  materialShortText?: string | null;
  readingTag?: string | null;
  productionDate?: string | null;
  analysisDate?: string | null;
  ayarlananMilyem: number;
  labMilyem: number;
  fark: number;
  evalStatus: MilyemCaseEvalStatus;
  appliedRuleSummary?: string | null;
  status: MilyemCaseStatus;
  firstNotifiedAt?: Date | null;
  lastNotifiedAt?: Date | null;
  reminderCount: number;
  resolutionType?: string | null;
  resolutionNote?: string | null;
  resolvedBy?: string | null;
  resolvedAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export type MilyemDeviationCaseCreationAttributes = Optional<
  MilyemDeviationCaseAttributes,
  | "id"
  | "materialShortText"
  | "readingTag"
  | "productionDate"
  | "analysisDate"
  | "appliedRuleSummary"
  | "status"
  | "firstNotifiedAt"
  | "lastNotifiedAt"
  | "reminderCount"
  | "resolutionType"
  | "resolutionNote"
  | "resolvedBy"
  | "resolvedAt"
  | "createdAt"
  | "updatedAt"
>;

export class MilyemDeviationCase
  extends Model<
    MilyemDeviationCaseAttributes,
    MilyemDeviationCaseCreationAttributes
  >
  implements MilyemDeviationCaseAttributes
{
  public id!: number;
  public fingerprint!: string;
  public orderNo!: string;
  public materialNo!: string;
  public materialShortText!: string | null;
  public readingTag!: string | null;
  public productionDate!: string | null;
  public analysisDate!: string | null;
  public ayarlananMilyem!: number;
  public labMilyem!: number;
  public fark!: number;
  public evalStatus!: MilyemCaseEvalStatus;
  public appliedRuleSummary!: string | null;
  public status!: MilyemCaseStatus;
  public firstNotifiedAt!: Date | null;
  public lastNotifiedAt!: Date | null;
  public reminderCount!: number;
  public resolutionType!: string | null;
  public resolutionNote!: string | null;
  public resolvedBy!: string | null;
  public resolvedAt!: Date | null;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

MilyemDeviationCase.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    fingerprint: {
      type: DataTypes.STRING(180),
      allowNull: false,
      unique: true,
      field: "fingerprint",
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
      allowNull: false,
      field: "ayarlanan_milyem",
      get() {
        const raw = this.getDataValue("ayarlananMilyem");
        return raw !== null && raw !== undefined ? Number(raw) : 0;
      },
    },
    labMilyem: {
      type: DataTypes.DECIMAL(10, 4),
      allowNull: false,
      field: "lab_milyem",
      get() {
        const raw = this.getDataValue("labMilyem");
        return raw !== null && raw !== undefined ? Number(raw) : 0;
      },
    },
    fark: {
      type: DataTypes.DECIMAL(10, 4),
      allowNull: false,
      field: "fark",
      get() {
        const raw = this.getDataValue("fark");
        return raw !== null && raw !== undefined ? Number(raw) : 0;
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
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: "OPEN",
      field: "status",
    },
    firstNotifiedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: "first_notified_at",
    },
    lastNotifiedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: "last_notified_at",
    },
    reminderCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: "reminder_count",
    },
    resolutionType: {
      type: DataTypes.STRING(50),
      allowNull: true,
      field: "resolution_type",
    },
    resolutionNote: {
      type: DataTypes.STRING(1000),
      allowNull: true,
      field: "resolution_note",
    },
    resolvedBy: {
      type: DataTypes.STRING(150),
      allowNull: true,
      field: "resolved_by",
    },
    resolvedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: "resolved_at",
    },
  },
  {
    sequelize,
    tableName: "milyem_deviation_cases",
    modelName: "MilyemDeviationCase",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
    indexes: [
      { name: "idx_milyem_cases_order", fields: ["order_no"] },
      { name: "idx_milyem_cases_material", fields: ["material_no"] },
      { name: "idx_milyem_cases_status", fields: ["status"] },
    ],
  }
);

export default MilyemDeviationCase;
