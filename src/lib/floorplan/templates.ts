import {
  createElementId,
  deviceCatalogItem,
  type CircuitElement,
  type DeviceElement,
  type DeviceType,
  type DoorElement,
  type FloorData,
  type Point,
  type RoomElement,
  type WallElement,
  type WindowElement,
  type WireElement,
} from "./model";

/** Ba dự án mẫu dựng sẵn để người mới bắt đầu ngay (đơn vị mm). */

function wall(points: Point[]): WallElement {
  return { id: createElementId(), kind: "wall", thickness: 200, points };
}

function rectWall(x: number, y: number, w: number, h: number): WallElement {
  return wall([
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
    { x, y },
  ]);
}

function room(x: number, y: number, w: number, h: number, name: string): RoomElement {
  return { id: createElementId(), kind: "room", x: x + w / 2, y: y + h / 2, w, h, name };
}

function door(
  x: number,
  y: number,
  width: number,
  angle: number,
  hostWallId: string | null,
): DoorElement {
  return { id: createElementId(), kind: "door", x, y, width, angle, hostWallId };
}

function windowEl(
  x: number,
  y: number,
  width: number,
  angle: number,
  hostWallId: string | null,
): WindowElement {
  return { id: createElementId(), kind: "window", x, y, width, angle, hostWallId };
}

function device(
  type: DeviceType,
  x: number,
  y: number,
  label: string,
  circuitId: string | null,
): DeviceElement {
  const item = deviceCatalogItem(type);
  return {
    id: createElementId(),
    kind: "device",
    deviceType: type,
    x,
    y,
    w: item.w,
    h: item.h,
    rotation: 0,
    label,
    powerW: item.powerW,
    voltageV: item.voltageV,
    powerFactor: item.powerFactor,
    mountingHeightMm: item.mountingHeightMm,
    circuitId,
    ...(type === "panel" ? { demandFactor: 0.8, parentPanelId: null } : {}),
  };
}

function wireBetween(
  from: DeviceElement,
  to: DeviceElement,
  circuitId: string | null,
): WireElement {
  return {
    id: createElementId(),
    kind: "wire",
    points: [
      { x: from.x, y: from.y },
      { x: to.x, y: from.y },
      { x: to.x, y: to.y },
    ],
    circuit: "",
    phase: "",
    loadW: 0,
    circuitId,
    fromDeviceId: from.id,
    toDeviceId: to.id,
    routeHeightMm: 2600,
  };
}

function circuitElement(
  name: string,
  panelId: string,
  phase: CircuitElement["phase"],
): CircuitElement {
  return {
    id: createElementId(),
    kind: "circuit",
    name,
    panelId,
    phase,
    breakerRatingA: null,
    hasRcd: name.includes("chiếu sáng") || name.includes("ổ cắm"),
  };
}

export function apartmentTemplate(): FloorData {
  const outer = rectWall(0, 0, 9000, 7500);
  const partitions: WallElement[] = [
    wall([
      { x: 4000, y: 0 },
      { x: 4000, y: 4500 },
    ]),
    wall([
      { x: 4000, y: 4500 },
      { x: 9000, y: 4500 },
    ]),
    wall([
      { x: 6500, y: 4500 },
      { x: 6500, y: 6000 },
    ]),
  ];

  const panel = device("panel", 8500, 7000, "Tủ tổng", null);
  const lightCircuit = circuitElement("Lộ chiếu sáng", panel.id, "A");
  const socketCircuit = circuitElement("Lộ ổ cắm", panel.id, "B");
  const acCircuit = circuitElement("Lộ điều hòa", panel.id, "C");

  const lightLiving = device("light-ceiling", 2000, 6000, "Đèn khách", lightCircuit.id);
  const lightBed1 = device("light-ceiling", 2000, 2200, "Đèn ngủ 1", lightCircuit.id);
  const lightBed2 = device("light-ceiling", 6500, 2200, "Đèn ngủ 2", lightCircuit.id);
  const lightKitchen = device("light-ceiling", 6500, 6000, "Đèn bếp", lightCircuit.id);
  const socket1 = device("socket", 1200, 6800, "Ổ cắm khách", socketCircuit.id);
  const socket2 = device("socket", 2800, 6800, "Ổ cắm khách 2", socketCircuit.id);
  const socketBed = device("socket", 2000, 800, "Ổ cắm ngủ 1", socketCircuit.id);
  const ac1 = device("ac", 2000, 400, "Điều hòa ngủ 1", acCircuit.id);
  const ac2 = device("ac", 6500, 400, "Điều hòa ngủ 2", acCircuit.id);
  const tv = device("tv", 3800, 6000, "Tivi", socketCircuit.id);

  return {
    elements: [
      outer,
      ...partitions,
      door(2000, 7500, 1000, 0, outer.id),
      door(4000, 3000, 900, 90, partitions[0].id),
      door(5500, 4500, 900, 0, partitions[1].id),
      windowEl(2000, 0, 1800, 0, outer.id),
      windowEl(9000, 2200, 1600, 90, outer.id),
      windowEl(6500, 0, 1600, 0, outer.id),
      room(0, 4500, 4000, 3000, "Phòng khách"),
      room(0, 0, 4000, 4500, "Phòng ngủ 1"),
      room(4000, 0, 5000, 4500, "Phòng ngủ 2"),
      room(4000, 4500, 5000, 3000, "Bếp + ăn"),
      panel,
      lightCircuit,
      socketCircuit,
      acCircuit,
      lightLiving,
      lightBed1,
      lightBed2,
      lightKitchen,
      socket1,
      socket2,
      socketBed,
      ac1,
      ac2,
      tv,
      wireBetween(panel, lightLiving, lightCircuit.id),
      wireBetween(panel, lightBed1, lightCircuit.id),
      wireBetween(panel, socket1, socketCircuit.id),
      wireBetween(socket1, socket2, socketCircuit.id),
      wireBetween(panel, ac1, acCircuit.id),
      wireBetween(panel, ac2, acCircuit.id),
    ],
  };
}

