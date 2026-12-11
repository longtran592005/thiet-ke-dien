import { ELECTRICAL_CONFIG as CFG } from "@/config/electrical";
import { calculateCircuits, selectBreaker } from "./electrical";
import {
  createElementId,
  deviceCatalogItem,
  roomAreaM2,
  type CircuitElement,
  type DeviceElement,
  type FloorData,
  type FloorElement,
  type Phase,
  type Point,
  type RoomElement,
} from "./model";

/** Độ rọi mục tiêu (lux) theo từ khoá tên phòng — từ cấu hình, cần kỹ sư xác nhận. */
export function targetLuxForRoom(roomName: string): number {
  const lower = roomName.toLowerCase();
  for (const rule of CFG.roomLuxTargets.keywords) {
    if (lower.includes(rule.match)) return rule.lux;
  }
  return CFG.roomLuxTargets.default;
}

/**
 * Gợi ý vị trí đèn trần cho một phòng theo diện tích và độ rọi mục tiêu:
 * tổng quang thông cần = E·S/(CU·MF); số đèn = tổng / (công suất đèn × lm/W).
 * Trả các vị trí chưa trùng đèn hiện hữu (trong bán kính 400mm).
 */
export function suggestLightPositions(
  room: RoomElement,
  existingDevices: DeviceElement[],
): Point[] {
  const area = roomAreaM2(room);
  if (area <= 0) return [];
  const lamp = deviceCatalogItem("light-ceiling");
  const lumensPerLamp = lamp.powerW * CFG.lampLumensPerWatt;
  if (lumensPerLamp <= 0) return [];
  const needed = (area * targetLuxForRoom(room.name)) / (CFG.utilizationFactor * CFG.maintenanceFactor);
  const count = Math.max(1, Math.min(24, Math.ceil(needed / lumensPerLamp)));

  const cols = Math.max(1, Math.ceil(Math.sqrt(count * (room.w / Math.max(1, room.h)))));
  const rows = Math.ceil(count / cols);
  const positions: Point[] = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols && positions.length < count; c += 1) {
      positions.push({
        x: room.x - room.w / 2 + ((c + 0.5) * room.w) / cols,
        y: room.y - room.h / 2 + ((r + 0.5) * room.h) / rows,
      });
    }
  }

  return positions.filter(
    (position) =>
      !existingDevices.some(
        (device) =>
          device.deviceType === "light-ceiling" &&
          Math.hypot(device.x - position.x, device.y - position.y) < 400,
      ),
  );
}

function deviceCurrentOf(device: DeviceElement): number {
  if (device.powerW <= 0) return 0;
  const pf = device.powerFactor > 0 && device.powerFactor <= 1 ? device.powerFactor : CFG.powerFactorDefault;
  const voltage = device.voltageV > 0 ? device.voltageV : CFG.voltageSinglePhaseV;
  return device.powerW / (voltage * pf);
}

/**
 * Tự chia lộ cho các thiết bị có tải chưa thuộc lộ nào:
 * - Đèn gom một nhóm chiếu sáng; thiết bị ≥800W mỗi cái một lộ riêng;
 *   còn lại gom theo loại thiết bị.
 * - Mỗi lộ tối đa `maxDevicesPerCircuit` thiết bị và dòng ≤ aptomat tự chia.
 * - Pha A/B/C luân phiên để cân bằng tải.
 */
