import type { FieldErrors } from "@/lib/validation";

export type FormState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: FieldErrors;
  /** Giá trị cần giữ lại trong form sau khi server trả lỗi (không gồm mật khẩu). */
  values?: Record<string, string>;
  /** Mã mời vừa tạo, chỉ trả về một lần cho quản trị viên. */
  inviteCode?: string;
};

export const initialFormState: FormState = { status: "idle" };
