/**
 * Mô hình dữ liệu mặt bằng (thuần TypeScript — không phụ thuộc UI/DB).
 * Mọi kích thước đều theo milimét (mm) trong hệ toạ độ mặt bằng.
 */

import { ELECTRICAL_CONFIG } from "@/config/electrical";

export type Point = { x: number; y: number };

export type Phase = "A" | "B" | "C" | "3P";

export type WallElement = {
  id: string;
  kind: "wall";
  points: Point[];
  /** Độ dày tường (mm), chỉ để hiển thị/xuất hồ sơ. */
  thickness: number;
};

type OpeningBase = {
  id: string;
  /** Tâm của cửa/sổ trên mặt bằng (mm). */
  x: number;
  y: number;
  /** Chiều rộng thông thuỷ (mm). */
  width: number;
  /** Góc xoay (độ), 0 = hướng sang phải. */
  angle: number;
  /** Tường chủ (nếu gắn vào tường), null = đặt tự do. */
  hostWallId: string | null;
};

export type DoorElement = OpeningBase & { kind: "door" };

export type WindowElement = OpeningBase & { kind: "window" };

export type OpeningElement = DoorElement | WindowElement;

export type DeviceType =
  | "socket"
  | "switch"
  | "light-ceiling"
  | "light-wall"
  | "fan"
  | "ac"
  | "panel"
  | "breaker"
  | "tv"
  | "fridge"
  | "washer"
  | "water-heater"
  | "cooktop"
  | "motor"
  | "bed"
  | "desk"
  | "chair"
  | "sofa"
  | "wardrobe"
  | "toilet"
  | "sink"
  | "shower"
  | "table"
  | "custom";

export type DeviceElement = {
  id: string;
  kind: "device";
  deviceType: DeviceType;
  /** Tâm thiết bị (mm). */
  x: number;
  y: number;
  /** Ký hiệu trên bản vẽ (mm). */
  w: number;
  h: number;
  rotation: number;
  label: string;
  /** Công suất định mức (W) — nguồn của mọi tính toán tải theo lộ. */
  powerW: number;
  /** Điện áp định mức (V). */
  voltageV: number;
  /** Hệ số công suất cosφ. */
  powerFactor: number;
  /** Độ cao lắp đặt so với sàn (mm) — dùng tính đoạn lên/xuống tường của dây. */
  mountingHeightMm: number;
  /** Lộ mà thiết bị thuộc về; null = chưa gán lộ. */
  circuitId: string | null;
  /** Chỉ tủ điện: hệ số đồng thời áp cho tổng tải của tủ. */
  demandFactor?: number;
  /** Chỉ tủ điện: tủ cha cấp nguồn; null = tủ tổng. */
  parentPanelId?: string | null;
};

export type CircuitElement = {
  id: string;
  kind: "circuit";
  name: string;
  /** Id thiết bị tủ điện mà lộ thuộc về; null = chưa gán tủ. */
  panelId: string | null;
  phase: Phase | "";
  /** Aptomat chọn tay (A); null = tự chọn theo dòng tính. */
  breakerRatingA: number | null;
  /** Có bảo vệ dòng rò RCD cho lộ này hay không. */
  hasRcd: boolean;
  /**
   * Tổng tải nhập tay từ bản vẽ cũ (trước khi tải tính theo thiết bị).
   * Chỉ dùng làm dự phòng khi lộ chưa có thiết bị nào — không mất dữ liệu cũ.
   */
  legacyLoadW?: number;
};

export type WireElement = {
  id: string;
  kind: "wire";
  points: Point[];
  /** Tên hiển thị cũ (để tương thích) — tên lộ chính thức nằm ở CircuitElement. */
  circuit: string;
  phase: Phase | "";
  /** @deprecated Từ Đợt 1 tải tính theo thiết bị trong lộ; giữ để chuyển đổi dữ liệu cũ. */
  loadW: number;
  /** Lộ mà dây thuộc về; null = chưa gán. */
  circuitId: string | null;
  /** Thiết bị đầu dây (đi theo khi kéo thiết bị); null = đầu tự do. */
  fromDeviceId: string | null;
  /** Thiết bị cuối dây; null = đầu tự do. */
  toDeviceId: string | null;
  /** Cao độ đi dây trên tường (mm) để tính đoạn lên/xuống. */
  routeHeightMm: number;
};

