import { describe, expect, it } from "vitest";
import { escapeDxfText, generateDxf, slugifyDxfFileName } from "./dxf";
import type { FloorData } from "./model";

const SAMPLE: FloorData = {
  elements: [
    {
      id: "w1",
      kind: "wall",
      thickness: 200,
      points: [
        { x: 0, y: 0 },
        { x: 3000, y: 0 },
        { x: 3000, y: 2000 },
      ],
    },
    {
      id: "d1",
      kind: "door",
      x: 1200,
      y: 0,
      width: 900,
      angle: 0,
      hostWallId: "w1",
    },
    {
      id: "win1",
      kind: "window",
      x: 3000,
      y: 1000,
      width: 1400,
      angle: 90,
      hostWallId: "w1",
    },
    {
      id: "dev1",
      kind: "device",
      deviceType: "socket",
      x: 1000,
      y: 600,
      w: 120,
      h: 120,
      rotation: 0,
      label: "Ổ cắm chiếu sáng",
      powerW: 1000,
      voltageV: 220,
      powerFactor: 0.85,
      mountingHeightMm: 300,
      circuitId: null,
    },
    {
      id: "wire1",
      kind: "wire",
      points: [
        { x: 1000, y: 600 },
        { x: 1000, y: 2000 },
      ],
      circuit: "Lộ 1 — phòng khách",
      phase: "A",
      loadW: 0,
      circuitId: null,
      fromDeviceId: null,
      toDeviceId: null,
      routeHeightMm: 2600,
    },
  ],
};

describe("xuất DXF", () => {
  it("sinh cấu trúc AC1009 với HEADER $INSUNITS theo mm", () => {
    const dxf = generateDxf(SAMPLE, { projectName: "Chung cư Riverside", floorName: "Tầng 1" });
    expect(dxf).toContain("AC1009");
    expect(dxf).toContain("$INSUNITS");
    expect(dxf.trimEnd().endsWith("EOF")).toBe(true);
  });

  it("có các layer TUONG/CUA_DI/CUA_SO/THETBI/DAY_DIEN/GHI_CHU", () => {
    const dxf = generateDxf(SAMPLE);
    for (const layer of ["TUONG", "CUA_DI", "CUA_SO", "THETBI", "DAY_DIEN", "GHI_CHU"]) {
      expect(dxf).toContain(layer);
    }
  });

  it("mỗi đoạn tường sinh hình chữ nhật 4 LINE trên layer TUONG", () => {
    const dxf = generateDxf(SAMPLE);
    const wallLines = dxf.split("\n").filter((line) => line === "TUONG").length;
    // 2 đoạn tường x 4 cạnh = 8 LINE mang layer TUONG (chưa kể header bảng layer)
    expect(wallLines).toBeGreaterThanOrEqual(8);
    expect(dxf).toContain("3000");
  });

  it("thiết bị dùng INSERT block THIETBI_CHUNG và cửa có ARC", () => {
    const dxf = generateDxf(SAMPLE);
    expect(dxf).toContain("BLOCKS");
    expect(dxf).toContain("THIETBI_CHUNG");
    expect(dxf).toContain("INSERT");
    expect(dxf).toContain("ARC");
  });

  it("mã hoá tiếng Việt dạng \\U+XXXX để AutoCAD hiển thị đúng dấu", () => {
    const dxf = generateDxf(SAMPLE);
    expect(dxf).toContain("\\U+1ED4"); // Ổ
    expect(dxf).toContain("\\U+2014"); // —
    expect(dxf).not.toContain("Ổ cắm");
    expect(escapeDxfText("Đèn")).toBe("\\U+0110\\U+00E8n");
  });

  it("tên file dxf bỏ dấu và hợp lệ", () => {
    expect(slugifyDxfFileName("Mặt bằng — Tầng 1!")).toBe("mat-bang-tang-1.dxf");
    expect(slugifyDxfFileName("")).toBe("mat-bang.dxf");
  });
});
