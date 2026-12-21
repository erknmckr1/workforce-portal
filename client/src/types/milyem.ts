export type MilyemRuleType = "DIFF" | "ABSOLUTE";

export type MilyemEvalStatus =
  | "NORMAL"
  | "TOLERABLE"
  | "LOW"
  | "HIGH"
  | "PENDING_LAB"
  | "NO_RULE";

export interface MilyemMb51Item {
  orderNo: string;
  materialCode: string;
  materialDescription: string;
  qty: number;
  hasQty: number;
  postingDate: string; // YYYY-MM-DD
}

export interface MilyemLabReading {
  id: string;
  orderNo: string;
  department: string;
  materialNo: string;
  oldMaterialNo: string;
  materialShortText: string;
  carat: string;
  color: string;
  goldMilyem: number;
  silverMilyem: number;
  tag: string; // e.g. BAŞI, SONU
  note2: string;
  analysisDate: string; // YYYY-MM-DD
}

export interface MilyemCooisOrder {
  orderNo: string;
  materialNo: string;
  materialShortText: string;
}

export interface MilyemMaterialRule {
  id: string;
  /** "*" means global fallback rule when no material-specific rule exists */
  materialNo: string;
  materialDescription?: string;
  ruleType: MilyemRuleType;
  /**
   * DIFF mode: lower diff limit (e.g. -0.5 => fark < -0.5 is LOW/RED)
   * ABSOLUTE mode: minimum acceptable lab milyem (e.g. 584.5 => lab < 584.5 is LOW/RED)
   */
  minLimit: number;
  /**
   * DIFF mode: upper diff limit (e.g. +0.5 => fark > +0.5 is HIGH/BLUE)
   * ABSOLUTE mode: maximum acceptable lab milyem (e.g. 585.5 => lab > 585.5 is HIGH/BLUE)
   */
  maxLimit: number;
  isActive: boolean;
  note?: string;
  createdBy?: string | null;
  updatedBy?: string | null;
  updatedAt: string;
}

export interface MilyemActionLog {
  id: string;
  orderNo: string;
  actionType: "NOTE_UPDATED" | "MAIL_WORKSHOP" | "RULE_CHANGED";
  summary: string;
  details?: string;
  recipients?: string[];
  performedBy: string;
  createdAt: string;
}

export interface MilyemOrderOverride {
  note: string;
  lastMailedAt?: string;
  updatedAt: string;
  updatedBy: string;
}

export interface MilyemEvaluatedOrder {
  /** Benzersiz satır anahtarı (her ZLAB ölçümü kendi satırıdır) */
  rowKey: string;
  orderNo: string;
  productionDate: string;
  materialNo: string;
  materialShortText: string;
  carat: string;
  color: string;
  department: string;
  totalQty: number;
  totalHasQty: number;
  ayarlananMilyem: number;
  labMilyem: number | null;
  fark: number | null;
  evalStatus: MilyemEvalStatus;
  appliedRule: MilyemMaterialRule | null;
  isCustomRule: boolean;
  mb51Items: MilyemMb51Item[];
  labReadings: MilyemLabReading[];
  activeReading: MilyemLabReading | null;
  readingTag: string;
  readingIndex: number;
  readingTotal: number;
  hasMultipleReadings: boolean;
  /** Bu satır ilgili siparişin en son (güncel) ölçümü mü? */
  isLatestReading: boolean;
  /** Önceki sapmalı ölçüm, daha yeni bir NORMAL ölçümle giderildi mi? */
  isSuperseded: boolean;
  /** Güncel ölçüm NORMAL ama bu siparişte daha önce sapmalı bir ölçüm var mıydı? */
  hasResolvedPriorDeviation: boolean;
  /** Varsa giderilen önceki sapmalı ölçümün Lab milyem değeri */
  priorDeviationLab: number | null;
  note: string;
  lastMailedAt: string | null;
  lastAnalysisDate: string | null;
}

export interface MilyemDataset {
  sourceLabel: string;
  loadedAt: string;
  mb51: MilyemMb51Item[];
  zlab: MilyemLabReading[];
  coois: MilyemCooisOrder[];
}

export type MilyemCaseStatus = "OPEN" | "RESOLVED_RETEST" | "RESOLVED_MANUAL";
export type MilyemMailKind = "INITIAL" | "REMINDER" | "MANUAL";
export type MilyemMailTriggerType = "AUTO" | "MANUAL";
export type MilyemMailDeliveryStatus = "SENT" | "FAILED";

export interface MilyemMailConfig {
  defaultTo: string[];
  defaultCc: string[];
  escalationCc: string[];
  replyTo: string;
  usesDedicatedSmtp: boolean;
  schedulerEnabled: boolean;
  scheduleHours: string[];
  reminderHours: number;
  maxReminders: number;
  escalationAfterReminders: number;
  startDate: string;
}

export interface MilyemDeviationCase {
  id: number;
  fingerprint: string;
  orderNo: string;
  materialNo: string;
  materialShortText: string;
  readingTag: string;
  productionDate: string;
  analysisDate: string;
  ayarlananMilyem: number;
  labMilyem: number;
  fark: number;
  evalStatus: "LOW" | "HIGH";
  appliedRuleSummary: string;
  status: MilyemCaseStatus;
  firstNotifiedAt: string | null;
  lastNotifiedAt: string | null;
  reminderCount: number;
  resolutionType: string | null;
  resolutionNote: string;
  resolvedBy: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface MilyemMailLogRecord {
  id: number;
  batchId: string;
  caseId: number | null;
  orderNo: string;
  materialNo: string;
  materialShortText: string;
  readingTag: string;
  productionDate: string;
  analysisDate: string;
  ayarlananMilyem: number | null;
  labMilyem: number | null;
  fark: number | null;
  evalStatus: string;
  appliedRuleSummary: string;
  mailKind: MilyemMailKind;
  triggerType: MilyemMailTriggerType;
  recipientsTo: string;
  recipientsCc: string;
  subject: string;
  note: string;
  deliveryStatus: MilyemMailDeliveryStatus;
  smtpMessageId: string | null;
  errorMessage: string | null;
  sentBy: string;
  createdAt: string;
}

export interface MilyemMailPreviewData {
  config: MilyemMailConfig;
  syncStats: { autoResolvedCount: number; createdCount: number };
  initialCases: MilyemDeviationCase[];
  reminderCases: MilyemDeviationCase[];
  waitingReminderCases: MilyemDeviationCase[];
  escalationTriggered: boolean;
}
