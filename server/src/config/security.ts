import type { CorsOptions } from "cors";
import type { HelmetOptions } from "helmet";

const MIDAS_DOMAIN_PATTERN = /^https?:\/\/([a-z0-9-]+\.)*midas\.com\.tr(:\d+)?$/i;
const LOCALHOST_PATTERN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;
const PRIVATE_LAN_PATTERN =
  /^https?:\/\/(192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d+)?$/i;

const parseEnvAllowedOrigins = (raw?: string): Set<string> => {
  if (!raw) return new Set();
  return new Set(
    raw
      .split(",")
      .map((item) => item.trim().replace(/\/+$/, "").toLowerCase())
      .filter(Boolean),
  );
};

/**
 * Gelen Origin başlığının Midas domainleri, yerel geliştirme, şirket içi LAN veya
 * CORS_ALLOWED_ORIGINS ortam değişkenindeki izinli listeye uyup uymadığını doğrular.
 */
export const isAllowedCorsOrigin = (
  origin: string | undefined,
  extraOriginsEnv: string | undefined = process.env.CORS_ALLOWED_ORIGINS,
): boolean => {
  // Aynı origin istekleri, sunucu içi çağrılar veya Origin başlığı olmayan istemciler
  if (!origin) return true;

  const normalized = origin.trim().replace(/\/+$/, "");
  if (
    MIDAS_DOMAIN_PATTERN.test(normalized) ||
    LOCALHOST_PATTERN.test(normalized) ||
    PRIVATE_LAN_PATTERN.test(normalized)
  ) {
    return true;
  }

  const extraOrigins = parseEnvAllowedOrigins(extraOriginsEnv);
  return extraOrigins.has(normalized.toLowerCase());
};

export const createCorsOptions = (): CorsOptions => ({
  origin: (origin, callback) => {
    callback(null, isAllowedCorsOrigin(origin));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "X-Kiosk-Key",
    "X-Kiosk-Context",
  ],
});

export const createHelmetOptions = (
  isProduction: boolean = process.env.NODE_ENV === "production",
): HelmetOptions => ({
  // YouTube iframe, standalone inline stil/script ve React dinamik stillerini bozmamak için CSP kapalı
  contentSecurityPolicy: false,
  // Farklı porttan (/photos, /it-attachments, /uploads/scrap-images) görsel yüklenmesini bozmamak için cross-origin
  crossOriginResourcePolicy: { policy: "cross-origin" },
  // Canlıda aynı origin PDF iframe önizlemesine izin verir, dış sitelerin iframe içine almasını engeller;
  // yerel geliştirmede (5173 -> 3003) PDF önizlemeyi bozmamak için sadece production'da aktif
  frameguard: isProduction ? { action: "sameorigin" } : false,
  // TLS/HSTS yönetimi reverse proxy'de (IIS/Nginx) bırakılır; iç ağdaki HTTP alt domainleri zorla HTTPS'e çevirmez
  hsts: false,
});
