import { describe, expect, it } from "vitest";
import {
  autoAssignCircuits,
  autoLayoutCircuits,
  suggestLightPositions,
  validateFloorData,
} from "./autolayout";
import { buildBom, bomTotalVnd, parsePriceCsv } from "./bom";
import { generateDxf } from "./dxf";
import { calculateCircuits, calculatePanels } from "./electrical";
import { buildDossierHtml } from "./pdf-dossier";
import {
  deviceCatalogItem,
  type DeviceElement,
  type FloorData,
  type RoomElement,
} from "./model";

function dev(partial: Partial<DeviceElement>): DeviceElement {
  const item = deviceCatalogItem(partial.deviceType ?? "socket");
  return {
    id: partial.id ?? "d1",
    kind: "device",
    deviceType: "socket",
    x: 0,
    y: 0,
    w: item.w,
    h: item.h,
    rotation: 0,
    label: item.label,
    powerW: item.powerW,
    voltageV: item.voltageV,
    powerFactor: item.powerFactor,
    mountingHeightMm: item.mountingHeightMm,
    circuitId: null,
    ...partial,
  };
}

const room: RoomElement = {
  id: "r1",
  kind: "room",
  x: 2000,
  y: 1500,
  w: 4000,
  h: 3000,
  name: "Phòng khách",
};

describe("gợi ý đèn theo diện tích và độ rọi", () => {
  it("phòng khách 12m² mục tiêu 200 lux cần 4 đèn 18W", () => {
    // Cần 12×200/(0.5×0.8)=6000 lm; mỗi đèn 18×90=1620 lm → ceil = 4.
    const positions = suggestLightPositions(room, []);
    expect(positions).toHaveLength(4);
    for (const p of positions) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(4000);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(3000);
    }
  });

  it("bỏ qua vị trí đã có đèn hiện hữu", () => {
    const existing = dev({
      id: "old-light",
      deviceType: "light-ceiling",
      x: 1000,
      y: 750,
    });
    const positions = suggestLightPositions(room, [existing]);
    expect(positions.length).toBeLessThan(4);
  });
});

describe("tự chia lộ và đi dây", () => {
  it("gán thiết bị vào lộ tự động và nối dây từ tủ", () => {
    const panel = dev({ id: "panel1", deviceType: "panel", label: "Tủ tổng", x: 5000, y: 5000 });
    const data: FloorData = {
      elements: [
        panel,
        dev({ id: "s1", deviceType: "socket", x: 1000, y: 1000 }),
        dev({ id: "s2", deviceType: "socket", x: 2000, y: 1000 }),
        dev({ id: "l1", deviceType: "light-ceiling", x: 1500, y: 2000 }),
      ],
    };
    const laid = autoLayoutCircuits(data);
    const circuits = laid.elements.filter((el) => el.kind === "circuit");
    expect(circuits.length).toBeGreaterThanOrEqual(1);
    const sockets = laid.elements.filter(
      (el) => el.kind === "device" && (el.id === "s1" || el.id === "s2"),
    );
    expect(sockets.every((s) => s.kind === "device" && s.circuitId !== null)).toBe(true);
    const wires = laid.elements.filter((el) => el.kind === "wire");
    expect(wires.length).toBeGreaterThanOrEqual(2);
    expect(wires.some((w) => w.kind === "wire" && w.fromDeviceId === "panel1")).toBe(true);

    const calcs = calculateCircuits(laid);
    expect(calcs.reduce((sum, c) => sum + c.loadW, 0)).toBe(2000 + 18);
  });

  it("tự chia không tạo lộ trùng khi chạy lại trên dữ liệu đã gán", () => {
    const panel = dev({ id: "panel1", deviceType: "panel", label: "Tủ tổng" });
    const once = autoAssignCircuits({ elements: [panel, dev({ id: "s1" })] });
    const twice = autoAssignCircuits(once);
    expect(twice.elements.filter((el) => el.kind === "circuit")).toHaveLength(
      once.elements.filter((el) => el.kind === "circuit").length,
    );
  });
});

describe("kiểm tra lỗi", () => {
  it("báo thiết bị chưa thuộc lộ và lộ chưa thuộc tủ", () => {
    const data: FloorData = {
      elements: [
        dev({ id: "orphan" }),
        {
          id: "c1",
          kind: "circuit",
          name: "Lộ lẻ",
          panelId: null,
          phase: "",
          breakerRatingA: null,
          hasRcd: false,
        },
      ],
    };
    const issues = validateFloorData(data);
    expect(issues.some((i) => i.message.includes("chưa thuộc lộ"))).toBe(true);
    expect(issues.some((i) => i.message.includes("chưa thuộc tủ"))).toBe(true);
  });
});

describe("bảng giá riêng và hồ sơ PDF", () => {
  it("parse CSV giá và áp dụng vào BOM", () => {
    const overrides = parsePriceCsv("device:socket;120000\ncable:1.5;15000\nbreaker;200000");
    expect(overrides.device?.socket).toBe(120000);
    expect(overrides.cable?.[1.5]).toBe(15000);
    expect(overrides.breakerPerRating).toBe(200000);

    const data: FloorData = { elements: [dev({ id: "s1" })] };
    const rows = buildBom(data, [], [], overrides);
    const socketRow = rows.find((r) => r.item.includes("Ổ cắm"));
    expect(socketRow?.unitPriceVnd).toBe(120000);
    expect(bomTotalVnd(rows)).toBe(120000);
  });

  it("hồ sơ PDF chứa khung tên, sơ đồ một sợi và bảng vật tư", () => {
    const data: FloorData = {
      elements: [
        dev({ id: "panel1", deviceType: "panel", label: "Tủ tổng" }),
        {
          id: "c1",
          kind: "circuit",
          name: "Lộ chiếu sáng",
          panelId: "panel1",
          phase: "A",
          breakerRatingA: null,
          hasRcd: true,
        },
        dev({ id: "l1", deviceType: "light-ceiling", circuitId: "c1" }),
      ],
    };
    const calcs = calculateCircuits(data);
    const panels = calculatePanels(data, calcs);
    const rows = buildBom(data, calcs, panels);
    const html = buildDossierHtml({
      projectName: "Căn hộ mẫu",
      floorName: "Tầng 1",
      userEmail: "ky.su@congty.vn",
      stamp: "11/12/2026",
      floorVersion: 3,
      planSvgHtml: "<svg></svg>",
      panels,
      calculations: calcs,
      bomRows: rows,
      totalVnd: bomTotalVnd(rows),
    });
    expect(html).toContain("Căn hộ mẫu");
    expect(html).toContain("Sơ đồ một sợi");
    expect(html).toContain("Lộ chiếu sáng");
    expect(html).toContain("Vật tư");
    expect(html).toContain("cần kỹ sư xác nhận");
  });

  it("DXF có đường kích thước và chữ số đo theo đoạn tường", () => {
    const dxf = generateDxf({
      elements: [
        {
          id: "w1",
          kind: "wall",
          thickness: 200,
          points: [
            { x: 0, y: 0 },
            { x: 3000, y: 0 },
          ],
        },
      ],
    });
    expect(dxf).toContain("\n1\n3000");
  });
});
