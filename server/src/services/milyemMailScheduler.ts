import {
  getMilyemMailConfig,
  runScheduledMilyemMailDigest,
} from "./milyemMailEngine";

let schedulerTimer: NodeJS.Timeout | null = null;
let isRunning = false;
let lastExecutedSlot = "";

const getCurrentDateHourSlot = (): { dateKey: string; hhmm: string } => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const dateKey = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const hhmm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  return { dateKey, hhmm };
};

const tickMilyemMailScheduler = async () => {
  if (isRunning) return;

  const cfg = getMilyemMailConfig();
  if (!cfg.schedulerEnabled) return;

  const { dateKey, hhmm } = getCurrentDateHourSlot();
  if (!cfg.scheduleHours.includes(hhmm)) return;

  const slotKey = `${dateKey} ${hhmm}`;
  if (lastExecutedSlot === slotKey) return;

  isRunning = true;
  lastExecutedSlot = slotKey;

  try {
    await runScheduledMilyemMailDigest();
  } catch (error) {
    console.error("[MILYEM-SCHEDULER] Otomatik gönderim hatası:", error);
  } finally {
    isRunning = false;
  }
};

/**
 * Milyem sabah otomatik özet mail zamanlayıcısını başlatır.
 * Varsayılan olarak kapalıdır (MILYEM_MAIL_SCHEDULER_ENABLED=true ile aktifleşir).
 */
export const startMilyemMailScheduler = () => {
  const cfg = getMilyemMailConfig();
  if (!cfg.schedulerEnabled) {
    console.log(
      "[MILYEM-SCHEDULER] Otomatik sabah mail zamanlayıcısı beklemede (MILYEM_MAIL_SCHEDULER_ENABLED=true ile aktifleşir)."
    );
    return;
  }

  if (schedulerTimer) return;

  // Her 30 saniyede bir saat kontrolü yap (dakika kaçırmamak için, slotKey ile tek sefer çalışır)
  schedulerTimer = setInterval(tickMilyemMailScheduler, 30 * 1000);
  console.log(
    `[MILYEM-SCHEDULER] Aktif edildi. Çalışma saatleri: ${cfg.scheduleHours.join(", ")} | Hatırlatma: ${cfg.reminderHours}s (max ${cfg.maxReminders}).`
  );
};
