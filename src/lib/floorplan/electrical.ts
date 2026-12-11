import { ELECTRICAL_CONFIG as CFG } from "@/config/electrical";
import {
  wireLengthMm,
  type CircuitElement,
  type DeviceElement,
  type FloorData,
  type Phase,
  type WireElement,
} from "./model";

/**
 * Tính tải sơ bộ theo LỘ từ thiết bị — module thuần TS.
 * Mọi hằng số tra từ `src/config/electrical.ts` (sơ bộ, cần kỹ sư xác nhận).
 * Tải của lộ = tổng công suất thiết bị thuộc lộ (hoặc tải cũ nhập tay nếu lộ
 * chưa có thiết bị nào — xem CircuitElement.legacyLoadW).
 */

export type CircuitCalculation = {
  circuitId: string;
  circuit: string;
  panelId: string | null;
  panelName: string;
  phase: Phase | "";
  loadW: number;
  deviceCount: number;
  /** Tổng chiều dài dây của lộ (m), đã cộng đoạn lên/xuống tường. */
  lengthM: number;
  currentA: number;
  breakerA: number | null;
  breakerIsOverride: boolean;
  cableMm2: number | null;
  cableAmpacityA: number | null;
  rcdA: number | null;
  voltageDropPercent: number;
  usesLegacyLoad: boolean;
  warnings: string[];
};

export type PanelCalculation = {
  panelId: string;
  panelName: string;
  parentPanelId: string | null;
  demandFactor: number;
  loadW: number;
  currentA: number;
  mainBreakerA: number | null;
  directCircuitIds: string[];
};

export type PhaseBalance = {
  perPhaseW: Record<"A" | "B" | "C", number>;
  imbalancePercent: number;
  warning: string | null;
};

export function currentFromPower(
  loadW: number,
  phase: Phase | "",
  powerFactor: number = CFG.powerFactorDefault,
): number {
  if (!Number.isFinite(loadW) || loadW <= 0) return 0;
  const pf = powerFactor > 0 && powerFactor <= 1 ? powerFactor : CFG.powerFactorDefault;
  if (phase === "3P") {
    return loadW / (Math.sqrt(3) * CFG.voltageThreePhaseV * pf);
  }
  return loadW / (CFG.voltageSinglePhaseV * pf);
}

export function selectBreaker(currentA: number): number | null {
  if (!Number.isFinite(currentA) || currentA <= 0) return null;
  return CFG.breakerRatingsA.find((rating) => rating >= currentA) ?? null;
}

export function selectRcd(currentA: number): number | null {
  if (!Number.isFinite(currentA) || currentA <= 0) return null;
  return CFG.rcdRatingsA.find((rating) => rating >= currentA) ?? null;
}

export function selectCable(requiredAmpacityA: number): { sizeMm2: number; ampacityA: number } | null {
  const found = CFG.cableAmpacityA.find((row) => row.ampacityA >= requiredAmpacityA);
  return found ?? null;
}

export function voltageDropPercent(
  currentA: number,
  lengthM: number,
  cableMm2: number,
  phase: Phase | "",
  powerFactor: number = CFG.powerFactorDefault,
): number {
  if (cableMm2 <= 0 || lengthM <= 0 || currentA <= 0) return 0;
  const rho = CFG.copperResistivityOhmMm2PerM;
  if (phase === "3P") {
    const dropV = (Math.sqrt(3) * rho * lengthM * currentA * powerFactor) / cableMm2;
    return (dropV / CFG.voltageThreePhaseV) * 100;
  }
  const dropV = (2 * rho * lengthM * currentA) / cableMm2;
  return (dropV / CFG.voltageSinglePhaseV) * 100;
}

function deviceCurrent(device: DeviceElement): number {
  if (device.powerW <= 0) return 0;
  const voltage = device.voltageV > 0 ? device.voltageV : CFG.voltageSinglePhaseV;
  const pf = device.powerFactor > 0 && device.powerFactor <= 1 ? device.powerFactor : CFG.powerFactorDefault;
  return device.powerW / (voltage * pf);
}