export function autoAssignCircuits(data: FloorData): FloorData {
  const elements = structuredClone(data.elements) as FloorElement[];
  const panels = elements.filter(
    (el): el is DeviceElement => el.kind === "device" && el.deviceType === "panel",
  );
  const mainPanel = panels.find((panel) => !panel.parentPanelId) ?? panels[0] ?? null;

  const candidates = elements.filter(
    (el): el is DeviceElement =>
      el.kind === "device" &&
      el.deviceType !== "panel" &&
      el.deviceType !== "breaker" &&
      el.powerW > 0 &&
      !el.circuitId,
  );
  if (candidates.length === 0) return { elements };

  const groupKey = (device: DeviceElement): string => {
    if (device.deviceType.startsWith("light")) return "light";
    if (device.powerW >= 800) return `own:${device.id}`;
    return device.deviceType;
  };

  const groups = new Map<string, DeviceElement[]>();
  for (const device of candidates) {
    const key = groupKey(device);
    const list = groups.get(key) ?? [];
    list.push(device);
    groups.set(key, list);
  }

  const created: CircuitElement[] = [];
  const existingCircuits = elements.filter(
    (el): el is CircuitElement => el.kind === "circuit",
  );
  const phases: Phase[] = ["A", "B", "C"];
  let phaseIndex = 0;
  const nextPhase = (): Phase => phases[(phaseIndex++) % phases.length] ?? "A";

  const chunkDevices = (devices: DeviceElement[]): DeviceElement[][] => {
    const chunks: DeviceElement[][] = [];
    let current: DeviceElement[] = [];
    let currentA = 0;
    for (const device of devices) {
      const amps = deviceCurrentOf(device);
      const wouldExceed =
        current.length > 0 &&
        (current.length >= CFG.maxDevicesPerCircuit ||
          (selectBreaker(currentA + amps) ?? Infinity) > CFG.autoCircuitMaxBreakerA);
      if (wouldExceed) {
        chunks.push(current);
        current = [];
        currentA = 0;
      }
      current.push(device);
      currentA += amps;
    }
    if (current.length > 0) chunks.push(current);
    return chunks;
  };

  for (const [key, devices] of groups) {
    const sorted = [...devices].sort((a, b) => a.x - b.x || a.y - b.y);
    const chunks = key.startsWith("own:") ? sorted.map((d) => [d]) : chunkDevices(sorted);
    chunks.forEach((chunk, chunkIndex) => {
      const first = chunk[0];
      const isLight = key === "light";
      const name = key.startsWith("own:")
        ? `Lộ ${first.label || deviceCatalogItem(first.deviceType).label} (tự động)`
        : isLight
          ? `Lộ chiếu sáng tự động ${chunkIndex + 1}`
          : `Lộ ${deviceCatalogItem(first.deviceType).label} tự động ${chunkIndex + 1}`;
      const circuit: CircuitElement = {
        id: createElementId(),
        kind: "circuit",
        name,
        panelId: mainPanel?.id ?? null,
        phase: nextPhase(),
        breakerRatingA: null,
        hasRcd: !isLight,
      };
      created.push(circuit);
      for (const device of chunk) {
        const target = elements.find((el) => el.id === device.id);
        if (target?.kind === "device") target.circuitId = circuit.id;
      }
    });
  }

  void existingCircuits;
  return { elements: [...elements, ...created] };
}

/**
 * Tự đi dây cho các lộ: nối tủ → thiết bị đầu → nối tiếp các thiết bị gần nhất
 * (đi Manhattan ngang-dọc cho gọn). Dây cũ của các lộ bị ảnh hưởng được thay thế.
 */
