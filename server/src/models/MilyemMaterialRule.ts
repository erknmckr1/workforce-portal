import { DataTypes, Model, Optional } from "sequelize";
import sequelize from "../config/database";

export type MilyemRuleType = "ABSOLUTE" | "DIFF";

export interface MilyemMaterialRuleAttributes {
  id: number;
  materialNo: string;
  materialDescription?: string | null;
  ruleType: MilyemRuleType;
  minLimit: number;
  maxLimit: number;
  isActive: boolean;
  note?: string | null;
  createdBy?: string | null;
  updatedBy?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export type MilyemMaterialRuleCreationAttributes = Optional<
  MilyemMaterialRuleAttributes,
  | "id"
  | "materialDescription"
  | "ruleType"
  | "isActive"
  | "note"
  | "createdBy"
  | "updatedBy"
  | "createdAt"
  | "updatedAt"
>;

export class MilyemMaterialRule
  extends Model<
    MilyemMaterialRuleAttributes,
    MilyemMaterialRuleCreationAttributes
  >
  implements MilyemMaterialRuleAttributes
{
  public id!: number;
  public materialNo!: string;
  public materialDescription!: string | null;
  public ruleType!: MilyemRuleType;
  public minLimit!: number;
  public maxLimit!: number;
  public isActive!: boolean;
  public note!: string | null;
  public createdBy!: string | null;
  public updatedBy!: string | null;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

MilyemMaterialRule.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    materialNo: {
      type: DataTypes.STRING(50),
      allowNull: false,
      unique: true,
      field: "material_no",
    },
    materialDescription: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: "material_description",
    },
    ruleType: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: "ABSOLUTE",
      field: "rule_type",
    },
    minLimit: {
      type: DataTypes.DECIMAL(10, 4),
      allowNull: false,
      field: "min_limit",
      get() {
        const raw = this.getDataValue("minLimit");
        return raw !== null && raw !== undefined ? Number(raw) : 0;
      },
    },
    maxLimit: {
      type: DataTypes.DECIMAL(10, 4),
      allowNull: false,
      field: "max_limit",
      get() {
        const raw = this.getDataValue("maxLimit");
        return raw !== null && raw !== undefined ? Number(raw) : 0;
      },
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      field: "is_active",
    },
    note: {
      type: DataTypes.STRING(500),
      allowNull: true,
      field: "note",
    },
    createdBy: {
      type: DataTypes.STRING(150),
      allowNull: true,
      field: "created_by",
    },
    updatedBy: {
      type: DataTypes.STRING(150),
      allowNull: true,
      field: "updated_by",
    },
  },
  {
    sequelize,
    tableName: "milyem_material_rules",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
    indexes: [
      { unique: true, fields: ["material_no"] },
      { fields: ["is_active"] },
    ],
  }
);

export default MilyemMaterialRule;
