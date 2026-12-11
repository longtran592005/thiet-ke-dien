import {
  dataBounds,
  deviceCatalogItem,
  rotatePointAround,
  wallVisibleSegments,
  type FloorData,
  type OpeningElement,
  type Point,
} from "./model";

/**
 * Sinh file DXF (ASCII, AC1009/R12) từ dữ liệu mặt bằng — module thuần TS,
 * không phụ thuộc UI. Đơn vị bản vẽ là milimét ($INSUNITS=4).
 *
 * Cấu trúc: HEADER -> TABLES (layer) -> BLOCKS (ký hiệu thiết bị dùng chung)
 * -> ENTITIES (LINE/ARC/CIRCLE/TEXT/INSERT — sửa được trực tiếp trong AutoCAD).
 * Chữ tiếng Việt được mã hoá dạng \U+XXXX để AutoCAD hiển thị đúng dấu.
 */

export type DxfMeta = {
  projectName?: string;
  floorName?: string;
};

const LAYERS: { name: string; color: number }[] = [
  { name: "TUONG", color: 7 },
  { name: "CUA_DI", color: 5 },
  { name: "CUA_SO", color: 4 },
  { name: "THETBI", color: 3 },
  { name: "DAY_DIEN", color: 1 },
  { name: "GHI_CHU", color: 6 },
];

function fmt(n: number): string {
  const rounded = Math.round(n * 1000) / 1000;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function pair(code: number, value: string | number): string {
  return `${code}\n${typeof value === "number" ? fmt(value) : value}`;
}

function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/** Mã hoá chuỗi cho TEXT trong DXF: ký tự ngoài ASCII thành \U+XXXX. */
export function escapeDxfText(text: string): string {
  let out = "";
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    if (code < 32 || code === 127) continue;
    if (ch === "\\") {
      out += "/";
      continue;
    }
    if (code > 127) {
      out += `\\U+${code.toString(16).toUpperCase().padStart(4, "0")}`;
      continue;
    }
    out += ch;
  }
  return out;
}

function line(layer: string, a: Point, b: Point): string[] {
  if (Math.hypot(b.x - a.x, b.y - a.y) < 1e-9) return [];
  return [
    pair(0, "LINE"),
    pair(8, layer),
    pair(10, a.x),
    pair(20, a.y),
    pair(11, b.x),
    pair(21, b.y),
  ];
}

function text(
  layer: string,
  point: Point,
  height: number,
  content: string,
  rotation = 0,
): string[] {
  return [
    pair(0, "TEXT"),
    pair(8, layer),
    pair(10, point.x),
    pair(20, point.y),
    pair(40, height),
    pair(1, escapeDxfText(content)),
    pair(50, normalizeDeg(rotation)),
  ];
}

function arc(
  layer: string,
  center: Point,
  radius: number,
  startDeg: number,
  endDeg: number,
): string[] {
  return [
    pair(0, "ARC"),
    pair(8, layer),
    pair(10, center.x),
    pair(20, center.y),
    pair(40, radius),
    pair(50, normalizeDeg(startDeg)),
    pair(51, normalizeDeg(endDeg)),
  ];
}

function dirFromAngle(deg: number): Point {
  const rad = (deg * Math.PI) / 180;
  return { x: Math.cos(rad), y: Math.sin(rad) };
}

function offsetPoint(p: Point, dx: number, dy: number): Point {
  return { x: p.x + dx, y: p.y + dy };
}

