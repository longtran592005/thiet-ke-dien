import { ELECTRICAL_CONFIG as CFG } from "@/config/electrical";
import type { CircuitCalculation, PanelCalculation } from "./electrical";
import {
  deviceCatalogItem,
  polylineLength,
  type FloorData,
} from "./model";

/** Bóc tách vật tư + báo giá sơ bộ từ dữ liệu mặt bằng và kết quả tính lộ. */

export type BomRow = {
  item: string;
  unit: string;
  quantity: number;
  unitPriceVnd: number;
  amountVnd: number;
  note: string;
};

export type BomPriceOverrides = {
  device?: Record<string, number>;
  cable?: Record<number, number>;
  breakerPerRating?: number;
  rcdPerRating?: number;
  doorPerUnit?: number;
  windowPerUnit?: number;
};

export function buildBom(
  data: FloorData,
  calculations: CircuitCalculation[],
  panels: PanelCalculation[] = [],
  overrides: BomPriceOverrides = {},
): BomRow[] {
  const rows: BomRow[] = [];
  const devices = data.elements.filter((el) => el.kind === "device");

  const byType = new Map<string, number>();
  for (const device of devices) {
    byType.set(device.deviceType, (byType.get(device.deviceType) ?? 0) + 1);
  }
  for (const [type, quantity] of [...byType.entries()].sort()) {
    const item = deviceCatalogItem(type as never);
    const unitPrice = overrides.device?.[type] ?? CFG.unitPricesVnd.device[type] ?? 0;
    rows.push({
      item: `Thiết bị: ${item.label}`,
      unit: "cái",
      quantity,
      unitPriceVnd: unitPrice,
      amountVnd: quantity * unitPrice,
      note: "Đơn giá tham khảo trong cấu hình — cần xác nhận báo giá hiện hành.",
    });
  }

  const cableLengthBySize = new Map<number, number>();
  for (const calc of calculations) {
    if (calc.cableMm2 !== null) {
      cableLengthBySize.set(
        calc.cableMm2,
        (cableLengthBySize.get(calc.cableMm2) ?? 0) + calc.lengthM,
      );
    }
  }
  for (const [size, lengthM] of [...cableLengthBySize.entries()].sort((a, b) => a[0] - b[0])) {
    const quantity = Math.ceil(lengthM);
    const unitPrice = overrides.cable?.[size] ?? CFG.unitPricesVnd.cablePerMeter[size] ?? 0;
    rows.push({
      item: `Dây điện đồng ${size} mm²`,
      unit: "m",
      quantity,
      unitPriceVnd: unitPrice,
      amountVnd: quantity * unitPrice,
      note: "Chiều dài làm tròn lên theo tổng các lộ dùng tiết diện này.",
    });
  }

  const breakerCounts = new Map<number, number>();
  for (const calc of calculations) {
    if (calc.breakerA !== null) {
      breakerCounts.set(calc.breakerA, (breakerCounts.get(calc.breakerA) ?? 0) + 1);
    }
  }
  for (const [rating, quantity] of [...breakerCounts.entries()].sort((a, b) => a[0] - b[0])) {
    rows.push({
      item: `Aptomat nhánh ${rating} A`,
      unit: "cái",
      quantity,
      unitPriceVnd: overrides.breakerPerRating ?? CFG.unitPricesVnd.breakerPerRating,
      amountVnd: quantity * (overrides.breakerPerRating ?? CFG.unitPricesVnd.breakerPerRating),
      note: "Số lượng theo số lộ chọn được aptomat trong bảng sơ bộ.",
    });
  }

  const rcdCounts = new Map<number, number>();
  for (const calc of calculations) {
    if (calc.rcdA !== null) {
      rcdCounts.set(calc.rcdA, (rcdCounts.get(calc.rcdA) ?? 0) + 1);
    }
  }
  for (const [rating, quantity] of [...rcdCounts.entries()].sort((a, b) => a[0] - b[0])) {
    rows.push({
      item: `RCD ${rating} A`,
      unit: "cái",
      quantity,
      unitPriceVnd: overrides.rcdPerRating ?? CFG.unitPricesVnd.rcdPerRating,
      amountVnd: quantity * (overrides.rcdPerRating ?? CFG.unitPricesVnd.rcdPerRating),
      note: "Cho các lộ bật bảo vệ dòng rò trong thuộc tính lộ.",
    });
  }

  for (const panel of panels) {
    if (panel.mainBreakerA !== null) {
      rows.push({
        item: `Aptomat tổng cho ${panel.panelName} ${panel.mainBreakerA} A`,
        unit: "cái",
        quantity: 1,
        unitPriceVnd: overrides.breakerPerRating ?? CFG.unitPricesVnd.breakerPerRating,
        amountVnd: overrides.breakerPerRating ?? CFG.unitPricesVnd.breakerPerRating,
        note: "Theo tổng dòng của tủ sau hệ số đồng thời.",
      });
    }
  }

  const doorCount = data.elements.filter((el) => el.kind === "door").length;
  const windowCount = data.elements.filter((el) => el.kind === "window").length;
  if (doorCount > 0) {
    rows.push({
      item: "Cửa đi (đã đặt trên mặt bằng)",
      unit: "bộ",
      quantity: doorCount,
      unitPriceVnd: overrides.doorPerUnit ?? CFG.unitPricesVnd.doorPerUnit,
      amountVnd: doorCount * (overrides.doorPerUnit ?? CFG.unitPricesVnd.doorPerUnit),
      note: "Đơn giá tham khảo — chủng loại cửa chưa khai báo.",
    });
  }
  if (windowCount > 0) {
    rows.push({
      item: "Cửa sổ (đã đặt trên mặt bằng)",
      unit: "bộ",
      quantity: windowCount,
      unitPriceVnd: overrides.windowPerUnit ?? CFG.unitPricesVnd.windowPerUnit,
      amountVnd: windowCount * (overrides.windowPerUnit ?? CFG.unitPricesVnd.windowPerUnit),
      note: "Đơn giá tham khảo — chủng loại cửa chưa khai báo.",
    });
  }

  const wallLengthM =
    data.elements
      .filter((el) => el.kind === "wall")
      .reduce((sum, wall) => sum + polylineLength(wall.points), 0) / 1000;
  if (wallLengthM > 0) {
    rows.push({
      item: "Tường (tổng chiều dài tim tường)",
      unit: "m",
      quantity: Math.round(wallLengthM * 10) / 10,
      unitPriceVnd: CFG.unitPricesVnd.wallPerMeterLength,
      amountVnd: 0,
      note: "Chưa tính vật liệu tường trong báo giá điện — chỉ thống kê khối lượng.",
    });
  }

  return rows;
}

