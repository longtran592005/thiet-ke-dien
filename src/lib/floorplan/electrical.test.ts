import { describe, expect, it } from "vitest";
import { buildBom, bomTotalVnd } from "./bom";
import {
  calculateCircuit,
  currentFromPower,
  phaseBalance,
  selectBreaker,
  selectCable,
  voltageDropPercent,
} from "./electrical";
import type { FloorData, WireElement } from "./model";
import { buildBomXlsx } from "./xlsx";

function wire(overrides: Partial<WireElement> = {}): WireElement {
  return {
    id: "wire-1",
    kind: "wire",
    points: [
      { x: 0, y: 0 },
      { x: 20000, y: 0 },
    ],
    circuit: "Lộ 1",
    phase: "",
    loadW: 2200,
    ...overrides,
  };
}

describe("tính dòng điện", () => {
  it("một pha: I = P/(U·cosφ) với U=220, cosφ=0.85", () => {
    expect(currentFromPower(2200, "")).toBeCloseTo(2200 / (220 * 0.85), 6);
  });

  it("ba pha chia √3·380·cosφ", () => {
    expect(currentFromPower(10000, "3P")).toBeCloseTo(10000 / (Math.sqrt(3) * 380 * 0.85), 6);
  });

  it("chọn aptomat tiêu chuẩn nhỏ nhất ≥ dòng tính", () => {
    expect(selectBreaker(5.4)).toBe(6);
    expect(selectBreaker(16)).toBe(16);
    expect(selectBreaker(16.1)).toBe(20);
    expect(selectBreaker(9999)).toBeNull();
    expect(selectBreaker(0)).toBeNull();
  });

  it("chọn dây theo dòng cho phép trong cấu hình", () => {
    expect(selectCable(6)?.sizeMm2).toBe(1.5);
    expect(selectCable(20)?.sizeMm2).toBe(2.5);
    expect(selectCable(9999)).toBeNull();
  });

  it("sụt áp một pha: ΔU = 2ρLI/S", () => {
    const expected = ((2 * 0.01724 * 20 * 10) / 2.5 / 220) * 100;
    expect(voltageDropPercent(10, 20, 2.5, "")).toBeCloseTo(expected, 6);
  });
});

describe("tính một lộ", () => {
  it("2200W/20m → aptomat 16A, dây 1.5mm², không cảnh báo sụt áp", () => {
    const calc = calculateCircuit(wire());
    expect(calc.lengthM).toBe(20);
    expect(calc.currentA).toBeCloseTo(2200 / (220 * 0.85), 6);
    expect(calc.breakerA).toBe(16);
    expect(calc.cableMm2).toBe(1.5);
    expect(calc.warnings).toEqual([]);
  });

  it("chưa nhập tải thì cảnh báo và không chọn aptomat", () => {
    const calc = calculateCircuit(wire({ loadW: 0 }));
    expect(calc.breakerA).toBeNull();
    expect(calc.warnings.join(" ")).toContain("Chưa nhập công suất");
  });

  it("tải quá lớn thì aptomat null kèm cảnh báo chia lộ", () => {
    const calc = calculateCircuit(wire({ loadW: 500000 }));
    expect(calc.breakerA).toBeNull();
    expect(calc.warnings.join(" ")).toContain("chia lại lộ");
  });
});

describe("cân bằng pha", () => {
  it("chia tải 3P đều cho ba pha, tính độ lệch", () => {
    const balance = phaseBalance([
      calculateCircuit(wire({ id: "a", phase: "A", loadW: 3000 })),
      calculateCircuit(wire({ id: "b", phase: "B", loadW: 1000 })),
      calculateCircuit(wire({ id: "c", phase: "3P", loadW: 3000 })),
    ]);
    expect(balance.perPhaseW.A).toBe(4000);
    expect(balance.perPhaseW.B).toBe(2000);
    expect(balance.perPhaseW.C).toBe(1000);
    expect(balance.imbalancePercent).toBeGreaterThan(15);
    expect(balance.warning).toContain("Lệch pha");
  });
});

describe("bóc tách vật tư và Excel", () => {
  const data: FloorData = {
    elements: [
      wire(),
      {
        id: "s1",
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
        id: "s2",
        kind: "device",
        deviceType: "socket",
        x: 500,
        y: 0,
        w: 120,
        h: 120,
        rotation: 0,
        label: "Ổ cắm",
      },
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

  it("đếm thiết bị, tổng hợp dây theo tiết diện và tính tổng tiền", () => {
    const calcs = [calculateCircuit(wire())];
    const rows = buildBom(data, calcs);
    const socketRow = rows.find((r) => r.item.includes("Ổ cắm"));
    expect(socketRow?.quantity).toBe(2);
    const cableRow = rows.find((r) => r.item.includes("1.5 mm²"));
    expect(cableRow?.quantity).toBe(20);
    expect(bomTotalVnd(rows)).toBe(rows.reduce((s, r) => s + r.amountVnd, 0));
    expect(bomTotalVnd(rows)).toBeGreaterThan(0);
  });

  it("file xlsx là ZIP hợp lệ chứa hai sheet", () => {
    const calcs = [calculateCircuit(wire())];
    const rows = buildBom(data, calcs);
    const bytes = buildBomXlsx(rows, calcs, bomTotalVnd(rows));
    expect(bytes[0]).toBe(0x50); // P
    expect(bytes[1]).toBe(0x4b); // K
    const text = new TextDecoder().decode(bytes);
    expect(text).toContain("VatTuBaoGia");
    expect(text).toContain("TinhToanLo");
    expect(text).toContain("[Content_Types].xml");
  });
});