export type ImageElement = {
  id: string;
  kind: "image";
  /** Tâm ảnh (mm). */
  x: number;
  y: number;
  /** Kích thước hiển thị trên mặt bằng (mm) — hiệu chỉnh bằng bề rộng thật. */
  w: number;
  h: number;
  rotation: number;
  /** Data URL (ảnh đã thu nhỏ phía client) hoặc URL ảnh. */
  src: string;
  name: string;
};

export type RoomElement = {
  id: string;
  kind: "room";
  /** Tâm hình chữ nhật phòng (mm). */
  x: number;
  y: number;
  /** Kích thước phòng (mm) — diện tích suy ra từ w×h. */
  w: number;
  h: number;
  name: string;
};

export type FloorElement = WallElement | DoorElement | WindowElement | DeviceElement | WireElement | ImageElement | CircuitElement | RoomElement;

export type FloorData = {
  elements: FloorElement[];
};

export const EMPTY_FLOOR_DATA: FloorData = { elements: [] };

export type DeviceCatalogItem = {
  type: DeviceType;
  label: string;
  w: number;
  h: number;
  glyph: string;
  category: "dien" | "noithat";
  powerW: number;
  voltageV: number;
  powerFactor: number;
  mountingHeightMm: number;
};

function catalogDefaults(type: DeviceType) {
  return (
    ELECTRICAL_CONFIG.deviceDefaults[type] ?? {
      powerW: 0,
      voltageV: ELECTRICAL_CONFIG.voltageSinglePhaseV,
      powerFactor: ELECTRICAL_CONFIG.powerFactorDefault,
      mountingHeightMm: 300,
    }
  );
}

export const DEVICE_CATALOG: DeviceCatalogItem[] = (
  [
    { type: "socket", label: "Ổ cắm", w: 120, h: 120, glyph: "O" },
    { type: "switch", label: "Công tắc", w: 120, h: 120, glyph: "S" },
    { type: "light-ceiling", label: "Đèn trần", w: 280, h: 280, glyph: "◯" },
    { type: "light-wall", label: "Đèn tường", w: 180, h: 90, glyph: "D" },
    { type: "fan", label: "Quạt trần", w: 1200, h: 1200, glyph: "Q" },
    { type: "ac", label: "Điều hoà", w: 800, h: 280, glyph: "ĐH" },
    { type: "panel", label: "Tủ điện (tủ phân phối)", w: 600, h: 400, glyph: "TB" },
    { type: "breaker", label: "Aptomat nhánh", w: 140, h: 200, glyph: "CB" },
    { type: "tv", label: "Tivi", w: 1200, h: 200, glyph: "TV" },
    { type: "fridge", label: "Tủ lạnh", w: 700, h: 700, glyph: "TL" },
    { type: "washer", label: "Máy giặt", w: 600, h: 600, glyph: "MG" },
    { type: "water-heater", label: "Bình nóng lạnh", w: 600, h: 400, glyph: "BNL" },
    { type: "cooktop", label: "Bếp từ/điện", w: 600, h: 600, glyph: "BT" },
    { type: "motor", label: "Động cơ/máy sản xuất", w: 500, h: 500, glyph: "M" },
  ] as const
).map((item) => ({
  category: "dien" as const,
  ...item,
  ...catalogDefaults(item.type),
}));

export function deviceCatalogItem(type: DeviceType): DeviceCatalogItem {
  return (
    DEVICE_CATALOG.find((item) => item.type === type) ??
    FURNITURE_CATALOG.find((item) => item.type === type) ??
    DEVICE_CATALOG[0]
  );
}

export const FURNITURE_CATALOG: DeviceCatalogItem[] = (
  [
    { type: "bed", label: "Giường", w: 1600, h: 2000, glyph: "G" },
    { type: "desk", label: "Bàn làm việc", w: 1200, h: 600, glyph: "B" },
    { type: "chair", label: "Ghế", w: 450, h: 450, glyph: "Gh" },
    { type: "sofa", label: "Sofa", w: 2000, h: 900, glyph: "SF" },
    { type: "wardrobe", label: "Tủ quần áo", w: 1800, h: 600, glyph: "TA" },
    { type: "toilet", label: "Bồn cầu (WC)", w: 700, h: 450, glyph: "WC" },
    { type: "sink", label: "Lavabo", w: 600, h: 500, glyph: "Lv" },
    { type: "shower", label: "Buồng tắm sen", w: 800, h: 800, glyph: "ST" },
    { type: "table", label: "Bàn ăn", w: 1600, h: 900, glyph: "BA" },
  ] as const
).map((item) => ({
  category: "noithat" as const,
  ...item,
  ...catalogDefaults(item.type),
}));

