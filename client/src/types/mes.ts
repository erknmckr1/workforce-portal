export interface MesProcess {
  process_id: string;
  section: string;
  process_name: string;
  area_name: string;
  process_group: string | null;
}

export interface MeasurementRecord {
  id: number;
  order_no: string;
  material_no: string;
  operator: string;
  OperatorDetail?: {
    name: string;
    surname: string;
  };
  area_name: string;
  entry_measurement: string;
  exit_measurement: string;
  entry_weight_50cm: number;
  exit_weight_50cm: number;
  description: string;
  measurement_package: number;
  createdAt: string;
  data_entry_date?: string;
  gold_setting?: number;
  gold_pure_scrap?: number;
  measurement_diff?: number;
  weighed_quantity?: number;
  weighed_weight?: number;
  result_weight?: number;
  zimpara_gram?: number | null;
}

export interface MesMachine {
  id: number;
  machine_name: string;
  process_name: string;
  machine_group: string | null;
  area_name: string | null;
}

export interface MesRepairReason {
  repair_reason_id: string;
  repair_reason: string;
  section: string;
  area_name: string;
}

export interface MesStopReason {
  stop_reason_id: string;
  stop_reason_name: string;
  section: string;
  area_name: string;
}

export interface Personnel {
  id_dec: string;
  name: string;
  surname: string;
  Department?: {
    name: string;
  };
}

export interface MovementReportItem {
  date: string;
  firstEntry: string | null;
  lastExit: string | null;
  totalHours: number;
}

export interface LateArrivalItem {
  operatorId: string;
  name: string;
  department: string;
  firstEntry: string;
}

export interface WorkLog {
  id: number;
  operator_id: string;
  order_no: string;
  section_id: string;
  area_name: string;
  field: string;
  process_id: string;
  process_name: string;
  machine_name: string;
  material_no?: string;
  status: number;
  StatusDetail?: {
    id: number;
    name: string;
    color_code: string;
  };
  Operator?: {
    name: string;
    surname: string;
  };
  start_date: string;
}

export interface SapOrder {
  ORDER_ID: string;
  CLIENT_NAME?: string;
  MATERIAL_NAME?: string;
  MATERIAL_NO?: string;
  ORDER_QTY?: number;
  REMAINING_QTY?: number;
  OLD_CODE?: string;
  PRODUCT_TYPE?: string;
  PRODUCT_COLOR?: string;
  // Gerektiğinde diğer SAP alanları buraya eklenebilir
}

export interface OperatorBreak {
  id: number;
  operator_id: string;
  area_name: string;
  break_reason: string;
  start_date: string;
  end_date: string | null;
  status: number;
  Operator?: {
    name: string;
    surname: string;
    id_dec: string;
  };
}
