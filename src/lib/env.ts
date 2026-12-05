import { z } from "zod";

/**
 * Server-side environment, validated once at startup.
 * Never import this module from client components: none of these values
 * may reach the browser.
 */
const booleanString = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");

const base64Key32 = z.string().refine((value) => Buffer.from(value, "base64").length === 32, {
  message: "must be 32 random bytes, base64 encoded",
});

const envSchema = z.object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    APP_URL: z.url(),

    DATABASE_URL: z
      .string()
      .startsWith("mysql://", "DATABASE_URL must be a mysql:// connection string"),
    DATABASE_POOL_SIZE: z.coerce.number().int().min(1).max(100).default(10),
    DATABASE_ALLOW_PUBLIC_KEY_RETRIEVAL: booleanString,

    /** AES-256-GCM key protecting staff TOTP secrets at rest. */
    TWO_FACTOR_ENCRYPTION_KEY: base64Key32,

    /** Optional in development (emails are printed). Production delivery refuses to run without it. */
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().int().positive().default(587),
    SMTP_SECURE: booleanString,
    SMTP_USER: z.string().optional(),
    SMTP_PASSWORD: z.string().optional(),
    EMAIL_FROM: z.string().default("SHREE COLLECTION <no-reply@localhost>"),

    /** Product photo hosting. Optional until photo uploads are switched on. */
    CLOUDINARY_CLOUD_NAME: z.string().optional(),
    CLOUDINARY_API_KEY: z.string().optional(),
    CLOUDINARY_API_SECRET: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    // Report which variables are invalid without echoing their values.
    const problems = parsed.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${problems}`);
  }
  return parsed.data;
}

export const env = loadEnv();

/** True when all three Cloudinary settings are present (values are never exposed). */
export const cloudinaryConfigured = Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET);