export function bomTotalVnd(rows: BomRow[]): number {
  return rows.reduce((sum, row) => sum + row.amountVnd, 0);
}

/** Đọc bảng giá CSV tự nhập: mỗi dòng `key;giá` (hoặc dấu phẩy). Key: device:<type>, cable:<mm2>, breaker, rcd, door, window. */
export function parsePriceCsv(text: string): BomPriceOverrides {
  const overrides: BomPriceOverrides = {};
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const parts = line.split(/[;,]/).map((p) => p.trim());
    if (parts.length < 2) continue;
    const key = parts[0].toLowerCase();
    const price = Number(parts[1].replace(/[^\d]/g, ""));
    if (!Number.isFinite(price) || price < 0) continue;
    if (key.startsWith("device:")) {
      (overrides.device ??= {})[key.slice("device:".length)] = price;
    } else if (key.startsWith("cable:")) {
      const size = Number(key.slice("cable:".length));
      if (Number.isFinite(size)) (overrides.cable ??= {})[size] = price;
    } else if (key === "breaker") {
      overrides.breakerPerRating = price;
    } else if (key === "rcd") {
      overrides.rcdPerRating = price;
    } else if (key === "door") {
      overrides.doorPerUnit = price;
    } else if (key === "window") {
      overrides.windowPerUnit = price;
    }
  }
  return overrides;
}