export function roomAreaM2(room: RoomElement): number {
  return (room.w * room.h) / 1_000_000;
}

export function createElementId(): string {
  return crypto.randomUUID();
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function segmentLength(a: Point, b: Point): number {
  return distance(a, b);
}

export function polylineLength(points: Point[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += distance(points[i - 1], points[i]);
  }
  return total;
}

type SegmentProjection = { point: Point; t: number; distance: number };

export function pointToSegment(p: Point, a: Point, b: Point): SegmentProjection {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq === 0) {
    return { point: { ...a }, t: 0, distance: distance(p, a) };
  }
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq));
  const point = { x: a.x + t * dx, y: a.y + t * dy };
  return { point, t, distance: distance(p, point) };
}

export function snapPoint(point: Point, gridMm: number, enabled: boolean): Point {
  if (!enabled || gridMm <= 0) return { x: Math.round(point.x), y: Math.round(point.y) };
  return {
    x: Math.round(point.x / gridMm) * gridMm,
    y: Math.round(point.y / gridMm) * gridMm,
  };
}

/**
 * Đặt cửa/sổ lên đoạn tường gần nhất (nếu điểm bấm gần tường).
 * Trả về tâm đã chiếu lên tường, góc theo hướng đoạn tường.
 */
export function placeOpeningOnWalls(
  point: Point,
  walls: WallElement[],
  width: number,
  maxSnapMm = 800,
): Pick<OpeningElement, "x" | "y" | "angle" | "hostWallId"> {
  let best: { point: Point; angle: number; wallId: string; distance: number } | null = null;

  for (const wall of walls) {
    for (let i = 1; i < wall.points.length; i += 1) {
      const a = wall.points[i - 1];
      const b = wall.points[i];
      const projection = pointToSegment(point, a, b);
      if (!best || projection.distance < best.distance) {
        best = {
          point: projection.point,
          angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI,
          wallId: wall.id,
          distance: projection.distance,
        };
      }
    }
  }

  if (best && best.distance <= maxSnapMm) {
    return { x: best.point.x, y: best.point.y, angle: best.angle, hostWallId: best.wallId };
  }
  void width;
  return { x: point.x, y: point.y, angle: 0, hostWallId: null };
}

export function rotatePointAround(point: Point, center: Point, degrees: number): Point {
  const rad = (degrees * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  return { x: center.x + dx * cos - dy * sin, y: center.y + dx * sin + dy * cos };
}

export function elementCenter(element: FloorElement): Point {
  if (element.kind === "circuit") return { x: 0, y: 0 };
  if (element.kind === "wall" || element.kind === "wire") {
    const sum = element.points.reduce(
      (acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }),
      { x: 0, y: 0 },
    );
    const n = Math.max(1, element.points.length);
    return { x: sum.x / n, y: sum.y / n };
  }
  return { x: element.x, y: element.y };
}

export function rotateElement(element: FloorElement, degrees: number): FloorElement {
  if (element.kind === "circuit" || element.kind === "room") return element;
  const center = elementCenter(element);
  if (element.kind === "wall" || element.kind === "wire") {
    return {
      ...element,
      points: element.points.map((p) => rotatePointAround(p, center, degrees)),
    };
  }
  if (element.kind === "device") {
    const rotated = rotatePointAround({ x: element.x, y: element.y }, center, degrees);
    return { ...element, x: rotated.x, y: rotated.y, rotation: (element.rotation + degrees) % 360 };
  }
  if (element.kind === "image") {
    return { ...element, rotation: (element.rotation + degrees) % 360 };
  }
  const rotated = rotatePointAround({ x: element.x, y: element.y }, center, degrees);
  return { ...element, x: rotated.x, y: rotated.y, angle: (element.angle + degrees) % 360 };
}

export function translateElement(element: FloorElement, dx: number, dy: number): FloorElement {
  if (element.kind === "circuit") return element;
  if (element.kind === "wall" || element.kind === "wire") {
    return { ...element, points: element.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) };
  }
  return { ...element, x: element.x + dx, y: element.y + dy };
}

