import { describe, expect, it } from "vitest";
import {
  distance,
  duplicateElements,
  placeOpeningOnWalls,
  pointToSegment,
  polylineLength,
  rotateElement,
  snapPoint,
  translateElement,
  type WallElement,
} from "./model";
import { floorDataSchema } from "./schema";

const wall: WallElement = {
  id: "w1",
  kind: "wall",
  thickness: 200,
  points: [
    { x: 0, y: 0 },
    { x: 3000, y: 0 },
    { x: 3000, y: 2000 },
  ],
};

describe("hình học mặt bằng", () => {
  it("đo khoảng cách và chiều dài gấp khúc theo mm", () => {
    expect(distance({ x: 0, y: 0 }, { x: 3000, y: 4000 })).toBe(5000);
    expect(polylineLength(wall.points)).toBe(5000);
  });

  it("chiếu điểm lên đoạn thẳng", () => {
    const projection = pointToSegment(
      { x: 1500, y: 500 },
      { x: 0, y: 0 },
      { x: 3000, y: 0 },
    );
    expect(projection.point).toEqual({ x: 1500, y: 0 });
    expect(projection.distance).toBe(500);
  });

  it("snap về lưới khi bật, làm tròn khi tắt", () => {
    expect(snapPoint({ x: 1249, y: 260 }, 100, true)).toEqual({ x: 1200, y: 300 });
    expect(snapPoint({ x: 1249.6, y: 260.2 }, 100, false)).toEqual({ x: 1250, y: 260 });
  });

  it("đặt cửa lên tường gần nhất với góc theo tường", () => {
    const placed = placeOpeningOnWalls({ x: 1200, y: 300 }, [wall], 900);
    expect(placed.hostWallId).toBe("w1");
    expect(placed.x).toBe(1200);
    expect(placed.y).toBe(0);
    expect(placed.angle).toBe(0);
  });

  it("đặt cửa tự do khi không có tường gần", () => {
    const placed = placeOpeningOnWalls({ x: 9000, y: 9000 }, [wall], 900);
    expect(placed.hostWallId).toBeNull();
    expect(placed).toMatchObject({ x: 9000, y: 9000, angle: 0 });
  });

  it("dịch chuyển và nhân bản đổi id", () => {
    const moved = translateElement(wall, 100, 200);
    expect(moved).toMatchObject({ kind: "wall" });
    if (moved.kind === "wall") expect(moved.points[0]).toEqual({ x: 100, y: 200 });

    const copies = duplicateElements([wall], ["w1"]);
    expect(copies).toHaveLength(1);
    expect(copies[0].id).not.toBe("w1");
    if (copies[0].kind === "wall") expect(copies[0].points[0]).toEqual({ x: 200, y: 200 });
  });

  it("xoay thiết bị cộng góc và giữ tâm", () => {
    const rotated = rotateElement(
      {
        id: "d1",
        kind: "device",
        deviceType: "socket",
        x: 1000,
        y: 1000,
        w: 120,
        h: 120,
        rotation: 0,
        label: "Ổ cắm",
        powerW: 1000,
        voltageV: 220,
        powerFactor: 0.85,
        mountingHeightMm: 300,
        circuitId: null,
      },
      45,
    );
    expect(rotated.kind).toBe("device");
    if (rotated.kind === "device") {
      expect(rotated.rotation).toBe(45);
      expect(rotated.x).toBeCloseTo(1000);
      expect(rotated.y).toBeCloseTo(1000);
    }
  });
});

describe("schema dữ liệu bản vẽ", () => {
  it("chấp nhận bản vẽ hợp lệ", () => {
    const parsed = floorDataSchema.safeParse({ elements: [wall] });
    expect(parsed.success).toBe(true);
  });

  it("từ chối toạ độ không hữu hạn và quá 2000 đối tượng", () => {
    expect(
      floorDataSchema.safeParse({
        elements: [{ ...wall, points: [{ x: Number.NaN, y: 0 }, { x: 1, y: 1 }] }],
      }).success,
    ).toBe(false);

    const tooMany = Array.from({ length: 2001 }, (_, i) => ({ ...wall, id: `w${i}` }));
    expect(floorDataSchema.safeParse({ elements: tooMany }).success).toBe(false);
  });
});