export function generateDxf(data: FloorData, meta: DxfMeta = {}): string {
  const out: string[] = [];

  // HEADER
  out.push(pair(0, "SECTION"), pair(2, "HEADER"));
  out.push(pair(9, "$ACADVER"), pair(1, "AC1009"));
  out.push(pair(9, "$INSUNITS"), pair(70, 4)); // 4 = millimeters
  out.push(pair(9, "$MEASUREMENT"), pair(70, 1));
  out.push(pair(0, "ENDSEC"));

  // TABLES: LTYPE chuẩn + LAYER của ứng dụng
  out.push(pair(0, "SECTION"), pair(2, "TABLES"));
  out.push(
    pair(0, "TABLE"),
    pair(2, "LTYPE"),
    pair(70, 1),
    pair(0, "LTYPE"),
    pair(2, "Continuous"),
    pair(70, 0),
    pair(3, "Solid line"),
    pair(72, 65),
    pair(73, 0),
    pair(40, 0),
    pair(0, "ENDTAB"),
  );
  out.push(pair(0, "TABLE"), pair(2, "LAYER"), pair(70, LAYERS.length));
  for (const layer of LAYERS) {
    out.push(
      pair(0, "LAYER"),
      pair(2, layer.name),
      pair(70, 0),
      pair(62, layer.color),
      pair(6, "Continuous"),
    );
  }
  out.push(pair(0, "ENDTAB"), pair(0, "ENDSEC"));

  // BLOCKS: ký hiệu thiết bị dùng chung (hình vuông 200x200 + vòng tròn), INSERT theo từng thiết bị
  out.push(pair(0, "SECTION"), pair(2, "BLOCKS"));
  out.push(
    pair(0, "BLOCK"),
    pair(8, "0"),
    pair(2, "THIETBI_CHUNG"),
    pair(70, 0),
    pair(10, 0),
    pair(20, 0),
  );
  const blockRect: Point[] = [
    { x: -100, y: -100 },
    { x: 100, y: -100 },
    { x: 100, y: 100 },
    { x: -100, y: 100 },
  ];
  for (let i = 0; i < 4; i += 1) {
    out.push(...line("0", blockRect[i], blockRect[(i + 1) % 4]));
  }
  out.push(
    pair(0, "CIRCLE"),
    pair(8, "0"),
    pair(10, 0),
    pair(20, 0),
    pair(40, 100),
  );
  out.push(pair(0, "ENDBLK"));
  out.push(pair(0, "ENDSEC"));

  // ENTITIES
  out.push(pair(0, "SECTION"), pair(2, "ENTITIES"));

  const openingsAll = data.elements.filter(
    (el): el is OpeningElement => el.kind === "door" || el.kind === "window",
  );

  for (const element of data.elements) {
    if (element.kind === "wall") {
      const half = element.thickness / 2;
      // Kích thước theo từng đoạn tường: đường kích thước lệch ngoài + nét mốc + chữ số đo.
      for (let i = 1; i < element.points.length; i += 1) {
        const a0 = element.points[i - 1];
        const b0 = element.points[i];
        const len0 = Math.hypot(b0.x - a0.x, b0.y - a0.y);
        if (len0 < 1e-9) continue;
        const nx0 = (-(b0.y - a0.y) / len0) * (half + 350);
        const ny0 = ((b0.x - a0.x) / len0) * (half + 350);
        const da = offsetPoint(a0, nx0, ny0);
        const db = offsetPoint(b0, nx0, ny0);
        out.push(...line("GHI_CHU", da, db));
        const tickA1 = offsetPoint(a0, nx0 * 0.6, ny0 * 0.6);
        const tickA2 = offsetPoint(a0, nx0 * 1.35, ny0 * 1.35);
        const tickB1 = offsetPoint(b0, nx0 * 0.6, ny0 * 0.6);
        const tickB2 = offsetPoint(b0, nx0 * 1.35, ny0 * 1.35);
        out.push(...line("GHI_CHU", tickA1, tickA2));
        out.push(...line("GHI_CHU", tickB1, tickB2));
        const angle0 = (Math.atan2(b0.y - a0.y, b0.x - a0.x) * 180) / Math.PI;
        out.push(
          ...text(
            "GHI_CHU",
            { x: (da.x + db.x) / 2, y: (da.y + db.y) / 2 + 90 },
            160,
            String(Math.round(len0)),
            angle0,
          ),
        );
      }
      for (const seg of wallVisibleSegments(element, openingsAll)) {
        const a = seg.a;
        const b = seg.b;
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        if (len < 1e-9) continue;
        const nx = (-(b.y - a.y) / len) * half;
        const ny = ((b.x - a.x) / len) * half;
        out.push(...line("TUONG", offsetPoint(a, nx, ny), offsetPoint(b, nx, ny)));
        out.push(...line("TUONG", offsetPoint(b, nx, ny), offsetPoint(b, -nx, -ny)));
        out.push(...line("TUONG", offsetPoint(b, -nx, -ny), offsetPoint(a, -nx, -ny)));
        out.push(...line("TUONG", offsetPoint(a, -nx, -ny), offsetPoint(a, nx, ny)));
      }
    } else if (element.kind === "room") {
      const corners = [
        { x: element.x - element.w / 2, y: element.y - element.h / 2 },
        { x: element.x + element.w / 2, y: element.y - element.h / 2 },
        { x: element.x + element.w / 2, y: element.y + element.h / 2 },
        { x: element.x - element.w / 2, y: element.y + element.h / 2 },
      ];
      for (let i = 0; i < 4; i += 1) {
        out.push(...line("GHI_CHU", corners[i], corners[(i + 1) % 4]));
      }
      const area = ((element.w * element.h) / 1_000_000).toFixed(1);
      out.push(
        ...text(
          "GHI_CHU",
          { x: element.x, y: element.y },
          200,
          `${element.name || "Phong"} ${area} m2`,
        ),
      );
    } else if (element.kind === "door") {
      const dir = dirFromAngle(element.angle);
      const perp = { x: -dir.y, y: dir.x };
      const hinge = offsetPoint(
        { x: element.x, y: element.y },
        -dir.x * (element.width / 2),
        -dir.y * (element.width / 2),
      );
      const other = offsetPoint(hinge, dir.x * element.width, dir.y * element.width);
      const leafEnd = offsetPoint(hinge, perp.x * element.width, perp.y * element.width);
      out.push(...line("CUA_DI", hinge, other));
      out.push(...line("CUA_DI", hinge, leafEnd));
      out.push(...arc("CUA_DI", hinge, element.width, element.angle, element.angle + 90));
    } else if (element.kind === "window") {
      const dir = dirFromAngle(element.angle);
      const perp = { x: -dir.y, y: dir.x };
      for (const offset of [-60, 0, 60]) {
        const a = offsetPoint(
          { x: element.x, y: element.y },
          -dir.x * (element.width / 2) + perp.x * offset,
          -dir.y * (element.width / 2) + perp.y * offset,
        );
        const b = offsetPoint(
          { x: element.x, y: element.y },
          dir.x * (element.width / 2) + perp.x * offset,
          dir.y * (element.width / 2) + perp.y * offset,
        );
        out.push(...line("CUA_SO", a, b));
      }
    } else if (element.kind === "image") {
      const corners = [
        { x: element.x - element.w / 2, y: element.y - element.h / 2 },
        { x: element.x + element.w / 2, y: element.y - element.h / 2 },
        { x: element.x + element.w / 2, y: element.y + element.h / 2 },
        { x: element.x - element.w / 2, y: element.y + element.h / 2 },
      ];
      for (let i = 0; i < 4; i += 1) {
        out.push(...line("GHI_CHU", corners[i], corners[(i + 1) % 4]));
      }
      out.push(...text("GHI_CHU", { x: element.x, y: element.y }, 180, element.name || "Anh nen"));
    } else if (element.kind === "device") {
      out.push(
        pair(0, "INSERT"),
        pair(8, "THETBI"),
        pair(2, "THIETBI_CHUNG"),
        pair(10, element.x),
        pair(20, element.y),
        pair(41, element.w / 200),
        pair(42, element.h / 200),
        pair(50, normalizeDeg(element.rotation)),
      );
      const label = element.label.trim() || deviceCatalogItem(element.deviceType).label;
      const labelPoint = rotatePointAround(
        { x: element.x, y: element.y + element.h / 2 + 220 },
        { x: element.x, y: element.y },
        element.rotation,
      );
      out.push(...text("THETBI", labelPoint, 180, label, element.rotation));
    } else if (element.kind === "wire") {
      for (let i = 1; i < element.points.length; i += 1) {
        out.push(...line("DAY_DIEN", element.points[i - 1], element.points[i]));
      }
      if (element.circuit.trim()) {
        const mid = element.points[Math.floor(element.points.length / 2)];
        const phaseSuffix = element.phase ? ` [${element.phase}]` : "";
        out.push(
          ...text(
            "GHI_CHU",
            { x: mid.x, y: mid.y - 180 },
            160,
            `${element.circuit.trim()}${phaseSuffix}`,
          ),
        );
      }
    }
  }

  const bounds = dataBounds(data);
  const titleParts = [
    meta.projectName ? `Du an: ${meta.projectName}` : "",
    meta.floorName ? `Tang: ${meta.floorName}` : "",
    "Don vi: mm",
  ].filter(Boolean);
  out.push(
    ...text("GHI_CHU", { x: bounds.minX, y: bounds.minY - 400 }, 260, titleParts.join(" | ")),
  );
  out.push(pair(0, "ENDSEC"), pair(0, "EOF"));
  return `${out.join("\n")}\n`;
}

export function slugifyDxfFileName(name: string): string {
  const ascii = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${ascii || "mat-bang"}.dxf`;
}
