import { describe, expect, it } from "vitest";
import { buildBom, bomTotalVnd } from "./bom";
import {
  calculateCircuit,
  calculateCircuits,
  calculatePanels,
  currentFromPower,
  phaseBalance,
  selectBreaker,
  selectCable,
  selectRcd,
  voltageDropPercent,
} from "./electrical";
import {
  migrateFloorData,
  wireLengthMm,
  type CircuitElement,
  type DeviceElement,
  type FloorData,
  type WireElement,
} from "./model";
import { buildBomXlsx } from "./xlsx";

function circuit(partial: Partial<CircuitElement> = {}): CircuitElement {
  return {
    id: "c1",
    kind: "circuit",
    name: "Lộ 1",
    panelId: "panel-1",
    phase: "",
    breakerRatingA: null,
    hasRcd: false,
    ...partial,
  };
}

function device(partial: Partial<DeviceElement> = {}): DeviceElement {
  return {
    id: "d1",
    kind: "device",
    deviceType: "socket",
    x: 0,
    y: 0,
    w: 120,
    h: 120,
    rotation: 0,
    label: "Ổ cắm",
    powerW: 1000,
    voltageV: 220,
    powerFactor: 0.85,
    mountingHeightMm: 300,
    circuitId: "c1",
    ...partial,
  };
}

function panelDevice(partial: Partial<DeviceElement> = {}): DeviceElement {
  return device({
    id: "panel-1",
    deviceType: "panel",
    label: "Tủ tổng",
    powerW: 0,
    voltageV: 380,
    powerFactor: 1,
    mountingHeightMm: 1500,
    circuitId: null,
    demandFactor: 0.8,
    parentPanelId: null,
    ...partial,
  });
}

function wire(partial: Partial<WireElement> = {}): WireElement {
  return {
    id: "wire-1",
    kind: "wire",
    points: [
      { x: 0, y: 0 },
      { x: 1000, y: 0 },
    ],
    circuit: "",
    phase: "",
    loadW: 0,
    circuitId: "c1",
    fromDeviceId: "d1",
    toDeviceId: "d2",
    routeHeightMm: 2600,
    ...partial,
  };
}

describe("công thức dòng điện và chọn thiết bị bảo vệ", () => {
  it("một pha: I = P/(U·cosφ)", () => {
    expect(currentFromPower(2200, "")).toBeCloseTo(2200 / (220 * 0.85), 6);
  });

  it("ba pha chia √3·380·cosφ", () => {
    expect(currentFromPower(10000, "3P")).toBeCloseTo(10000 / (Math.sqrt(3) * 380 * 0.85), 6);
  });

  it("chọn aptomat/RCD/dây tiêu chuẩn nhỏ nhất đủ dòng", () => {
    expect(selectBreaker(5.4)).toBe(6);
    expect(selectBreaker(16.1)).toBe(20);
    expect(selectBreaker(9999)).toBeNull();
    expect(selectRcd(20)).toBe(25);
    expect(selectRcd(0)).toBeNull();
    expect(selectCable(6)?.sizeMm2).toBe(1.5);
    expect(selectCable(9999)).toBeNull();
  });

  it("sụt áp một pha: ΔU = 2ρLI/S", () => {
    const expected = ((2 * 0.01724 * 20 * 10) / 2.5 / 220) * 100;
    expect(voltageDropPercent(10, 20, 2.5, "")).toBeCloseTo(expected, 6);
  });
});

describe("tính theo lộ từ thiết bị", () => {
  it("tổng công suất và dòng từ hai ổ cắm 1000W", () => {
    const data: FloorData = {
      elements: [
        panelDevice(),
        circuit(),
        device({ id: "d1" }),
        device({ id: "d2", x: 1000 }),
        wire(),
      ],
    };
    const calc = calculateCircuit(data.elements[1] as CircuitElement, data);
    expect(calc.loadW).toBe(2000);
    expect(calc.currentA).toBeCloseTo(2 * (1000 / (220 * 0.85)), 6);
    expect(calc.breakerA).toBe(16);
    expect(calc.cableMm2).toBe(1.5);
    // Dài dây: 1000mm mặt bằng + lên/xuống tường 2×(2600−300) = 5600mm.
    expect(calc.lengthM).toBeCloseTo(5.6, 6);
    expect(calc.warnings).toEqual([]);
  });

  it("chiều dài dây cộng đoạn lên/xuống tường theo độ cao lắp", () => {
    const elements = [device({ id: "d1" }), device({ id: "d2", x: 1000 }), wire()];
    expect(wireLengthMm(wire(), elements)).toBe(5600);
  });

  it("lộ chưa có thiết bị thì cảnh báo; tải cũ nhập tay chỉ là dự phòng", () => {
    const empty = calculateCircuit(circuit(), { elements: [panelDevice(), circuit()] });
    expect(empty.loadW).toBe(0);
    expect(empty.warnings.join(" ")).toContain("chưa có thiết bị");

    const legacy = calculateCircuit(circuit({ legacyLoadW: 2200 }), {
      elements: [panelDevice(), circuit({ legacyLoadW: 2200 })],
    });
    expect(legacy.usesLegacyLoad).toBe(true);
    expect(legacy.loadW).toBe(2200);
    expect(legacy.warnings.join(" ")).toContain("tải nhập tay từ bản vẽ cũ");
  });

  it("aptomat đặt tay nhỏ hơn dòng tính thì cảnh báo", () => {
    const c = circuit({ breakerRatingA: 6 });
    const data: FloorData = { elements: [panelDevice(), c, device({ powerW: 2000 })] };
    const calc = calculateCircuit(c, data);
    expect(calc.breakerIsOverride).toBe(true);
    expect(calc.warnings.join(" ")).toContain("nhỏ hơn dòng tính");
  });

  it("tủ điện áp hệ số đồng thời và chọn aptomat tổng", () => {
    const c = circuit();
    const data: FloorData = {
      elements: [panelDevice(), c, device({ id: "d1" }), device({ id: "d2", x: 1000 })],
    };
    const calcs = calculateCircuits(data);
    const panels = calculatePanels(data, calcs);
    expect(panels).toHaveLength(1);
    expect(panels[0].demandFactor).toBe(0.8);
    expect(panels[0].loadW).toBeCloseTo(1600, 6);
    expect(panels[0].mainBreakerA).toBe(10);
  });
});