export function autoWireCircuits(data: FloorData): FloorData {
  const elements = structuredClone(data.elements) as FloorElement[];
  const circuits = elements.filter(
    (el): el is CircuitElement => el.kind === "circuit",
  );
  const affectedIds = new Set<string>();

  const newWires: FloorData["elements"] = [];
  for (const circuit of circuits) {
    const devices = elements.filter(
      (el): el is DeviceElement => el.kind === "device" && el.circuitId === circuit.id,
    );
    if (devices.length === 0) continue;
    affectedIds.add(circuit.id);

    const panel = elements.find(
      (el): el is DeviceElement =>
        el.kind === "device" && el.deviceType === "panel" && el.id === circuit.panelId,
    );
    const remaining = [...devices];
    let current: DeviceElement | null = panel ?? null;

    while (remaining.length > 0) {
      let nextIndex = 0;
      if (current) {
        const fromPoint = current;
        let bestDist = Infinity;
        remaining.forEach((device, index) => {
          const d = Math.hypot(device.x - fromPoint.x, device.y - fromPoint.y);
          if (d < bestDist) {
            bestDist = d;
            nextIndex = index;
          }
        });
      }
      const next = remaining.splice(nextIndex, 1)[0];
      const start: Point = current ? { x: current.x, y: current.y } : { x: next.x, y: next.y };
      const points: Point[] = [start];
      if (current && (current.x !== next.x || current.y !== next.y)) {
        points.push({ x: next.x, y: start.y });
      }
      points.push({ x: next.x, y: next.y });
      const deduped = points.filter(
        (p, i) => i === 0 || Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y) > 0,
      );
      if (deduped.length >= 2) {
        newWires.push({
          id: createElementId(),
          kind: "wire",
          points: deduped,
          circuit: circuit.name,
          phase: circuit.phase,
          loadW: 0,
          circuitId: circuit.id,
          fromDeviceId: current?.id ?? null,
          toDeviceId: next.id,
          routeHeightMm: CFG.defaultRouteHeightMm,
        });
      }
      current = next;
    }
  }

  const kept = elements.filter(
    (el) => !(el.kind === "wire" && el.circuitId && affectedIds.has(el.circuitId)),
  );
  return { elements: [...kept, ...newWires] };
}

export function autoLayoutCircuits(data: FloorData): FloorData {
  return autoWireCircuits(autoAssignCircuits(data));
}

export type FloorIssue = {
  level: "error" | "warning";
  message: string;
  elementId?: string;
};

/** Kiểm tra lỗi/phòng ngừa trước khi xuất hồ sơ. */
export function validateFloorData(data: FloorData): FloorIssue[] {
  const issues: FloorIssue[] = [];
  const byId = new Map(data.elements.map((el) => [el.id, el]));
  const circuits = data.elements.filter(
    (el): el is CircuitElement => el.kind === "circuit",
  );
  const circuitIds = new Set(circuits.map((c) => c.id));

  for (const element of data.elements) {
    if (element.kind === "device" && element.powerW > 0 && !element.circuitId) {
      issues.push({
        level: "error",
        message: `Thiết bị “${element.label || deviceCatalogItem(element.deviceType).label}” chưa thuộc lộ nào.`,
        elementId: element.id,
      });
    }
    if (
      element.kind === "device" &&
      element.circuitId &&
      !circuitIds.has(element.circuitId)
    ) {
      issues.push({
        level: "error",
        message: `Thiết bị “${element.label}” thuộc lộ không tồn tại.`,
        elementId: element.id,
      });
    }
    if (element.kind === "wire") {
      if (element.fromDeviceId && !byId.has(element.fromDeviceId)) {
        issues.push({ level: "error", message: "Dây có đầu nối tới thiết bị đã bị xoá.", elementId: element.id });
      }
      if (element.toDeviceId && !byId.has(element.toDeviceId)) {
        issues.push({ level: "error", message: "Dây có đầu nối tới thiết bị đã bị xoá.", elementId: element.id });
      }
      if (!element.circuitId) {
        issues.push({ level: "warning", message: "Có dây chưa thuộc lộ nào.", elementId: element.id });
      }
    }
    if (element.kind === "circuit" && !element.panelId) {
      issues.push({
        level: "warning",
        message: `Lộ “${element.name}” chưa thuộc tủ điện nào.`,
        elementId: element.id,
      });
    }
  }

  const calculations = calculateCircuits(data);
  for (const calc of calculations) {
    for (const warning of calc.warnings) {
      // Đã có mục riêng ở trên cho "chưa thuộc tủ" và "chưa có thiết bị" (qua thiết bị).
      if (warning.includes("chưa thuộc tủ")) continue;
      issues.push({ level: "warning", message: `${calc.circuit}: ${warning}`, elementId: calc.circuitId });
    }
  }

  return issues;
}
