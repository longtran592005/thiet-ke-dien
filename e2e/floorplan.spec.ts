import { test, expect, type Page } from "@playwright/test";

const demoEnabled = ["1", "true", "yes"].includes(
  (process.env.DEMO_ADMIN_ENABLED ?? "").trim().toLowerCase(),
);

async function worldClick(page: Page, worldX: number, worldY: number) {
  const canvas = page.getByTestId("floorplan-canvas");
  await canvas.scrollIntoViewIfNeeded();
  await expect
    .poll(async () => Number((await canvas.getAttribute("data-scale")) ?? "0"))
    .toBeGreaterThan(0);
  const box = await canvas.boundingBox();
  if (!box) throw new Error("Không lấy được khung canvas");
  const scale = Number(await canvas.getAttribute("data-scale"));
  const tx = Number(await canvas.getAttribute("data-tx"));
  const ty = Number(await canvas.getAttribute("data-ty"));
  await page.mouse.click(box.x + worldX * scale + tx, box.y + worldY * scale + ty);
}

test.skip(!demoEnabled, "Cần DEMO_ADMIN_ENABLED=1 trong .env.local để chạy kiểm thử trình vẽ.");

test.use({ viewport: { width: 1440, height: 900 } });

test("vẽ tường, đặt thiết bị và tự lưu bản vẽ", async ({ page }) => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10_000)}`;
  const projectName = `Dự án mặt bằng ${suffix}`;

  await page.goto("/dang-nhap");
  await page.getByRole("button", { name: "Đăng nhập admin demo" }).click();
  await page.waitForURL("**/du-an");

  await page.getByText("Tạo dự án mới", { exact: true }).click();
  await page.getByLabel("Tên dự án").fill(projectName);
  await page.getByRole("button", { name: "Tạo dự án", exact: true }).click();
  await page.getByRole("heading", { name: projectName }).waitFor();

  await page.getByLabel("Tên tầng").fill("Tầng 1 — kiểm thử");
  await page.getByLabel("Cao độ (số tầng)").fill("1");
  await page.getByRole("button", { name: "Tạo tầng" }).click();
  await page.waitForURL("**floor=*");
  await expect(page.getByTestId("floorplan-canvas")).toBeVisible();
  await page.waitForTimeout(700);

  await page.getByRole("button", { name: /Vẽ tường/ }).click();
  await worldClick(page, 0, 0);
  await worldClick(page, 3000, 0);
  await worldClick(page, 3000, 2000);
  await page.keyboard.press("Enter");

  await page.getByRole("button", { name: /Ổ cắm/ }).click();
  await worldClick(page, 1000, 1000);
  await worldClick(page, 2000, 1000);

  // Tạo lộ và gán cả hai ổ cắm vào lộ (tải tự tính từ thiết bị).
  await page.getByRole("button", { name: /Thêm lộ mới/ }).click();
  await page.getByRole("button", { name: /Chọn\/di chuyển/ }).click();
  await worldClick(page, 2000, 1000);
  await page.getByLabel("Thuộc lộ").selectOption({ label: "Lộ 1" });
  await worldClick(page, 1000, 1000);
  await page.getByLabel("Thuộc lộ").selectOption({ label: "Lộ 1" });

  await page.getByRole("button", { name: /Vẽ dây theo lộ/ }).click();
  await worldClick(page, 1000, 1000);
  await worldClick(page, 2000, 1000);

  // Phòng chữ nhật một thao tác + vẽ tường bằng cách gõ chiều dài đoạn.
  await page.getByRole("button", { name: /Phòng chữ nhật/ }).click();
  await worldClick(page, 4000, 3000);
  await worldClick(page, 7000, 5000);
  await expect(
    page.locator('[data-testid="floorplan-canvas"] text').filter({ hasText: "6.0 m²" }).first(),
  ).toBeVisible();

  await page.getByRole("button", { name: /Vẽ tường/ }).click();
  await worldClick(page, 5000, 5000);
  await page.keyboard.type("2000");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");

  await expect(page.getByText(/Đã lưu v/)).toBeVisible({ timeout: 20_000 });

  const panel = page.getByTestId("electrical-panel");
  await expect(panel.getByText(/Lộ 1/).first()).toBeVisible();
  await expect(panel.getByText(/16 A/).first()).toBeVisible();
  await expect(panel.getByText(/2\.000/).first()).toBeVisible();

  await page.reload();
  await expect(
    page.locator('[data-testid="floorplan-canvas"] text').filter({ hasText: "3000" }).first(),
  ).toBeVisible();
  await expect(page.getByText(/8 đối tượng/)).toBeVisible();
  await expect(page.getByTestId("electrical-panel").getByText(/Lộ 1/).first()).toBeVisible();

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /Xuất DXF/ }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.dxf$/);
  const downloadPath = await download.path();
  expect(downloadPath).toBeTruthy();
  const { readFileSync } = await import("node:fs");
  const dxfContent = readFileSync(downloadPath!, "utf8");
  expect(dxfContent).toContain("AC1009");
  expect(dxfContent).toContain("THIETBI_CHUNG");

  const sampleDxf = [
    "0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n4\n0\nENDSEC",
    [
      "0\nSECTION\n2\nENTITIES",
      "0\nLINE\n8\nTUONG\n10\n0\n20\n0\n11\n1000\n21\n0",
      "0\nCIRCLE\n8\nDEN\n10\n500\n20\n500\n40\n150",
      "0\nENDSEC\n0\nEOF",
    ].join("\n"),
  ].join("\n");
  await page.getByTestId("import-dxf-input").setInputFiles({
    name: "mau.dxf",
    mimeType: "application/dxf",
    buffer: Buffer.from(sampleDxf, "utf8"),
  });
  await expect(page.getByText(/Đã nhập DXF/)).toBeVisible({ timeout: 15_000 });

  await page.getByTestId("import-image-input").setInputFiles({
    name: "mat-bang-1x1.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await expect(page.getByText(/Đã nhập ảnh nền/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/Đã lưu v/)).toBeVisible({ timeout: 20_000 });

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Xóa dự án" }).click();
  await page.waitForURL("**/du-an");
  await expect(page.getByText(projectName)).toHaveCount(0);
});

test("tạo dự án mẫu căn hộ và đi điện có sẵn", async ({ page }) => {
  await page.goto("/dang-nhap");
  await page.getByRole("button", { name: "Đăng nhập admin demo" }).click();
  await page.waitForURL("**/du-an");

  await page.getByRole("button", { name: "Tạo dự án mẫu" }).first().click();
  await page.getByRole("heading", { name: "Căn hộ 2 phòng ngủ (mẫu)" }).waitFor();
  await expect(page.getByTestId("floorplan-canvas")).toBeVisible();
  await expect(
    page.getByTestId("electrical-panel").getByText(/Lộ chiếu sáng/).first(),
  ).toBeVisible();
  await expect(
    page.locator('[data-testid="floorplan-canvas"] text').filter({ hasText: "Phòng khách" }).first(),
  ).toBeVisible();

  await page.getByRole("button", { name: /Tự chia lộ/ }).click();
  await expect(page.getByText(/Kiểm tra lỗi/).first()).toBeVisible();

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Xóa dự án" }).click();
  await page.waitForURL("**/du-an");
});

test("kịch bản căn hộ: thêm ổ cắm, gán lộ, nối dây, xuất DXF và Excel", async ({ page }) => {
  const startedAt = Date.now();
  await page.goto("/dang-nhap");
  await page.getByRole("button", { name: "Đăng nhập admin demo" }).click();
  await page.waitForURL("**/du-an");

  await page.getByRole("button", { name: "Tạo dự án mẫu" }).first().click();
  await page.getByRole("heading", { name: "Căn hộ 2 phòng ngủ (mẫu)" }).waitFor();
  await page.getByTestId("floorplan-canvas").waitFor();
  await page.waitForTimeout(700);

  // Thêm ổ cắm phòng ngủ 1, gán vào lộ ổ cắm có sẵn.
  await page.getByRole("button", { name: /Ổ cắm/ }).click();
  await worldClick(page, 2000, 3500);
  await page.getByLabel("Thuộc lộ").selectOption({ label: "Lộ ổ cắm" });

  // Nối dây từ tủ tổng tới ổ cắm mới.
  await page.getByRole("button", { name: /Vẽ dây theo lộ/ }).click();
  await worldClick(page, 8500, 7000);
  await worldClick(page, 2000, 3500);

  const panel = page.getByTestId("electrical-panel");
  await expect(panel.getByText(/4\.150/).first()).toBeVisible({ timeout: 20_000 });

  const dxfPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /Xuất DXF/ }).click();
  const dxfDownload = await dxfPromise;
  expect(dxfDownload.suggestedFilename()).toMatch(/\.dxf$/);

  const excelPromise = page.waitForEvent("download");
  await panel.getByRole("button", { name: /Xuất Excel/ }).click();
  const excelDownload = await excelPromise;
  expect(excelDownload.suggestedFilename()).toMatch(/\.xlsx$/);
  const excelPath = await excelDownload.path();
  const { readFileSync } = await import("node:fs");
  expect(readFileSync(excelPath!)[0]).toBe(0x50);

  console.log(`[scenario] Hoan thanh can ho mau trong ${Math.round((Date.now() - startedAt) / 1000)}s (muc tieu 30 phut)`);
  expect(Date.now() - startedAt).toBeLessThan(30 * 60 * 1000);

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Xóa dự án" }).click();
  await page.waitForURL("**/du-an");
});
