// Sign-up and login bodies, used by the web forms and the API.
import { z } from "zod";

export const Email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address"));

// Each %XX escape is one UTF-8 byte. Works in browsers and Node without extra type libraries.
const utf8Bytes = (s: string) => encodeURIComponent(s).replace(/%../g, "x").length;

// bcrypt ignores everything after 72 bytes, so longer passwords are refused rather than cut.
export const Password = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .refine((p) => utf8Bytes(p) <= 72, "Password is too long");

export const Credentials = z.object({ email: Email, password: Password });
export const LoginBody = z.object({
  email: Email,
  password: z.string().min(1, "Enter your password"),
});

export const ChangePasswordBody = z.object({
  current: z.string().min(1, "Enter your current password"),
  next: Password,
});
export const DeleteAccountBody = z.object({
  password: z.string().min(1, "Enter your password"),
});
export const ForgotBody = z.object({ email: Email });
export const ResetBody = z.object({
  token: z.string().min(1, "The reset link is incomplete"),
  password: Password,
});

export type Credentials = z.infer<typeof Credentials>;
export type User = { id: string; email: string; name: string | null };
