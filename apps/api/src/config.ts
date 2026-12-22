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
  BMS_BASE: z.url().default("https://in.bookmyshow.com"),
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
