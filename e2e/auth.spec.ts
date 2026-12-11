import { test, expect, type Page } from "@playwright/test";

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.floor(Math.random() * 10_000)}`;
}

async function login(page: Page, email: string, password: string) {
  await page.goto("/dang-nhap");
  await page.getByLabel("Email công ty").fill(email);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await page.waitForURL("**/du-an");
}

async function logout(page: Page) {
  await page.getByRole("button", { name: "Đăng xuất" }).click();
  await page.waitForURL("**/dang-nhap");
}

test("khách chưa đăng nhập bị chuyển về trang đăng nhập", async ({ page }) => {
  await page.goto("/du-an");
  await expect(page).toHaveURL(/\/dang-nhap/);
  await expect(
    page.getByRole("heading", { name: "Chào mừng trở lại" }),
  ).toBeVisible();
});

test("đăng ký với mã mời sai bị chặn ở server", async ({ page }) => {
  await page.goto("/dang-ky");
  await page.getByLabel("Mã mời").fill("TKD-AAAA-AAAA");
  await page.getByLabel("Họ và tên").fill("Người Dùng Thử");
  await page.getByLabel("Email công ty").fill(`sai-ma-${uniqueSuffix()}@example.com`);
  await page.getByLabel("Mật khẩu", { exact: true }).fill("matkhau123");
  await page.getByLabel("Nhập lại mật khẩu").fill("matkhau123");
  await page.getByRole("button", { name: "Tạo tài khoản" }).click();

  await expect(page.getByRole("alert").filter({ hasText: "Mã mời" })).toContainText(
    "Mã mời không hợp lệ",
  );
  await expect(page).toHaveURL(/\/dang-ky/);
});

test("nút đăng nhập admin demo chỉ hiện khi bật DEMO_ADMIN_ENABLED", async ({ page }) => {
  const enabled = ["1", "true", "yes"].includes(
    (process.env.DEMO_ADMIN_ENABLED ?? "").trim().toLowerCase(),
  );

  await page.goto("/dang-nhap");
  const demoButton = page.getByRole("button", { name: "Đăng nhập admin demo" });

  if (!enabled) {
    await expect(demoButton).toHaveCount(0);
    return;
  }

  await expect(demoButton).toBeVisible();
  await demoButton.click();
  await page.waitForURL("**/du-an");
  await expect(page.getByText("Toàn quyền")).toBeVisible();

  await page.goto("/quan-tri");
  await expect(
    page.getByRole("heading", { name: "Người dùng & mã mời" }),
  ).toBeVisible();

  await logout(page);
});

test.describe("luồng quản trị", () => {
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;

  test.skip(
    !adminEmail || !adminPassword,
    "Cần ADMIN_EMAIL và ADMIN_PASSWORD trong .env.local để chạy luồng quản trị.",
  );

  test("admin tạo dự án, cấp mã mời; thành viên mới đăng ký và xem dự án", async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    const projectName = `Dự án kiểm thử ${suffix}`;
    const memberEmail = `e2e-${suffix}@example.com`;
    const memberName = "Kỹ Sư Kiểm Thử";

    await login(page, adminEmail!, adminPassword!);

    await page.getByText("Tạo dự án mới", { exact: true }).click();
    await page.getByLabel("Tên dự án").fill(projectName);
    await page.getByLabel("Loại công trình").selectOption("office");
    await page.getByLabel("Mô tả (không bắt buộc)").fill("Dự án tạo bởi kiểm thử tự động.");
    await page.getByRole("button", { name: "Tạo dự án", exact: true }).click();

    await expect(
      page.getByRole("heading", { name: projectName }),
    ).toBeVisible();
    const projectUrl = page.url();

    await page.goto("/quan-tri");
    await page.getByRole("button", { name: "Tạo mã mời" }).click();
    const codeLocator = page.getByTestId("invite-code");
    await expect(codeLocator).toBeVisible();
    const inviteCode = (await codeLocator.textContent())?.trim();
    expect(inviteCode).toBeTruthy();

    await logout(page);
    await page.goto("/dang-ky");
    await page.getByLabel("Mã mời").fill(inviteCode!);
    await page.getByLabel("Họ và tên").fill(memberName);
    await page.getByLabel("Email công ty").fill(memberEmail);
    await page.getByLabel("Mật khẩu", { exact: true }).fill("matkhau123");
    await page.getByLabel("Nhập lại mật khẩu").fill("matkhau123");
    await page.getByRole("button", { name: "Tạo tài khoản" }).click();

    await page.waitForURL("**/du-an");
    await expect(page.getByText(projectName)).toBeVisible();

    await logout(page);

    // Quản trị viên dọn dự án kiểm thử.
    await login(page, adminEmail!, adminPassword!);
    await page.goto(projectUrl);
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Xóa dự án" }).click();
    await page.waitForURL("**/du-an");
    await expect(page.getByText(projectName)).toHaveCount(0);
  });
});
