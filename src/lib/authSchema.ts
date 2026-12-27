import { z } from "zod";

export const newPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  // bcrypt ignores everything after 72 bytes
  .refine((value) => new TextEncoder().encode(value).length <= 72, "Password is too long");

// Plain strings only: an object here would be treated by Prisma as a search filter.
export const loginSchema = z.object({
  email: z.string().trim().min(1),
  password: z.string().min(1),
});

export const registerSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: newPasswordSchema,
  fullName: z.string().trim().max(100).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password"),
  newPassword: newPasswordSchema,
});
