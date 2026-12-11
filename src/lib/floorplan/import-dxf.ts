import {
  createElementId,
  deviceCatalogItem,
  type DeviceType,
  type FloorData,
  type Point,
} from "./model";

/**
 * Nhập DXF (subset thực dụng) — module thuần TS.
 * Hỗ trợ: LINE, LWPOLYLINE, CIRCLE, INSERT, TEXT/MTEXT (bỏ qua nội dung,
 * chỉ thống kê). Tường được nối chuỗi các đoạn thẳng liên thông đầu–cuối.
 * Tọa độ được quy về milimét theo $INSUNITS trong HEADER (mặc định coi là mm).
 */

export type DxfImportResult = {
  data: FloorData;
  unit: string;
  unitScaleToMm: number;
  stats: { walls: number; devices: number; skippedEntities: number };
};

const UNIT_SCALE: Record<number, { label: string; scale: number }> = {
  1: { label: "inch", scale: 25.4 },
  2: { label: "feet", scale: 304.8 },
  4: { label: "mm", scale: 1 },
  5: { label: "cm", scale: 10 },
  6: { label: "m", scale: 1000 },
};

type Pair = { code: number; value: string };

function parsePairs(text: string): Pair[] {
  const lines = text.split(/\r\n|\r|\n/);
  const pairs: Pair[] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = Number(lines[i].trim());
    if (!Number.isFinite(code)) continue;
    pairs.push({ code, value: lines[i + 1] });
  }
  return pairs;
}

function groupValue(pairs: Pair[], code: number): string | undefined {
  return pairs.find((pair) => pair.code === code)?.value.trim();
}

function groupNumber(pairs: Pair[], code: number): number | undefined {
  const raw = groupValue(pairs, code);
  if (raw === undefined) return undefined;
  const num = Number(raw);
  return Number.isFinite(num) ? num : undefined;
}

function chainSegments(segments: { a: Point; b: Point }[], tolerance = 1): Point[][] {
  const used = new Array<boolean>(segments.length).fill(false);
  const chains: Point[][] = [];

  const samePoint = (p: Point, q: Point) =>
    Math.abs(p.x - q.x) <= tolerance && Math.abs(p.y - q.y) <= tolerance;

  for (let i = 0; i < segments.length; i += 1) {
    if (used[i]) continue;
    used[i] = true;
    const chain: Point[] = [segments[i].a, segments[i].b];

    let extended = true;
    while (extended) {
      extended = false;
      const head = chain[chain.length - 1];
      const tail = chain[0];
      for (let j = 0; j < segments.length; j += 1) {
        if (used[j]) continue;
        const seg = segments[j];
        if (samePoint(head, seg.a)) {
          chain.push(seg.b);
          used[j] = true;
          extended = true;
        } else if (samePoint(head, seg.b)) {
          chain.push(seg.a);
          used[j] = true;
          extended = true;
        } else if (samePoint(tail, seg.b)) {
          chain.unshift(seg.a);
          used[j] = true;
          extended = true;
        } else if (samePoint(tail, seg.a)) {
          chain.unshift(seg.b);
          used[j] = true;
          extended = true;
        }
      }
    }
    if (chain.length >= 2) chains.push(chain);
  }
  return chains;
}

function deviceTypeFromBlockName(blockName: string, layer: string): DeviceType {
  const haystack = `${blockName} ${layer}`.toUpperCase();
  if (/(SOCKET|OCAM|O_CAM|PLUG)/.test(haystack)) return "socket";
  if (/(SWITCH|CONGTAC|CONG_TAC)/.test(haystack)) return "switch";
  if (/(LIGHT|DENTRAN|DEN_TRAN|CEILING)/.test(haystack)) return "light-ceiling";
  if (/(FAN|QUAT)/.test(haystack)) return "fan";
  if (/(AC|DIEUHOA|DIEU_HOA)/.test(haystack)) return "ac";
  if (/(BREAKER|APTOMAT|CB)/.test(haystack)) return "breaker";
  if (/(WALLLIGHT|DENTUONG|DEN_TUONG)/.test(haystack)) return "light-wall";
  return "panel";
}

