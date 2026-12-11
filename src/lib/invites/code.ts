import { randomBytes } from "node:crypto";

/** Bỏ các ký tự dễ nhầm khi đọc/đánh máy: I, O, 0, 1. */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_PATTERN = /^TKD-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;

export function generateInviteCode(bytes: Uint8Array = randomBytes(8)): string {
  let raw = "";
  for (let i = 0; i < 8; i += 1) {
    raw += ALPHABET[bytes[i % bytes.length] % ALPHABET.length];
  }
  return `TKD-${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

/** Chuẩn hóa để người dùng có thể nhập chữ thường, có/không có dấu cách. */
export function normalizeInviteCode(input: string): string {
  const cleaned = input
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "");
  if (!cleaned) return "";

  const body = cleaned.startsWith("TKD") ? cleaned.slice(3) : cleaned;
  if (body.length === 8) {
    return `TKD-${body.slice(0, 4)}-${body.slice(4)}`;
  }
  return `TKD-${body}`;
}

export function isValidInviteCodeFormat(input: string): boolean {
  return CODE_PATTERN.test(normalizeInviteCode(input));
}