function weightedPowerFactor(devices: DeviceElement[], fallback: number): number {
  const total = devices.reduce((sum, d) => sum + d.powerW, 0);
  if (total <= 0) return fallback;
  const weighted = devices.reduce((sum, d) => sum + d.powerW * (d.powerFactor || fallback), 0);
  return weighted / total;
}

export function calculateCircuit(
  circuit: CircuitElement,
  data: FloorData,
): CircuitCalculation {
  const devices = data.elements.filter(
    (el): el is DeviceElement => el.kind === "device" && el.circuitId === circuit.id,
  );
  const wires = data.elements.filter(
    (el): el is WireElement => el.kind === "wire" && el.circuitId === circuit.id,
  );
  const panels = data.elements.filter(
    (el): el is DeviceElement => el.kind === "device" && el.deviceType === "panel",
  );
  const panelName =
    panels.find((panel) => panel.id === circuit.panelId)?.label?.trim() || "Chưa thuộc tủ nào";

  const legacyLoadW = circuit.legacyLoadW ?? 0;
  const usesLegacyLoad = devices.length === 0 && legacyLoadW > 0;
  const loadW = usesLegacyLoad
    ? legacyLoadW
    : devices.reduce((sum, device) => sum + device.powerW, 0);

  let currentA: number;
  if (circuit.phase === "3P") {
    const pf = weightedPowerFactor(devices, CFG.powerFactorDefault);
    currentA = currentFromPower(loadW, "3P", pf);
  } else if (usesLegacyLoad) {
    currentA = currentFromPower(loadW, circuit.phase);
  } else {
    currentA = devices.reduce((sum, device) => sum + deviceCurrent(device), 0);
  }

  const breakerIsOverride = circuit.breakerRatingA !== null && circuit.breakerRatingA > 0;
  const breakerA = breakerIsOverride ? circuit.breakerRatingA : selectBreaker(currentA);
  const cable = breakerA !== null ? selectCable(breakerA) : selectCable(currentA);
  const rcdA = circuit.hasRcd ? selectRcd(breakerA ?? currentA) : null;
  const lengthM =
    wires.reduce((sum, wire) => sum + wireLengthMm(wire, data.elements), 0) / 1000;

  const warnings: string[] = [];
  if (devices.length === 0 && !usesLegacyLoad) {
    warnings.push("Lộ chưa có thiết bị nào — gán thiết bị vào lộ để tính tải tự động.");
  }
  if (usesLegacyLoad) {
    warnings.push("Đang dùng tải nhập tay từ bản vẽ cũ — gán thiết bị vào lộ để tính tự động.");
  }
  if (!circuit.panelId) {
    warnings.push("Lộ chưa thuộc tủ điện nào.");
  }
  if (currentA > 0 && breakerA === null) {
    warnings.push("Dòng tính vượt aptomat lớn nhất trong bảng — cần chia lại lộ.");
  }
  if (breakerIsOverride && breakerA !== null && breakerA < currentA) {
    warnings.push(
      `Aptomat đặt tay ${breakerA}A nhỏ hơn dòng tính ${currentA.toFixed(1)}A — cần kỹ sư xác nhận.`,
    );
  }
  if (currentA > 0 && cable === null) {
    warnings.push("Chưa có tiết diện dây đủ dòng trong bảng sơ bộ — cần kỹ sư xác nhận/chia lộ.");
  }
  if (wires.length === 0 && loadW > 0) {
    warnings.push("Lộ chưa có dây nối — chiều dài và sụt áp đang bằng 0.");
  }

  const drop =
    cable && currentA > 0
      ? voltageDropPercent(currentA, lengthM, cable.sizeMm2, circuit.phase)
      : 0;
  if (drop > CFG.voltageDropWarningPercent) {
    warnings.push(
      `Sụt áp ${drop.toFixed(1)}% vượt ngưỡng cảnh báo ${CFG.voltageDropWarningPercent}% trong cấu hình — cần kỹ sư xác nhận.`,
    );
  }

  return {
    circuitId: circuit.id,
    circuit: circuit.name.trim() || "Lộ chưa đặt tên",
    panelId: circuit.panelId,
    panelName,
    phase: circuit.phase,
    loadW,
    deviceCount: devices.length,
    lengthM,
    currentA,
    breakerA,
    breakerIsOverride,
    cableMm2: cable?.sizeMm2 ?? null,
    cableAmpacityA: cable?.ampacityA ?? null,
    rcdA,
    voltageDropPercent: drop,
    usesLegacyLoad,
    warnings,
  };
}

