import { ELECTRICAL_CONFIG as CFG } from "@/config/electrical";
import {
  polylineLength,
  type FloorData,
  type Phase,
  type WireElement,
} from "./model";

/**
 * Tính tải sơ bộ cho từng lộ dây — module thuần TS.
 * Mọi hằng số tra từ `src/config/electrical.ts` (sơ bộ, cần kỹ sư xác nhận).
 */

export type CircuitCalculation = {
  wireId: string;
  circuit: string;
  phase: Phase | "";
  loadW: number;
  lengthM: number;
  currentA: number;
  breakerA: number | null;
  cableMm2: number | null;
  cableAmpacityA: number | null;
  voltageDropPercent: number;
  warnings: string[];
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

export function calculateCircuit(wire: WireElement): CircuitCalculation {
  const lengthM = polylineLength(wire.points) / 1000;
  const currentA = currentFromPower(wire.loadW, wire.phase);
  const breakerA = selectBreaker(currentA);
  const cable = breakerA !== null ? selectCable(breakerA) : selectCable(currentA);
  const warnings: string[] = [];

  if (wire.loadW <= 0) {
    warnings.push("Chưa nhập công suất lộ (W) — nhập ở thuộc tính dây để tính dòng.");
  }
  if (currentA > 0 && breakerA === null) {
    warnings.push("Dòng tính vượt aptomat lớn nhất trong bảng — cần chia lại lộ.");
  }
  if (currentA > 0 && cable === null) {
    warnings.push("Chưa có tiết diện dây đủ dòng trong bảng sơ bộ — cần kỹ sư xác nhận/chia lộ.");
  }

  const drop =
    cable && currentA > 0
      ? voltageDropPercent(currentA, lengthM, cable.sizeMm2, wire.phase)
      : 0;
  if (drop > CFG.voltageDropWarningPercent) {
    warnings.push(
      `Sụt áp ${drop.toFixed(1)}% vượt ngưỡng cảnh báo ${CFG.voltageDropWarningPercent}% trong cấu hình — cần kỹ sư xác nhận.`,
    );
  }

  return {
    wireId: wire.id,
    circuit: wire.circuit.trim() || "Lộ chưa đặt tên",
    phase: wire.phase,
    loadW: wire.loadW,
    lengthM,
    currentA,
    breakerA,
    cableMm2: cable?.sizeMm2 ?? null,
    cableAmpacityA: cable?.ampacityA ?? null,
    voltageDropPercent: drop,
    warnings,
  };
}

export function calculateCircuits(data: FloorData): CircuitCalculation[] {
  return data.elements
    .filter((el): el is WireElement => el.kind === "wire")
    .map(calculateCircuit);
}

export function totalLoadW(calculations: CircuitCalculation[]): number {
  return calculations.reduce((sum, calc) => sum + calc.loadW, 0);
}

export function mainBreakerRating(calculations: CircuitCalculation[]): number | null {
  const totalCurrent = calculations.reduce((sum, calc) => sum + calc.currentA, 0) *
    CFG.demandFactorDefault;
  return selectBreaker(totalCurrent);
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
  const imbalancePercent = mean > 0 ? (Math.max(...values.map((v) => Math.abs(v - mean))) / mean) * 100 : 0;
  return {
    perPhaseW,
    imbalancePercent,
    warning:
      imbalancePercent > CFG.phaseImbalanceWarningPercent
        ? `Lệch pha ${imbalancePercent.toFixed(0)}% vượt ngưỡng ${CFG.phaseImbalanceWarningPercent}% trong cấu hình — cần kỹ sư xác nhận và cân lại lộ.`
        : null,
  };
}