export function officeTemplate(): FloorData {
  const outer = rectWall(0, 0, 12000, 7000);
  const meetingWall = wall([
    { x: 8500, y: 0 },
    { x: 8500, y: 3500 },
  ]);

  const panel = device("panel", 11500, 6500, "Tủ tổng văn phòng", null);
  const lightCircuit = circuitElement("Lộ chiếu sáng văn phòng", panel.id, "A");
  const socketCircuit = circuitElement("Lộ ổ cắm văn phòng", panel.id, "B");

  const lights = [2000, 4500, 7000, 9500].map((x) =>
    device("light-ceiling", x, 3500, "Đèn văn phòng", lightCircuit.id),
  );
  const desks = [2000, 4500, 7000].map((x) =>
    device("desk", x, 5500, "Bàn làm việc", null),
  );
  const sockets = [2000, 4500, 7000].map((x) =>
    device("socket", x, 6200, "Ổ cắm bàn", socketCircuit.id),
  );
  const meetingLight = device("light-ceiling", 10250, 1750, "Đèn phòng họp", lightCircuit.id);
  const meetingTable = device("table", 10250, 2000, "Bàn họp", null);

  return {
    elements: [
      outer,
      meetingWall,
      door(3000, 7000, 1200, 0, outer.id),
      door(8500, 2000, 900, 90, meetingWall.id),
      windowEl(3000, 0, 2000, 0, outer.id),
      windowEl(7000, 0, 2000, 0, outer.id),
      room(0, 0, 8500, 7000, "Khu làm việc chung"),
      room(8500, 0, 3500, 3500, "Phòng họp"),
      panel,
      lightCircuit,
      socketCircuit,
      ...lights,
      ...desks,
      ...sockets,
      meetingLight,
      meetingTable,
      wireBetween(panel, lights[0], lightCircuit.id),
      wireBetween(panel, sockets[0], socketCircuit.id),
      wireBetween(sockets[0], sockets[1], socketCircuit.id),
    ],
  };
}

export function workshopTemplate(): FloorData {
  const outer = rectWall(0, 0, 15000, 8000);

  const panel = device("panel", 14500, 7500, "Tủ tổng xưởng", null);
  const motorCircuit = circuitElement("Lộ động cơ sản xuất", panel.id, "3P");
  const lightCircuit = circuitElement("Lộ chiếu sáng xưởng", panel.id, "A");
  const socketCircuit = circuitElement("Lộ ổ cắm xưởng", panel.id, "B");

  const motors = [3000, 7000, 11000].map((x) =>
    device("motor", x, 4000, "Máy sản xuất", motorCircuit.id),
  );
  const lights = [2500, 5500, 8500, 11500].map((x) =>
    device("light-ceiling", x, 1500, "Đèn nhà xưởng", lightCircuit.id),
  );
  const sockets = [3000, 9000].map((x) =>
    device("socket", x, 7200, "Ổ cắm xưởng", socketCircuit.id),
  );

  return {
    elements: [
      outer,
      door(7500, 8000, 2400, 0, outer.id),
      windowEl(4000, 0, 2400, 0, outer.id),
      windowEl(10000, 0, 2400, 0, outer.id),
      room(0, 0, 15000, 8000, "Nhà xưởng"),
      panel,
      motorCircuit,
      lightCircuit,
      socketCircuit,
      ...motors,
      ...lights,
      ...sockets,
      wireBetween(panel, motors[0], motorCircuit.id),
      wireBetween(panel, lights[0], lightCircuit.id),
      wireBetween(panel, sockets[0], socketCircuit.id),
    ],
  };
}

export type SampleKind = "apartment" | "office" | "workshop";

export const SAMPLE_PROJECTS: {
  kind: SampleKind;
  name: string;
  description: string;
  category: "apartment" | "office" | "factory";
  build: () => FloorData;
}[] = [
  {
    kind: "apartment",
    name: "Căn hộ 2 phòng ngủ (mẫu)",
    description: "Phòng khách, 2 phòng ngủ, bếp — lộ chiếu sáng/ổ cắm/điều hòa đã nối sẵn.",
    category: "apartment",
    build: apartmentTemplate,
  },
  {
    kind: "office",
    name: "Văn phòng (mẫu)",
    description: "Khu làm việc chung + phòng họp, bàn làm việc và ổ cắm theo hàng.",
    category: "office",
    build: officeTemplate,
  },
  {
    kind: "workshop",
    name: "Nhà xưởng (mẫu)",
    description: "3 động cơ ba pha, chiếu sáng nhà xưởng và ổ cắm.",
    category: "factory",
    build: workshopTemplate,
  },
];
