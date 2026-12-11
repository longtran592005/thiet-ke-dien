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

export function buildBom(
  data: FloorData,
  calculations: CircuitCalculation[],
  panels: PanelCalculation[] = [],
): BomRow[] {
  const rows: BomRow[] = [];
  const devices = data.elements.filter((el) => el.kind === "device");

  const byType = new Map<string, number>();
  for (const device of devices) {
    byType.set(device.deviceType, (byType.get(device.deviceType) ?? 0) + 1);
  }
  for (const [type, quantity] of [...byType.entries()].sort()) {
    const item = deviceCatalogItem(type as never);
    const unitPrice = CFG.unitPricesVnd.device[type] ?? 0;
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
    const unitPrice = CFG.unitPricesVnd.cablePerMeter[size] ?? 0;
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
      unitPriceVnd: CFG.unitPricesVnd.breakerPerRating,
      amountVnd: quantity * CFG.unitPricesVnd.breakerPerRating,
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
      unitPriceVnd: CFG.unitPricesVnd.rcdPerRating,
      amountVnd: quantity * CFG.unitPricesVnd.rcdPerRating,
      note: "Cho các lộ bật bảo vệ dòng rò trong thuộc tính lộ.",
    });
  }

  for (const panel of panels) {
    if (panel.mainBreakerA !== null) {
      rows.push({
        item: `Aptomat tổng cho ${panel.panelName} ${panel.mainBreakerA} A`,
        unit: "cái",
        quantity: 1,
        unitPriceVnd: CFG.unitPricesVnd.breakerPerRating,
        amountVnd: CFG.unitPricesVnd.breakerPerRating,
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
      unitPriceVnd: CFG.unitPricesVnd.doorPerUnit,
      amountVnd: doorCount * CFG.unitPricesVnd.doorPerUnit,
      note: "Đơn giá tham khảo — chủng loại cửa chưa khai báo.",
    });
  }
  if (windowCount > 0) {
    rows.push({
      item: "Cửa sổ (đã đặt trên mặt bằng)",
      unit: "bộ",
      quantity: windowCount,
      unitPriceVnd: CFG.unitPricesVnd.windowPerUnit,
      amountVnd: windowCount * CFG.unitPricesVnd.windowPerUnit,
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
