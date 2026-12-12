import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Carrega o .env (se existir) sem sobrescrever variáveis já definidas. */
export function loadDotEnv(file = path.join(ROOT, ".env"), target = process.env) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m || m[1] in target) continue;
    // Valor entre aspas: usa o conteúdo das aspas (pode ter "#"). Sem aspas: " # ..." no fim é comentário.
    const quoted = m[2].match(/^(["'])(.*?)\1(?:\s+#.*)?$/);
    target[m[1]] = quoted ? quoted[2] : m[2].replace(/\s+#.*$/, "");
  }
}

const strip = (s) => (s || "").replace(/\/+$/, "");
const isPublicHttps = (u) => /^https:\/\//.test(u) && !/^https:\/\/(localhost|127\.|\[::1\])/.test(u);

export function loadConfig(env = process.env) {
  // Endereço público: PUBLIC_URL, ou o que a hospedagem informa sozinha
  // (Railway: RAILWAY_PUBLIC_DOMAIN = "tn-sports.up.railway.app"; Render: RENDER_EXTERNAL_URL).
  const railwayUrl = env.RAILWAY_PUBLIC_DOMAIN ? `https://${env.RAILWAY_PUBLIC_DOMAIN}` : "";
  const publicUrl = strip(env.PUBLIC_URL || railwayUrl || env.RENDER_EXTERNAL_URL || "http://localhost:5173");
  // Pasta dos dados: o volume do Railway (RAILWAY_VOLUME_MOUNT_PATH, ex.: /data) ou data/ no projeto.
  const dataDir = env.RAILWAY_VOLUME_MOUNT_PATH || path.join(ROOT, "data");
  const onRailway = Boolean(env.RAILWAY_ENVIRONMENT || env.RAILWAY_PROJECT_ID);

  return {
    port: Number(env.PORT || 3001),
    publicUrl,
    // URL que o Mercado Pago consegue acessar (https e não-localhost; em dev use um túnel).
    webhookBaseUrl: strip(env.WEBHOOK_BASE_URL || publicUrl),
    mpEnv: env.MP_ENV === "production" ? "production" : "sandbox",
    mpAccessToken: env.MP_ACCESS_TOKEN || "",
    mpBaseUrl: strip(env.MP_BASE_URL || "https://api.mercadopago.com"),
    mpWebhookSecret: env.MP_WEBHOOK_SECRET || "",
    requireSignature: env.MP_REQUIRE_SIGNATURE !== "false",
    payHostAllowlist: (env.MP_PAY_HOSTS || "").split(",").map((s) => s.trim()).filter(Boolean),
    whatsappNumber: (env.WHATSAPP_NUMBER || "").replace(/\D/g, ""),
    adminPassword: env.ADMIN_PASSWORD || "",
    sessionSecret: env.SESSION_SECRET || crypto.randomBytes(32).toString("hex"),
    sessionSecretIsEphemeral: !env.SESSION_SECRET,
    dbPath: env.DATABASE_PATH || path.join(dataDir, "tn-sports.db"),
    uploadsDir: env.UPLOADS_DIR || path.join(dataDir, "uploads"),
    // Fotos enviadas pelos clientes no feedback: fora de /uploads (que é público); só o admin lê.
    feedbackDir: env.FEEDBACK_UPLOADS_DIR || path.join(dataDir, "feedback-uploads"),
    // Railway sem volume: o banco ficaria dentro do container e seria apagado a cada atualização.
    ephemeralStorage: onRailway && !env.RAILWAY_VOLUME_MOUNT_PATH && !env.DATABASE_PATH,
    distDir: path.join(ROOT, "dist"),
    // atrás do proxy do Railway, o IP real do cliente vem do X-Forwarded-For (1 salto)
    trustProxy: env.TRUST_PROXY
      ? /^\d+$/.test(env.TRUST_PROXY) ? Number(env.TRUST_PROXY) : env.TRUST_PROXY
      : onRailway ? 1 : false,
    secureCookies: publicUrl.startsWith("https://"),
    publicHttps: isPublicHttps(publicUrl),
    webhookReachable: isPublicHttps(strip(env.WEBHOOK_BASE_URL || publicUrl)),
  };
}
