"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import {
  clearLoginFailures,
  getClientIp,
  getLockoutInfo,
  isAccountDisabled,
  recordLoginFailure,
} from "@/lib/auth/login-attempts";
import {
  ensureDemoAdminCredential,
  isDemoLoginEnabled,
} from "@/lib/auth/demo-admin";
import { createSignupTicket, deleteSignupTicket, releaseInvite, claimInvite } from "@/lib/invites/service";
import type { FormState } from "@/lib/forms";
import {
  fieldErrorsFrom,
  formString,
  loginSchema,
  registerSchema,
  safeRedirectPath,
} from "@/lib/validation";

function authErrorCode(error: unknown): string | null {
  if (typeof error === "object" && error !== null && "body" in error) {
    const body = (error as { body?: { code?: string } }).body;
    if (body && typeof body.code === "string") return body.code;
  }
  return null;
}

export async function registerAction(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  const raw = {
    name: formString(formData, "name"),
    email: formString(formData, "email"),
    password: formString(formData, "password"),
    confirmPassword: formString(formData, "confirmPassword"),
    inviteCode: formString(formData, "inviteCode"),
  };
  const keep = { name: raw.name, email: raw.email, inviteCode: raw.inviteCode };

  const parsed = registerSchema.safeParse(raw);

  if (!parsed.success) {
    return {
      status: "error",
      message: "Vui lòng kiểm tra lại thông tin đăng ký.",
      fieldErrors: fieldErrorsFrom(parsed.error),
      values: keep,
    };
  }

  const { name, email, password, inviteCode } = parsed.data;

  const invite = await claimInvite(inviteCode);
  if (!invite) {
    return {
      status: "error",
      message: "Mã mời không hợp lệ, đã hết hạn hoặc đã dùng hết lượt.",
      fieldErrors: { inviteCode: "Mã mời không dùng được." },
      values: keep,
    };
  }

  try {
    await createSignupTicket(email, invite.role);
    await auth.api.signUpEmail({
      body: { name, email, password },
      headers: await headers(),
    });
  } catch (error) {
    await deleteSignupTicket(email);
    await releaseInvite(invite.id);

    const code = authErrorCode(error);
    if (code === "USER_ALREADY_EXISTS") {
      return {
        status: "error",
        message: "Email này đã có tài khoản. Hãy đăng nhập hoặc dùng email khác.",
        fieldErrors: { email: "Email đã được sử dụng." },
        values: keep,
      };
    }

    console.error("[auth] register failed", error);
    return {
      status: "error",
      message: "Không thể tạo tài khoản lúc này. Vui lòng thử lại sau.",
      values: keep,
    };
  }

  redirect("/du-an");
}

export async function loginAction(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = loginSchema.safeParse({
    email: formString(formData, "email"),
    password: formString(formData, "password"),
    next: formString(formData, "next"),
  });
  const typedEmail = formString(formData, "email");

  if (!parsed.success) {
    return {
      status: "error",
      message: "Vui lòng kiểm tra lại thông tin đăng nhập.",
      fieldErrors: fieldErrorsFrom(parsed.error),
      values: { email: typedEmail },
    };
  }

  const { email, password, next } = parsed.data;
  const requestHeaders = await headers();
  const ip = getClientIp(requestHeaders);

  const lockout = await getLockoutInfo(email, ip);
  if (lockout.locked) {
    return {
      status: "error",
      message: lockout.ipBlocked
        ? `Địa chỉ mạng của bạn đang bị tạm chặn do đăng nhập sai nhiều lần. Vui lòng thử lại sau ${lockout.retryAfterMinutes} phút hoặc dùng mạng khác.`
        : `Tài khoản tạm khóa do đăng nhập sai nhiều lần. Vui lòng thử lại sau ${lockout.retryAfterMinutes} phút.`,
      values: { email },
    };
  }

  if (lockout.delaySeconds > 0) {
    return {
      status: "error",
      message: `Đăng nhập sai nhiều lần. Vui lòng chờ ${lockout.delaySeconds} giây rồi thử lại (hệ thống đang làm chậm các lần thử tiếp theo theo email).`,
      values: { email },
    };
  }

  if (await isAccountDisabled(email)) {
    return {
      status: "error",
      message: "Tài khoản này đã bị quản trị viên vô hiệu hoá. Liên hệ quản trị viên để được kích hoạt lại.",
      values: { email },
    };
  }

  try {
    await auth.api.signInEmail({
      body: { email, password },
      headers: requestHeaders,
    });
  } catch (error) {
    const state = await recordLoginFailure(email, ip);
    console.error("[auth] login failed", authErrorCode(error) ?? "unknown");

    if (state.locked) {
      return {
        status: "error",
        message: `Đăng nhập sai quá số lần cho phép. Tài khoản tạm khóa ${state.retryAfterMinutes} phút.`,
        values: { email },
      };
    }

    return {
      status: "error",
      message:
        `Email hoặc mật khẩu không đúng. Còn ${state.remainingAttempts} lần thử trước khi tạm khóa.` +
        (state.delaySeconds > 0
          ? ` Lần thử tiếp theo phải chờ ${state.delaySeconds} giây.`
          : ""),
      values: { email },
    };
  }

  await clearLoginFailures(email, ip);
  redirect(safeRedirectPath(next));
}

export async function logoutAction(): Promise<void> {
  await auth.api.signOut({ headers: await headers() });
  redirect("/dang-nhap");
}

/**
 * Đăng nhập một chạm vào tài khoản admin demo (chỉ môi trường học tập).
 * Chỉ chạy khi DEMO_ADMIN_ENABLED=1; mật khẩu được sinh ngẫu nhiên phía server
 * trong đúng request này nên không tồn tại trong code, git hay log.
 */
export async function demoAdminLoginAction(): Promise<void> {
  if (!isDemoLoginEnabled(process.env)) {
    redirect("/dang-nhap");
  }

  try {
    const credential = await ensureDemoAdminCredential();
    await auth.api.signInEmail({
      body: credential,
      headers: await headers(),
    });
  } catch (error) {
    console.error("[auth] demo login failed", authErrorCode(error) ?? "unknown");
    redirect("/dang-nhap");
  }

  redirect("/du-an");
}
