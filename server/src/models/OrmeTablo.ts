import { DataTypes, Model, Optional } from "sequelize";
import sequelize from "../config/database";

export interface OrmeTabloAttributes {
  id: number;
  kod: string;
  malzemeAciklamasi?: string | null;
  eskiKod?: string | null;
  isyeriNo?: string | null;
  makineNo?: string | null;
  yeniSetNo?: number | null;
  yeniSetAciklama?: string | null;
  personel?: string | null;
  ormeSuresiDk1000gr?: number | null;
  grupAdi?: string | null;
  isActive: boolean;
  note?: string | null;
  createdBy?: string | null;
  updatedBy?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export type OrmeTabloCreationAttributes = Optional<
  OrmeTabloAttributes,
  | "id"
  | "malzemeAciklamasi"
  | "eskiKod"
  | "isyeriNo"
  | "makineNo"
  | "yeniSetNo"
  | "yeniSetAciklama"
  | "personel"
  | "ormeSuresiDk1000gr"
  | "grupAdi"
  | "isActive"
  | "note"
  | "createdBy"
  | "updatedBy"
  | "createdAt"
  | "updatedAt"
>;

export class OrmeTablo
  extends Model<OrmeTabloAttributes, OrmeTabloCreationAttributes>
  implements OrmeTabloAttributes
{
  public id!: number;
  public kod!: string;
  public malzemeAciklamasi!: string | null;
  public eskiKod!: string | null;
  public isyeriNo!: string | null;
  public makineNo!: string | null;
  public yeniSetNo!: number | null;
  public yeniSetAciklama!: string | null;
  public personel!: string | null;
  public ormeSuresiDk1000gr!: number | null;
  public grupAdi!: string | null;
  public isActive!: boolean;
  public note!: string | null;
  public createdBy!: string | null;
  public updatedBy!: string | null;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

OrmeTablo.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    kod: {
      type: DataTypes.STRING(50),
      allowNull: false,
      unique: true,
      field: "kod",
    },
    malzemeAciklamasi: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: "malzeme_aciklamasi",
    },
    eskiKod: {
      type: DataTypes.STRING(100),
      allowNull: true,
      field: "eski_kod",
    },
    isyeriNo: {
      type: DataTypes.STRING(50),
      allowNull: true,
      field: "isyeri_no",
    },
    makineNo: {
      type: DataTypes.STRING(100),
      allowNull: true,
      field: "makine_no",
    },
    yeniSetNo: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: "yeni_set_no",
    },
    yeniSetAciklama: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: "yeni_set_aciklama",
    },
    personel: {
      type: DataTypes.STRING(100),
      allowNull: true,
      field: "personel",
    },
    ormeSuresiDk1000gr: {
      type: DataTypes.DECIMAL(12, 4),
      allowNull: true,
      field: "orme_suresi_dk_1000gr",
      get() {
        const raw = this.getDataValue("ormeSuresiDk1000gr");
        return raw !== null && raw !== undefined ? Number(raw) : null;
      },
    },
    grupAdi: {
      type: DataTypes.STRING(100),
      allowNull: true,
      field: "grup_adi",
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
    tableName: "orme_tablo",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
    indexes: [
      { unique: true, fields: ["kod"] },
      { fields: ["eski_kod"] },
      { fields: ["isyeri_no"] },
      { fields: ["yeni_set_no"] },
      { fields: ["personel"] },
      { fields: ["grup_adi"] },
      { fields: ["is_active"] },
    ],
  }
);

export default OrmeTablo;