describe("cân bằng pha và chuyển đổi dữ liệu cũ", () => {
  it("chia tải 3P đều cho ba pha, tính độ lệch", () => {
    const mk = (id: string, phase: CircuitElement["phase"], watts: number) => {
      const c = circuit({ id, phase, panelId: "panel-1" });
      const data: FloorData = {
        elements: [panelDevice(), c, device({ id: `${id}-dev`, circuitId: id, powerW: watts })],
      };
      return calculateCircuit(c, data);
    };
    const balance = phaseBalance([mk("ca", "A", 3000), mk("cb", "B", 1000), mk("cc", "3P", 3000)]);
    expect(balance.perPhaseW).toEqual({ A: 4000, B: 2000, C: 1000 });
    expect(balance.imbalancePercent).toBeGreaterThan(15);
    expect(balance.warning).toContain("Lệch pha");
  });

  it("migrate dữ liệu cũ: điền mặc định thiết bị, gom dây cũ thành lộ, giữ tải nhập tay", () => {
    const legacy = {
      elements: [
        {
          id: "d1",
          kind: "device",
          deviceType: "socket",
          x: 0,
          y: 0,
          w: 120,
          h: 120,
          rotation: 0,
          label: "Ổ cắm",
        },
        {
          id: "wire-old",
          kind: "wire",
          points: [
            { x: 0, y: 0 },
            { x: 1000, y: 0 },
          ],
          circuit: "Lộ chiếu sáng",
          phase: "A",
          loadW: 1500,
        },
      ],
    } as unknown as FloorData;

    const migrated = migrateFloorData(legacy);
    const migratedDevice = migrated.elements.find((el) => el.id === "d1");
    const migratedCircuit = migrated.elements.find((el) => el.kind === "circuit");
    const migratedWire = migrated.elements.find((el) => el.id === "wire-old");

    expect(migratedDevice?.kind === "device" && migratedDevice.powerW).toBe(1000);
    expect(migratedCircuit?.kind === "circuit" && migratedCircuit.legacyLoadW).toBe(1500);
    expect(migratedWire?.kind === "wire" && migratedWire.circuitId).toBe(migratedCircuit?.id);

    // Idempotent: chạy lại không tạo thêm lộ.
    const again = migrateFloorData(migrated);
    expect(again.elements.filter((el) => el.kind === "circuit")).toHaveLength(1);
  });
});

describe("bóc tách vật tư và Excel", () => {
  it("đếm thiết bị, tổng hợp dây theo tiết diện (gồm đoạn lên/xuống tường) và tổng tiền", () => {
    const c = circuit({ hasRcd: true });
    const data: FloorData = {
      elements: [
        panelDevice(),
        c,
        device({ id: "d1" }),
        device({ id: "d2", x: 1000 }),
        wire(),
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
    };
    const calcs = calculateCircuits(data);
    const panels = calculatePanels(data, calcs);
    const rows = buildBom(data, calcs, panels);
    expect(rows.find((r) => r.item.includes("Ổ cắm"))?.quantity).toBe(2);
    expect(rows.find((r) => r.item.includes("1.5 mm²"))?.quantity).toBe(6); // ceil(5.6m)
    expect(rows.find((r) => r.item.includes("RCD"))?.quantity).toBe(1);
    expect(rows.find((r) => r.item.includes("Aptomat tổng"))).toBeTruthy();
    expect(bomTotalVnd(rows)).toBe(rows.reduce((s, r) => s + r.amountVnd, 0));
    expect(bomTotalVnd(rows)).toBeGreaterThan(0);
  });

  it("file xlsx là ZIP hợp lệ chứa hai sheet", () => {
    const c = circuit();
    const data: FloorData = { elements: [panelDevice(), c, device()] };
    const calcs = calculateCircuits(data);
    const bytes = buildBomXlsx(buildBom(data, calcs), calcs, 0);
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    const text = new TextDecoder().decode(bytes);
    expect(text).toContain("VatTuBaoGia");
    expect(text).toContain("TinhToanLo");
  });
});