export function duplicateElements(
  elements: FloorElement[],
  ids: string[],
  offsetMm = 200,
): FloorElement[] {
  const idMap = new Map<string, string>();
  for (const id of ids) {
    if (elements.some((element) => element.id === id)) idMap.set(id, createElementId());
  }

  const copies: FloorElement[] = [];
  for (const id of ids) {
    const source = elements.find((element) => element.id === id);
    if (!source) continue;
    const copy = translateElement(structuredClone(source), offsetMm, offsetMm);
    copy.id = idMap.get(id) ?? createElementId();
    if (copy.kind === "device") {
      if (copy.circuitId && idMap.has(copy.circuitId)) copy.circuitId = idMap.get(copy.circuitId) ?? null;
      if (copy.parentPanelId && idMap.has(copy.parentPanelId)) {
        copy.parentPanelId = idMap.get(copy.parentPanelId) ?? null;
      }
    }
    if (copy.kind === "circuit" && copy.panelId && idMap.has(copy.panelId)) {
      copy.panelId = idMap.get(copy.panelId) ?? null;
    }
    if (copy.kind === "wire") {
      copy.fromDeviceId =
        copy.fromDeviceId && idMap.has(copy.fromDeviceId) ? idMap.get(copy.fromDeviceId) ?? null : copy.fromDeviceId;
      copy.toDeviceId =
        copy.toDeviceId && idMap.has(copy.toDeviceId) ? idMap.get(copy.toDeviceId) ?? null : copy.toDeviceId;
      if (copy.circuitId && idMap.has(copy.circuitId)) copy.circuitId = idMap.get(copy.circuitId) ?? null;
    }
    copies.push(copy);
  }
  return copies;
}

/**
 * Dịch chuyển các phần tử đã chọn; dây nối tới thiết bị bị kéo sẽ đi theo ở
 * đầu mút gắn với thiết bị đó (điểm giữa giữ nguyên nên dây co giãn theo).
 */
export function translateElementsWithAttachments(
  elements: FloorElement[],
  ids: string[],
  dx: number,
  dy: number,
): FloorElement[] {
  const moved = new Set(ids);
  return elements.map((element) => {
    if (moved.has(element.id)) return translateElement(element, dx, dy);
    if (element.kind !== "wire") return element;
    const points = element.points.map((point, index) => {
      const isFrom = index === 0 && element.fromDeviceId && moved.has(element.fromDeviceId);
      const isTo =
        index === element.points.length - 1 &&
        element.toDeviceId &&
        moved.has(element.toDeviceId);
      return isFrom || isTo ? { x: point.x + dx, y: point.y + dy } : point;
    });
    return { ...element, points };
  });
}

/**
 * Các đoạn tường còn nhìn thấy sau khi khoét lỗ cửa gắn trên tường đó.
 * Khoảng cửa được tính theo chiều dài tích luỹ dọc tim tường.
 */
export function wallVisibleSegments(
  wall: WallElement,
  openings: (DoorElement | WindowElement)[],
): { a: Point; b: Point }[] {
  const cuts: { from: number; to: number }[] = [];
  let total = 0;
  const cumulative: number[] = [0];
  for (let i = 1; i < wall.points.length; i += 1) {
    total += distance(wall.points[i - 1], wall.points[i]);
    cumulative.push(total);
  }

  for (const opening of openings) {
    if (opening.hostWallId !== wall.id) continue;
    // Chiếu tâm cửa lên tim tường để tìm vị trí dọc theo chiều dài.
    let bestAlong = 0;
    let bestDist = Infinity;
    for (let i = 1; i < wall.points.length; i += 1) {
      const projection = pointToSegment(
        { x: opening.x, y: opening.y },
        wall.points[i - 1],
        wall.points[i],
      );
      if (projection.distance < bestDist) {
        bestDist = projection.distance;
        bestAlong = cumulative[i - 1] + projection.t * distance(wall.points[i - 1], wall.points[i]);
      }
    }
    cuts.push({
      from: Math.max(0, bestAlong - opening.width / 2),
      to: Math.min(total, bestAlong + opening.width / 2),
    });
  }

  if (cuts.length === 0 || total === 0) {
    const segments: { a: Point; b: Point }[] = [];
    for (let i = 1; i < wall.points.length; i += 1) {
      segments.push({ a: wall.points[i - 1], b: wall.points[i] });
    }
    return segments;
  }

  cuts.sort((a, b) => a.from - b.from);
  const pointAt = (along: number): Point => {
    for (let i = 1; i < wall.points.length; i += 1) {
      if (along <= cumulative[i]) {
        const segLen = cumulative[i] - cumulative[i - 1];
        const t = segLen === 0 ? 0 : (along - cumulative[i - 1]) / segLen;
        return {
          x: wall.points[i - 1].x + (wall.points[i].x - wall.points[i - 1].x) * t,
          y: wall.points[i - 1].y + (wall.points[i].y - wall.points[i - 1].y) * t,
        };
      }
    }
    return wall.points[wall.points.length - 1];
  };

  const visible: { a: Point; b: Point }[] = [];
  let cursor = 0;
  for (const cut of cuts) {
    if (cut.from > cursor) visible.push({ a: pointAt(cursor), b: pointAt(cut.from) });
    cursor = Math.max(cursor, cut.to);
  }
  if (cursor < total) visible.push({ a: pointAt(cursor), b: pointAt(total) });
  return visible.filter((seg) => distance(seg.a, seg.b) > 1);
}

