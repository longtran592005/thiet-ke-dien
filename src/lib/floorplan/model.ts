/**
 * Mô hình dữ liệu mặt bằng (thuần TypeScript — không phụ thuộc UI/DB).
 * Mọi kích thước đều theo milimét (mm) trong hệ toạ độ mặt bằng.
 */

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
  | "breaker";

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
};

export type WireElement = {
  id: string;
  kind: "wire";
  points: Point[];
  /** Tên lộ (vd. "Lộ 1 — chiếu sáng phòng khách"), do người dùng đặt. */
  circuit: string;
  phase: Phase | "";
  /** Công suất dự kiến của lộ (W) — nhập tay để tham chiếu, tính toán ở Phần 3. */
  loadW: number;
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

export type FloorElement = WallElement | DoorElement | WindowElement | DeviceElement | WireElement | ImageElement;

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
};

export const DEVICE_CATALOG: DeviceCatalogItem[] = [
  { type: "socket", label: "Ổ cắm", w: 120, h: 120, glyph: "O" },
  { type: "switch", label: "Công tắc", w: 120, h: 120, glyph: "S" },
  { type: "light-ceiling", label: "Đèn trần", w: 280, h: 280, glyph: "◯" },
  { type: "light-wall", label: "Đèn tường", w: 180, h: 90, glyph: "D" },
  { type: "fan", label: "Quạt trần", w: 1200, h: 1200, glyph: "Q" },
  { type: "ac", label: "Điều hoà", w: 800, h: 280, glyph: "ĐH" },
  { type: "panel", label: "Tủ điện (tủ phân phối)", w: 600, h: 400, glyph: "TB" },
  { type: "breaker", label: "Aptomat nhánh", w: 140, h: 200, glyph: "CB" },
];

export function deviceCatalogItem(type: DeviceType): DeviceCatalogItem {
  return DEVICE_CATALOG.find((item) => item.type === type) ?? DEVICE_CATALOG[0];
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
  const copies: FloorElement[] = [];
  for (const id of ids) {
    const source = elements.find((element) => element.id === id);
    if (!source) continue;
    const copy = translateElement(structuredClone(source), offsetMm, offsetMm);
    copy.id = createElementId();
    copies.push(copy);
  }
  return copies;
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
    } else if (element.kind === "device" || element.kind === "image") {
      minX = Math.min(minX, element.x - element.w / 2);
      minY = Math.min(minY, element.y - element.h / 2);
      maxX = Math.max(maxX, element.x + element.w / 2);
      maxY = Math.max(maxY, element.y + element.h / 2);
    } else {
      minX = Math.min(minX, element.x - element.width / 2);
      minY = Math.min(minY, element.y - 100);
      maxX = Math.max(maxX, element.x + element.width / 2);
      maxY = Math.max(maxY, element.y + 100);
    }
  }

  return { minX, minY, maxX, maxY };
}
