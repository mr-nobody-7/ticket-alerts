// Reads the environment once. A missing or wrong value stops the app at startup, with the reason.
import { z } from "zod";

const Env = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3100),
  APP_URL: z.url().default("http://localhost:3001"),
  // The first account can always sign up; after that only when this is "true".
  ALLOW_SIGNUP: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  // Sign-up closes by itself at this many accounts.
  MAX_USERS: z.coerce.number().int().min(1).default(10),
  BMS_BASE: z.url().default("https://in.bookmyshow.com"),
  // "fetch" is for the fake site in tests; the real site rejects it.
  FETCH_MODE: z.enum(["impit", "fetch"]).default("impit"),
  // All page loads together, whoever asked for them.
  MAX_LOADS_PER_MIN: z.coerce.number().int().min(1).max(12).default(12),
  // "false" runs the web API alone, so the worker could move to its own process.
  RUN_WORKER: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
  // Warn the owner after this many failures of one page in a row.
  FAIL_ALERT_AFTER: z.coerce.number().int().min(1).default(5),
  NTFY_SERVER: z.url().default("https://ntfy.sh"),
  // Browser push keys. Without them browser alerts are switched off.
  VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  VAPID_SUBJECT: z.string().default("mailto:admin@example.com"),
  // Which network interface to listen on. 127.0.0.1 behind a reverse proxy.
  HOST: z.string().default("127.0.0.1"),
  // The built web app (apps/web/out). Empty means the API serves no pages.
  WEB_DIR: z.string().optional(),
  // Optional. Without both, password-reset links go to the server log.
  BREVO_API_KEY: z.string().optional(),
  MAIL_FROM: z.email().optional(),
});

export type Config = z.infer<typeof Env>;

export function loadConfig(env: NodeJS.ProcessEnv): Config {
  // An empty line in .env means "not set", so defaults still apply.
  const set = Object.fromEntries(Object.entries(env).filter(([, v]) => v !== ""));
  const result = Env.safeParse(set);
  if (result.success) return result.data;
  const problems = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
  throw new Error(`Bad configuration:\n  ${problems.join("\n  ")}`);
}
