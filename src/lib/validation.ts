import { z } from "zod";
import { ROLES } from "@/lib/rbac";
import { PROJECT_CATEGORY_VALUES } from "@/lib/projects/categories";

/** Đọc giá trị text từ FormData, trả về chuỗi rỗng nếu thiếu. */
export function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

const email = z
  .string({ error: "Vui lòng nhập email." })
  .trim()
  .min(1, "Vui lòng nhập email.")
  .max(254, "Email quá dài.")
  .email("Email không hợp lệ.")
  .transform((value) => value.toLowerCase());

const password = z
  .string({ error: "Vui lòng nhập mật khẩu." })
  .min(8, "Mật khẩu tối thiểu 8 ký tự.")
  .max(128, "Mật khẩu tối đa 128 ký tự.")
  .refine(
    (value) => /[A-Za-zÀ-ỹ]/.test(value) && /\d/.test(value),
    "Mật khẩu cần có ít nhất 1 chữ cái và 1 chữ số.",
  );

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Vui lòng nhập mật khẩu.").max(128, "Mật khẩu quá dài."),
  next: z.string().max(2048).optional().default(""),
});

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Họ tên tối thiểu 2 ký tự.")
      .max(80, "Họ tên tối đa 80 ký tự."),
    email,
    password,
    confirmPassword: z.string().min(1, "Vui lòng nhập lại mật khẩu."),
    inviteCode: z
      .string()
      .trim()
      .min(1, "Vui lòng nhập mã mời.")
      .max(32, "Mã mời không hợp lệ."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Mật khẩu nhập lại không khớp.",
  });

export const projectNameSchema = z
  .string()
  .trim()
  .min(2, "Tên dự án tối thiểu 2 ký tự.")
  .max(120, "Tên dự án tối đa 120 ký tự.");

export const createProjectSchema = z.object({
  name: projectNameSchema,
  category: z.enum(PROJECT_CATEGORY_VALUES),
  description: z
    .string()
    .trim()
    .max(500, "Mô tả tối đa 500 ký tự.")
    .optional()
    .default(""),
});

export const inviteRoleSchema = z.enum(ROLES);

export const createInviteSchema = z.object({
  role: inviteRoleSchema,
  note: z.string().trim().max(200, "Ghi chú tối đa 200 ký tự.").optional().default(""),
  maxUses: z.coerce
    .number()
    .int("Số lần dùng phải là số nguyên.")
    .min(1, "Số lần dùng tối thiểu là 1.")
    .max(100, "Số lần dùng tối đa là 100."),
  expiresInDays: z
    .union([z.literal(""), z.coerce.number().int().min(1).max(365)])
    .optional()
    .default(""),
});

export const updateRoleSchema = z.object({
  userId: z.string().min(1),
  role: inviteRoleSchema,
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type CreateProjectInput = z.infer<typeof createProjectSchema>;

export type FieldErrors = Record<string, string>;

export function fieldErrorsFrom(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !errors[key]) {
      errors[key] = issue.message;
    }
  }
  return errors;
}

/** Chỉ cho phép chuyển hướng trong cùng ứng dụng. */
export function safeRedirectPath(value: string | null | undefined): string {
  if (!value) return "/du-an";
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return "/du-an";
  }
  if (value.startsWith("/dang-nhap") || value.startsWith("/dang-ky")) {
    return "/du-an";
  }
  return value;
}