export function calculateCircuits(data: FloorData): CircuitCalculation[] {
  return data.elements
    .filter((el): el is CircuitElement => el.kind === "circuit")
    .map((circuit) => calculateCircuit(circuit, data));
}

export function calculatePanels(
  data: FloorData,
  calculations: CircuitCalculation[],
): PanelCalculation[] {
  const panels = data.elements.filter(
    (el): el is DeviceElement => el.kind === "device" && el.deviceType === "panel",
  );

  const demandOf = (panel: DeviceElement): number => {
    const value = panel.demandFactor ?? CFG.demandFactorDefault;
    return Number.isFinite(value) && value > 0 && value <= 1 ? value : CFG.demandFactorDefault;
  };

  const totals = new Map<string, { loadW: number; currentA: number }>();
  const visiting = new Set<string>();

  const compute = (panel: DeviceElement): { loadW: number; currentA: number } => {
    const cached = totals.get(panel.id);
    if (cached) return cached;
    if (visiting.has(panel.id)) return { loadW: 0, currentA: 0 };
    visiting.add(panel.id);

    let loadW = 0;
    let currentA = 0;
    for (const calc of calculations) {
      if (calc.panelId === panel.id) {
        loadW += calc.loadW;
        currentA += calc.currentA;
      }
    }
    for (const child of panels) {
      if (child.parentPanelId === panel.id) {
        const childTotal = compute(child);
        loadW += childTotal.loadW;
        currentA += childTotal.currentA;
      }
    }
    const demand = demandOf(panel);
    const total = { loadW: loadW * demand, currentA: currentA * demand };
    visiting.delete(panel.id);
    totals.set(panel.id, total);
    return total;
  };

  return panels.map((panel) => {
    const total = compute(panel);
    return {
      panelId: panel.id,
      panelName: panel.label.trim() || "Tủ điện",
      parentPanelId: panel.parentPanelId ?? null,
      demandFactor: demandOf(panel),
      loadW: total.loadW,
      currentA: total.currentA,
      mainBreakerA: selectBreaker(total.currentA),
      directCircuitIds: calculations
        .filter((calc) => calc.panelId === panel.id)
        .map((calc) => calc.circuitId),
    };
  });
}

export function totalLoadW(calculations: CircuitCalculation[]): number {
  return calculations.reduce((sum, calc) => sum + calc.loadW, 0);
}

export function phaseBalance(calculations: CircuitCalculation[]): PhaseBalance {
  const perPhaseW: Record<"A" | "B" | "C", number> = { A: 0, B: 0, C: 0 };
  for (const calc of calculations) {
    if (calc.phase === "A" || calc.phase === "B" || calc.phase === "C") {
      perPhaseW[calc.phase] += calc.loadW;
    } else if (calc.phase === "3P") {
      perPhaseW.A += calc.loadW / 3;
      perPhaseW.B += calc.loadW / 3;
      perPhaseW.C += calc.loadW / 3;
    }
  }
  const values = [perPhaseW.A, perPhaseW.B, perPhaseW.C];
  const mean = values.reduce((a, b) => a + b, 0) / 3;
  const imbalancePercent =
    mean > 0 ? (Math.max(...values.map((v) => Math.abs(v - mean))) / mean) * 100 : 0;
  return {
    perPhaseW,
    imbalancePercent,
    warning:
      imbalancePercent > CFG.phaseImbalanceWarningPercent
        ? `Lệch pha ${imbalancePercent.toFixed(0)}% vượt ngưỡng ${CFG.phaseImbalanceWarningPercent}% trong cấu hình — cần kỹ sư xác nhận và cân lại lộ.`
        : null,
  };
}