/** Đối xứng các phần tử đã chọn qua trục đứng tại tâm hình bao của chúng. */
export function mirrorElements(
  elements: FloorElement[],
  ids: string[],
): FloorElement[] {
  const selected = elements.filter((el) => ids.includes(el.id));
  if (selected.length === 0) return elements;
  const centers = selected.map(elementCenter);
  const cx = (Math.min(...centers.map((c) => c.x)) + Math.max(...centers.map((c) => c.x))) / 2;
  const mirrorX = (x: number) => 2 * cx - x;

  return elements.map((element) => {
    if (!ids.includes(element.id)) return element;
    if (element.kind === "wall" || element.kind === "wire") {
      return { ...element, points: element.points.map((p) => ({ x: mirrorX(p.x), y: p.y })) };
    }
    if (element.kind === "device" || element.kind === "image") {
      return { ...element, x: mirrorX(element.x), rotation: (180 - element.rotation) % 360 };
    }
    if (element.kind === "room") {
      return { ...element, x: mirrorX(element.x) };
    }
    if (element.kind === "door" || element.kind === "window") {
      return { ...element, x: mirrorX(element.x), angle: 180 - element.angle };
    }
    return element;
  });
}

export type AlignMode = "left" | "top";

/** Căn tâm các phần tử đã chọn về một hàng dọc (trái nhất) hoặc hàng ngang (trên nhất). */
export function alignElements(
  elements: FloorElement[],
  ids: string[],
  mode: AlignMode,
): FloorElement[] {
  const selected = elements.filter((el) => ids.includes(el.id) && el.kind !== "circuit");
  if (selected.length === 0) return elements;
  const centers = selected.map(elementCenter);
  const targetX = Math.min(...centers.map((c) => c.x));
  const targetY = Math.min(...centers.map((c) => c.y));

  return elements.map((element) => {
    if (!ids.includes(element.id) || element.kind === "circuit") return element;
    const center = elementCenter(element);
    const dx = mode === "left" ? targetX - center.x : 0;
    const dy = mode === "top" ? targetY - center.y : 0;
    return translateElement(element, dx, dy);
  });
}

export const CIRCUIT_COLORS = [
  "#cf4b4b",
  "#2b93b8",
  "#e8a13a",
  "#2f9b6d",
  "#7c5cbf",
  "#d14d8f",
  "#3f7fbf",
  "#8a94a6",
];

export function circuitColor(circuitId: string | null, circuits: CircuitElement[]): string {
  if (!circuitId) return "#8a94a6";
  const index = circuits.findIndex((circuit) => circuit.id === circuitId);
  if (index < 0) return "#8a94a6";
  return CIRCUIT_COLORS[index % CIRCUIT_COLORS.length] ?? "#8a94a6";
}

/** Chiều dài dây đầy đủ (mm): đoạn trên mặt bằng + đoạn lên/xuống tường tới cao độ đi dây. */
export function wireLengthMm(wire: WireElement, elements: FloorElement[]): number {
  const planMm = polylineLength(wire.points);
  const byId = new Map(elements.map((el) => [el.id, el]));
  const mountOf = (deviceId: string | null): number => {
    const device = deviceId ? byId.get(deviceId) : undefined;
    return device?.kind === "device" ? device.mountingHeightMm : 300;
  };
  const route = wire.routeHeightMm || ELECTRICAL_CONFIG.defaultRouteHeightMm;
  const up = Math.max(0, route - mountOf(wire.fromDeviceId));
  const down = Math.max(0, route - mountOf(wire.toDeviceId));
  return planMm + up + down;
}

