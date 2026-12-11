import { test, expect, type Page } from "@playwright/test";

const demoEnabled = ["1", "true", "yes"].includes(
  (process.env.DEMO_ADMIN_ENABLED ?? "").trim().toLowerCase(),
);

test.skip(!demoEnabled, "Cần DEMO_ADMIN_ENABLED=1 trong .env.local để chạy kiểm thử bảo mật tài khoản.");

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.floor(Math.random() * 10_000)}`;
}

async function loginDemo(page: Page) {
  await page.goto("/dang-nhap");
  await page.getByRole("button", { name: "Đăng nhập admin demo" }).click();
  await page.waitForURL("**/du-an");
}

async function logout(page: Page) {
  await page.getByRole("button", { name: "Đăng xuất" }).click();
  await page.waitForURL("**/dang-nhap");
}

async function loginWith(page: Page, email: string, password: string) {
  await page.goto("/dang-nhap");
  await page.getByLabel("Email công ty").fill(email);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
}

test("quyền sở hữu dự án và quản trị tài khoản (đặt lại mật khẩu, vô hiệu hoá)", async ({
  page,
}) => {
  const suffix = uniqueSuffix();
  const projectName = `Dự án bảo mật ${suffix}`;
  const engineerEmail = `engineer-${suffix}@example.com`;
  const engineerPassword = "matkhau123";
  const resetPassword = "doimatkhau456";

  // Admin demo tạo dự án thuộc về mình.
  await loginDemo(page);
  await page.getByText("Tạo dự án mới", { exact: true }).click();
  await page.getByLabel("Tên dự án").fill(projectName);
  await page.getByRole("button", { name: "Tạo dự án", exact: true }).click();
  await page.getByRole("heading", { name: projectName }).waitFor();
  const projectUrl = page.url();

  // Cấp mã mời kỹ sư và đăng ký tài khoản kỹ sư.
  await page.goto("/quan-tri");
  await page.getByLabel("Vai trò khi đăng ký").selectOption("engineer");
  await page.getByRole("button", { name: "Tạo mã mời" }).click();
  const codeLocator = page.getByTestId("invite-code");
  await expect(codeLocator).toBeVisible();
  const inviteCode = (await codeLocator.textContent())?.trim();
  expect(inviteCode).toBeTruthy();

  await logout(page);
  await page.goto("/dang-ky");
  await page.getByLabel("Mã mời").fill(inviteCode!);
  await page.getByLabel("Họ và tên").fill("Kỹ Sư Bảo Mật");
  await page.getByLabel("Email công ty").fill(engineerEmail);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(engineerPassword);
  await page.getByLabel("Nhập lại mật khẩu").fill(engineerPassword);
  await page.getByRole("button", { name: "Tạo tài khoản" }).click();
  await page.waitForURL("**/du-an");

  // Kỹ sư thấy dự án của admin demo, nhân bản được, nhưng không đổi tên được (không phải chủ).
  await expect(page.getByText(projectName)).toBeVisible();
  await page.goto(projectUrl);
  await expect(page.getByText("Đổi tên dự án")).toHaveCount(0);
  await page.getByRole("button", { name: "Nhân bản dự án" }).click();
  await page.getByRole("heading", { name: `${projectName} (bản sao)` }).waitFor();
  await logout(page);

  // Admin đặt lại mật khẩu cho kỹ sư: mật khẩu cũ bị thu hồi, mật khẩu mới dùng được.
  await loginDemo(page);
  await page.goto("/quan-tri");
  const engineerRow = page.locator("tr").filter({ hasText: engineerEmail });
  await engineerRow.getByPlaceholder("Mật khẩu mới").fill(resetPassword);
  await engineerRow.getByRole("button", { name: "Đặt lại mật khẩu" }).click();
  await expect(engineerRow.getByText("Đã đặt lại mật khẩu")).toBeVisible();
  await logout(page);

  await loginWith(page, engineerEmail, engineerPassword);
  await expect(page.getByRole("alert").filter({ hasText: "không đúng" })).toBeVisible();
  await loginWith(page, engineerEmail, resetPassword);
  await page.waitForURL("**/du-an");
  await logout(page);

  // Admin vô hiệu hoá: đăng nhập bị chặn với thông báo rõ ràng; kích hoạt lại thì vào được.
  await loginDemo(page);
  await page.goto("/quan-tri");
  const rowAgain = page.locator("tr").filter({ hasText: engineerEmail });
  page.once("dialog", (dialog) => dialog.accept());
  await rowAgain.getByRole("button", { name: "Vô hiệu hoá" }).click();
  await expect(rowAgain.getByText("Đã vô hiệu hoá")).toBeVisible();
  await logout(page);

  await loginWith(page, engineerEmail, resetPassword);
  await expect(page.getByRole("alert").filter({ hasText: "vô hiệu hoá" })).toBeVisible();
  await expect(page).toHaveURL(/\/dang-nhap/);

  // Kích hoạt lại: đăng nhập được bình thường.
  await loginDemo(page);
  await page.goto("/quan-tri");
  const rowFinal = page.locator("tr").filter({ hasText: engineerEmail });
  await rowFinal.getByRole("button", { name: "Kích hoạt lại" }).click();
  await expect(rowFinal.getByText("Đã vô hiệu hoá")).toHaveCount(0);
  await logout(page);

  await loginWith(page, engineerEmail, resetPassword);
  await page.waitForURL("**/du-an");
});
