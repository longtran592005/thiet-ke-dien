import { describe, expect, it } from "vitest";
import { parseDxfToFloorData } from "./import-dxf";
import { withImageWidth } from "./model";

function dxfPair(code: number, value: string | number): string {
  return `${code}\n${value}`;
}

function header(insUnits: number): string {
  return [
    dxfPair(0, "SECTION"),
    dxfPair(2, "HEADER"),
    dxfPair(9, "$INSUNITS"),
    dxfPair(70, insUnits),
    dxfPair(0, "ENDSEC"),
  ].join("\n");
}

function entities(body: string[]): string {
  return [dxfPair(0, "SECTION"), dxfPair(2, "ENTITIES"), ...body, dxfPair(0, "ENDSEC"), dxfPair(0, "EOF")].join("\n");
}

function lineEntity(x1: number, y1: number, x2: number, y2: number): string[] {
  return [
    dxfPair(0, "LINE"),
    dxfPair(8, "TUONG"),
    dxfPair(10, x1),
    dxfPair(20, y1),
    dxfPair(11, x2),
    dxfPair(21, y2),
  ];
}

describe("nhập DXF", () => {
  it("nối các LINE liên thông thành một tường gấp khúc", () => {
    const dxf = [
      header(4),
      entities([...lineEntity(0, 0, 3000, 0), ...lineEntity(3000, 0, 3000, 2000)]),
    ].join("\n");

    const result = parseDxfToFloorData(dxf);
    expect(result.unit).toBe("mm");
    expect(result.stats.walls).toBe(1);
    expect(result.data.elements[0]).toMatchObject({ kind: "wall" });
    const wall = result.data.elements[0];
    if (wall.kind === "wall") {
      expect(wall.points).toEqual([
        { x: 0, y: 0 },
        { x: 3000, y: 0 },
        { x: 3000, y: 2000 },
      ]);
    }
  });

  it("CIRCLE thành đèn trần và INSERT theo tên block", () => {
    const dxf = [
      header(4),
      entities([
        dxfPair(0, "CIRCLE"),
        dxfPair(8, "DEN"),
        dxfPair(10, 1000),
        dxfPair(20, 1000),
        dxfPair(40, 150),
        dxfPair(0, "INSERT"),
        dxfPair(8, "DIEN"),
        dxfPair(2, "OCAM"),
        dxfPair(10, 500),
        dxfPair(20, 500),
        dxfPair(0, "TEXT"),
        dxfPair(8, "GHI_CHU"),
        dxfPair(10, 0),
        dxfPair(20, 0),
        dxfPair(1, "Phong khach"),
      ]),
    ].join("\n");

    const result = parseDxfToFloorData(dxf);
    expect(result.stats.devices).toBe(2);
    expect(result.stats.skippedEntities).toBe(1);
    const devices = result.data.elements.filter((el) => el.kind === "device");
    expect(devices.some((d) => d.kind === "device" && d.deviceType === "light-ceiling" && d.w === 300)).toBe(true);
    expect(devices.some((d) => d.kind === "device" && d.deviceType === "socket")).toBe(true);
  });

  it("quy đổi inch sang mm theo $INSUNITS", () => {
    const dxf = [header(1), entities(lineEntity(0, 0, 1, 0))].join("\n");
    const result = parseDxfToFloorData(dxf);
    expect(result.unit).toBe("inch");
    const wall = result.data.elements[0];
    if (wall?.kind === "wall") {
      expect(wall.points[1].x).toBeCloseTo(25.4, 6);
    } else {
      throw new Error("Expected wall element");
    }
  });
});

describe("hiệu chỉnh ảnh nền theo bề rộng thật", () => {
  it("co giãn chiều cao theo tỷ lệ khi đổi bề rộng", () => {
    const resized = withImageWidth(
      {
        id: "img1",
        kind: "image",
        x: 0,
        y: 0,
        w: 4000,
        h: 2000,
        rotation: 0,
        src: "data:image/png;base64,AAAA",
        name: "mb.png",
      },
      2000,
    );
    expect(resized.w).toBe(2000);
    expect(resized.h).toBe(1000);
  });
});