/**
 * Chuyển dữ liệu bản vẽ cũ (trước Đợt 1) sang mô hình mới mà không mất thông tin:
 * - Thiết bị thiếu trường mới → điền mặc định theo loại thiết bị trong cấu hình.
 * - Dây cũ (chưa có circuitId) → gom theo tên lộ + pha thành CircuitElement,
 *   tải nhập tay cũ chuyển vào circuit.legacyLoadW làm dự phòng.
 * Hàm idempotent: chạy lại trên dữ liệu mới không thay đổi gì.
 */
export function migrateFloorData(raw: FloorData): FloorData {
  const elements = structuredClone(raw.elements ?? []) as FloorElement[];
  const createdCircuits: CircuitElement[] = [];
  const legacyGroups = new Map<string, CircuitElement>();

  for (const element of elements) {
    if (element.kind === "device") {
      const defaults = catalogDefaults(element.deviceType);
      element.powerW ??= defaults.powerW;
      element.voltageV ??= defaults.voltageV;
      element.powerFactor ??= defaults.powerFactor;
      element.mountingHeightMm ??= defaults.mountingHeightMm;
      element.circuitId ??= null;
      if (element.deviceType === "panel") {
        element.parentPanelId ??= null;
        element.demandFactor ??= ELECTRICAL_CONFIG.demandFactorDefault;
      }
    }
    if (element.kind === "circuit") {
      element.panelId ??= null;
      element.breakerRatingA ??= null;
      element.hasRcd ??= false;
    }
    if (element.kind === "wire") {
      element.routeHeightMm ||= ELECTRICAL_CONFIG.defaultRouteHeightMm;
      element.fromDeviceId ??= null;
      element.toDeviceId ??= null;
      if (!element.circuitId) {
        const key = `${element.circuit.trim()}|${element.phase}`;
        let circuit = legacyGroups.get(key);
        if (!circuit) {
          circuit = {
            id: createElementId(),
            kind: "circuit",
            name: element.circuit.trim() || `Lộ ${createdCircuits.length + 1}`,
            panelId: null,
            phase: element.phase,
            breakerRatingA: null,
            hasRcd: false,
            legacyLoadW: 0,
          };
          legacyGroups.set(key, circuit);
          createdCircuits.push(circuit);
        }
        element.circuitId = circuit.id;
        circuit.legacyLoadW = (circuit.legacyLoadW ?? 0) + (element.loadW ?? 0);
      }
    }
  }

  return { elements: [...elements, ...createdCircuits] };
}

/** Đổi bề rộng thật của ảnh nền và co giãn chiều cao theo đúng tỷ lệ ảnh. */
export function withImageWidth(element: ImageElement, widthMm: number): ImageElement {
  if (!Number.isFinite(widthMm) || widthMm <= 0 || element.w <= 0) return element;
  const ratio = widthMm / element.w;
  return { ...element, w: widthMm, h: Math.max(10, Math.round(element.h * ratio)) };
}

export function dataBounds(data: FloorData): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = 0;
  let minY = 0;
  let maxX = 8000;
  let maxY = 6000;

  for (const element of data.elements) {
    if (element.kind === "wall" || element.kind === "wire") {
      for (const p of element.points) {
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x);
        maxY = Math.max(maxY, p.y);
      }
    } else if (element.kind === "device" || element.kind === "image" || element.kind === "room") {
      minX = Math.min(minX, element.x - element.w / 2);
      minY = Math.min(minY, element.y - element.h / 2);
      maxX = Math.max(maxX, element.x + element.w / 2);
      maxY = Math.max(maxY, element.y + element.h / 2);
    } else if (element.kind === "door" || element.kind === "window") {
      minX = Math.min(minX, element.x - element.width / 2);
      minY = Math.min(minY, element.y - 100);
      maxX = Math.max(maxX, element.x + element.width / 2);
      maxY = Math.max(maxY, element.y + 100);
    }
  }

  return { minX, minY, maxX, maxY };
}
