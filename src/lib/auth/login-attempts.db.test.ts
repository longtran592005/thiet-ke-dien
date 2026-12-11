import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@/lib/db";
import { loginAttempts } from "@/lib/db/schema";
import {
  getLockoutInfo,
  recordLoginFailure,
  unlockLoginForEmail,
} from "./login-attempts";

let dbAvailable = false;

beforeAll(async () => {
  try {
    await getDb().execute(sql`select 1`);
    dbAvailable = true;
  } catch {
    dbAvailable = false;
  }
});

async function cleanup(email: string, ip: string) {
  if (!dbAvailable) return;
  const db = getDb();
  await db.delete(loginAttempts).where(eq(loginAttempts.email, email));
  await db
    .delete(loginAttempts)
    .where(and(eq(loginAttempts.email, "*"), eq(loginAttempts.ip, ip)));
}

describe("khoá đăng nhập theo email + IP (DB thật)", () => {
  it("khoá cặp email+IP sau 5 lần; IP khác chỉ bị làm chậm dần theo email", async () => {
    if (!dbAvailable) return;
    const email = `locktest-${Date.now()}@example.com`;
    const ip = "203.0.113.10";
    try {
      let info = await recordLoginFailure(email, ip);
      for (let i = 0; i < 4; i += 1) info = await recordLoginFailure(email, ip);
      expect(info.locked).toBe(true);
      expect(info.remainingAttempts).toBe(0);

      const sameIp = await getLockoutInfo(email, ip);
      expect(sameIp.locked).toBe(true);

      const otherIp = await getLockoutInfo(email, "203.0.113.99");
      expect(otherIp.locked).toBe(false);
      expect(otherIp.delaySeconds).toBeGreaterThan(0);
    } finally {
      await cleanup(email, ip);
      await cleanup(email, "203.0.113.99");
    }
  });

  it("chặn IP sau 20 lần sai trên nhiều email khác nhau", async () => {
    if (!dbAvailable) return;
    const ip = "203.0.113.11";
    const emails = Array.from({ length: 20 }, (_, i) => `ipagg-${Date.now()}-${i}@example.com`);
    try {
      let info = await recordLoginFailure(emails[0], ip);
      for (const email of emails.slice(1)) {
        info = await recordLoginFailure(email, ip);
      }
      expect(info.ipBlocked).toBe(true);

      const freshEmailInfo = await getLockoutInfo("chua-dung@example.com", ip);
      expect(freshEmailInfo.ipBlocked).toBe(true);
      expect(freshEmailInfo.locked).toBe(true);
    } finally {
      for (const email of emails) await cleanup(email, ip);
    }
  });

  it("admin mở khoá thì hết khoá và hết làm chậm", async () => {
    if (!dbAvailable) return;
    const email = `unlock-${Date.now()}@example.com`;
    const ip = "203.0.113.12";
    try {
      for (let i = 0; i < 5; i += 1) await recordLoginFailure(email, ip);
      expect((await getLockoutInfo(email, ip)).locked).toBe(true);

      await unlockLoginForEmail(email);
      const after = await getLockoutInfo(email, ip);
      expect(after.locked).toBe(false);
      expect(after.delaySeconds).toBe(0);
      expect(after.remainingAttempts).toBe(5);
    } finally {
      await cleanup(email, ip);
    }
  });
});

afterAll(async () => {
  if (!dbAvailable) return;
  const db = getDb();
  await db.delete(loginAttempts).where(eq(loginAttempts.email, "*"));
});