export function parseDxfToFloorData(text: string): DxfImportResult {
  const pairs = parsePairs(text);

  let insUnits: number | undefined;
  for (let i = 0; i < pairs.length - 2; i += 1) {
    if (pairs[i].code === 9 && pairs[i].value.trim() === "$INSUNITS" && pairs[i + 1].code === 70) {
      insUnits = Number(pairs[i + 1].value);
    }
  }
  const unitInfo = (insUnits !== undefined && UNIT_SCALE[insUnits]) || { label: "mm", scale: 1 };
  const scale = unitInfo.scale;
  const toMm = (p: Point): Point => ({ x: p.x * scale, y: p.y * scale });

  const entitiesIndex = pairs.findIndex(
    (pair, i) => pair.code === 2 && pair.value.trim() === "ENTITIES" && pairs[i - 1]?.value.trim() === "SECTION",
  );
  const entityPairs = entitiesIndex >= 0 ? pairs.slice(entitiesIndex + 1) : pairs;

  type RawEntity = { type: string; pairs: Pair[] };
  const rawEntities: RawEntity[] = [];
  let current: RawEntity | null = null;
  for (const pair of entityPairs) {
    if (pair.code === 0) {
      if (pair.value.trim() === "ENDSEC") break;
      if (current) rawEntities.push(current);
      current = { type: pair.value.trim(), pairs: [] };
    } else if (current) {
      current.pairs.push(pair);
    }
  }
  if (current) rawEntities.push(current);

  const wallSegments: { a: Point; b: Point }[] = [];
  const devices: FloorData["elements"] = [];
  let skipped = 0;

  for (const entity of rawEntities) {
    const layer = groupValue(entity.pairs, 8) ?? "";
    if (entity.type === "LINE") {
      const a = toMm({ x: groupNumber(entity.pairs, 10) ?? 0, y: groupNumber(entity.pairs, 20) ?? 0 });
      const b = toMm({ x: groupNumber(entity.pairs, 11) ?? 0, y: groupNumber(entity.pairs, 21) ?? 0 });
      wallSegments.push({ a, b });
    } else if (entity.type === "LWPOLYLINE") {
      const xs = entity.pairs.filter((p) => p.code === 10).map((p) => Number(p.value));
      const ys = entity.pairs.filter((p) => p.code === 20).map((p) => Number(p.value));
      const closed = ((groupNumber(entity.pairs, 70) ?? 0) & 1) === 1;
      const pts: Point[] = xs.map((x, i) => toMm({ x, y: ys[i] ?? 0 }));
      const limit = closed ? pts.length : pts.length - 1;
      for (let i = 0; i < limit; i += 1) {
        wallSegments.push({ a: pts[i], b: pts[(i + 1) % pts.length] });
      }
      void layer;
    } else if (entity.type === "CIRCLE") {
      const center = toMm({
        x: groupNumber(entity.pairs, 10) ?? 0,
        y: groupNumber(entity.pairs, 20) ?? 0,
      });
      const radius = (groupNumber(entity.pairs, 40) ?? 150) * scale;
      devices.push({
        id: createElementId(),
        kind: "device",
        deviceType: "light-ceiling",
        x: center.x,
        y: center.y,
        w: Math.round(radius * 2),
        h: Math.round(radius * 2),
        rotation: 0,
        label: "Đèn trần (nhập từ DXF)",
        powerW: deviceCatalogItem("light-ceiling").powerW,
        voltageV: deviceCatalogItem("light-ceiling").voltageV,
        powerFactor: deviceCatalogItem("light-ceiling").powerFactor,
        mountingHeightMm: deviceCatalogItem("light-ceiling").mountingHeightMm,
        circuitId: null,
      });
    } else if (entity.type === "INSERT") {
      const blockName = groupValue(entity.pairs, 2) ?? "";
      const point = toMm({
        x: groupNumber(entity.pairs, 10) ?? 0,
        y: groupNumber(entity.pairs, 20) ?? 0,
      });
      const deviceType = deviceTypeFromBlockName(blockName, layer);
      devices.push({
        id: createElementId(),
        kind: "device",
        deviceType,
        x: point.x,
        y: point.y,
        w: 200,
        h: 200,
        rotation: groupNumber(entity.pairs, 50) ?? 0,
        label: blockName || "Thiết bị (nhập từ DXF)",
        powerW: deviceCatalogItem(deviceType).powerW,
        voltageV: deviceCatalogItem(deviceType).voltageV,
        powerFactor: deviceCatalogItem(deviceType).powerFactor,
        mountingHeightMm: deviceCatalogItem(deviceType).mountingHeightMm,
        circuitId: null,
      });
    } else {
      skipped += 1;
    }
  }

  const walls = chainSegments(wallSegments).map((points) => ({
    id: createElementId(),
    kind: "wall" as const,
    points,
    thickness: 200,
  }));

  return {
    data: { elements: [...walls, ...devices] },
    unit: unitInfo.label,
    unitScaleToMm: scale,
    stats: { walls: walls.length, devices: devices.length, skippedEntities: skipped },
  };
}
