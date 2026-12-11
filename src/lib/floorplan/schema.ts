import { z } from "zod";

/** Giới hạn an toàn cho dữ liệu bản vẽ gửi từ client (chống payload bất thường). */
export const MAX_FLOOR_ELEMENTS = 2000;
export const MAX_COORD_MM = 1_000_000;

const coordinate = z
  .number()
  .finite("Toạ độ không hợp lệ.")
  .min(-MAX_COORD_MM)
  .max(MAX_COORD_MM);

const pointSchema = z.object({ x: coordinate, y: coordinate });

const pointsSchema = z
  .array(pointSchema)
  .min(2, "Đường vẽ cần ít nhất 2 điểm.")
  .max(200, "Quá nhiều điểm trong một đường.");

export const floorDataSchema = z.object({
  elements: z
    .array(
      z.discriminatedUnion("kind", [
        z.object({
          id: z.string().min(1).max(64),
          kind: z.literal("wall"),
          points: pointsSchema,
          thickness: z.number().finite().min(0).max(2000).default(200),
        }),
        z.object({
          id: z.string().min(1).max(64),
          kind: z.enum(["door", "window"]),
          x: coordinate,
          y: coordinate,
          width: z.number().finite().min(50).max(20000),
          angle: z.number().finite(),
          hostWallId: z.string().max(64).nullable().default(null),
        }),
        z.object({
          id: z.string().min(1).max(64),
          kind: z.literal("device"),
          deviceType: z.enum([
            "socket",
            "switch",
            "light-ceiling",
            "light-wall",
            "fan",
            "ac",
            "panel",
            "breaker",
            "tv",
            "fridge",
            "washer",
            "water-heater",
            "cooktop",
            "motor",
            "bed",
            "desk",
            "chair",
            "sofa",
            "wardrobe",
            "toilet",
            "sink",
            "shower",
            "table",
            "custom",
          ]),
          x: coordinate,
          y: coordinate,
          w: z.number().finite().min(10).max(20000),
          h: z.number().finite().min(10).max(20000),
          rotation: z.number().finite(),
          label: z.string().max(80).default(""),
          powerW: z.number().finite().min(0).max(10_000_000).optional(),
          voltageV: z.number().finite().min(0).max(1000).optional(),
          powerFactor: z.number().finite().min(0).max(1).optional(),
          mountingHeightMm: z.number().finite().min(-1000).max(10000).optional(),
          circuitId: z.string().max(64).nullable().optional(),
          demandFactor: z.number().finite().min(0).max(1).optional(),
          parentPanelId: z.string().max(64).nullable().optional(),
        }),
        z.object({
          id: z.string().min(1).max(64),
          kind: z.literal("image"),
          x: coordinate,
          y: coordinate,
          w: z.number().finite().min(10).max(1_000_000),
          h: z.number().finite().min(10).max(1_000_000),
          rotation: z.number().finite(),
          src: z.string().min(1).max(3_000_000),
          name: z.string().max(200).default(""),
        }),
        z.object({
          id: z.string().min(1).max(64),
          kind: z.literal("wire"),
          points: pointsSchema,
          circuit: z.string().max(120).default(""),
          phase: z.enum(["A", "B", "C", "3P", ""]).default(""),
          loadW: z.number().finite().min(0).max(1_000_000).default(0),
          circuitId: z.string().max(64).nullable().optional(),
          fromDeviceId: z.string().max(64).nullable().optional(),
          toDeviceId: z.string().max(64).nullable().optional(),
          routeHeightMm: z.number().finite().min(0).max(10000).optional(),
        }),
        z.object({
          id: z.string().min(1).max(64),
          kind: z.literal("room"),
          x: coordinate,
          y: coordinate,
          w: z.number().finite().min(10).max(1_000_000),
          h: z.number().finite().min(10).max(1_000_000),
          name: z.string().max(120).default(""),
        }),
        z.object({
          id: z.string().min(1).max(64),
          kind: z.literal("circuit"),
          name: z.string().max(120).default(""),
          panelId: z.string().max(64).nullable().default(null),
          phase: z.enum(["A", "B", "C", "3P", ""]).default(""),
          breakerRatingA: z.number().finite().min(0).max(10000).nullable().default(null),
          hasRcd: z.boolean().default(false),
          legacyLoadW: z.number().finite().min(0).max(10_000_000).optional(),
        }),
      ]),
    )
    .max(MAX_FLOOR_ELEMENTS, "Bản vẽ vượt quá 2000 đối tượng cho phép."),
});

export type FloorDataInput = z.infer<typeof floorDataSchema>;

export const createFloorSchema = z.object({
  projectId: z.string().uuid("Dự án không hợp lệ."),
  name: z
    .string()
    .trim()
    .min(1, "Tên tầng không được để trống.")
    .max(80, "Tên tầng tối đa 80 ký tự."),
  level: z.coerce.number().int("Số tầng phải là số nguyên.").min(-5).max(200),
});

export const saveFloorSchema = z.object({
  projectId: z.string().uuid("Dự án không hợp lệ."),
  floorId: z.string().uuid("Tầng không hợp lệ."),
  expectedVersion: z.coerce.number().int().min(1),
  data: floorDataSchema,
});
