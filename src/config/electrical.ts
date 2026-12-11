/**
 * Cấu hình điện — TOÀN BỘ giá trị trong file này là SƠ BỘ, có thể sửa trực tiếp.
 *
 * Quy ước: mọi bảng tra tại đây phải được kỹ sư đối chiếu với TCVN 9206:2012,
 * TCVN 9207:2012, IEC 60364-5-52 / IEC 60228 và điều kiện lắp đặt thực tế
 * (phương pháp đi dây, môi trường, nhiệt độ...) trước khi dùng cho thi công.
 * Giao diện luôn gắn nhãn "cần kỹ sư xác nhận" cho các kết quả dựa trên file này.
 */

export const ELECTRICAL_CONFIG = {
  /** Điện áp một pha (V) — lưới hạ thế dân dụng Việt Nam 220/380 V. */
  voltageSinglePhaseV: 220,
  /** Điện áp dây ba pha (V). */
  voltageThreePhaseV: 380,
  /** Hệ số công suất mặc định khi chưa khai báo riêng — cần kỹ sư xác nhận. */
  powerFactorDefault: 0.85,
  /** Hệ số đồng thời mặc định áp cho tổng tải (1 = không giảm tải). */
  demandFactorDefault: 1,
  /** Điện trở suất đồng (ohm·mm²/m) ở 20°C — tham chiếu IEC 60228 (tối đa 0,01724). */
  copperResistivityOhmMm2PerM: 0.01724,
  /** Ngưỡng sụt áp cảnh báo (%) — ngưỡng khuyến nghị cần kỹ sư xác nhận theo loại phụ tải. */
  voltageDropWarningPercent: 5,
  /** Số thiết bị tối đa trên một lộ khi tự chia lộ. */
  maxDevicesPerCircuit: 8,
  /** Aptomat tối đa cho một lộ khi tự chia lộ (A). */
  autoCircuitMaxBreakerA: 20,
  /** Hiệu suất phát sáng đèn LED tham chiếu (lm/W) — cần kỹ sư xác nhận theo thiết bị thực tế. */
  lampLumensPerWatt: 90,
  /** Hệ số sử dụng ánh sáng (utilization factor) giả định khi gợi ý số đèn. */
  utilizationFactor: 0.5,
  /** Hệ số duy trì (maintenance factor) giả định khi gợi ý số đèn. */
  maintenanceFactor: 0.8,
  /**
   * Độ rọi mục tiêu theo loại phòng (lux) — ⚠️ SƠ BỘ, đối chiếu TCVN/TCXDVN về
   * chiếu sáng nhân tạo cho từng không gian trước khi dùng.
   * Khớp theo từ khoá trong tên phòng, không khớp → default.
   */
  roomLuxTargets: {
    default: 150,
    keywords: [
      { match: "khách", lux: 200 },
      { match: "bếp", lux: 300 },
      { match: "văn phòng", lux: 300 },
      { match: "họp", lux: 300 },
      { match: "xưởng", lux: 200 },
      { match: "ngủ", lux: 150 },
      { match: "tắm", lux: 150 },
    ],
  },
  /** Ngưỡng lệch pha cảnh báo (%) giữa các pha A/B/C. */
  phaseImbalanceWarningPercent: 15,
  /** Dòng điện định mức aptomat tiêu chuẩn (A) — dãy thông dụng IEC 60898. */
  breakerRatingsA: [6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125],
  /** Dòng định mức RCD tiêu chuẩn (A) — chọn giá trị nhỏ nhất ≥ aptomat của lộ. */
  rcdRatingsA: [16, 25, 40, 63, 80, 100],
  /** Chiều cao đi dây trên tường (mm) — dây lên từ thiết bị tới cao độ này rồi xuống thiết bị kia. */
  defaultRouteHeightMm: 2600,
  /**
   * Công suất/điện áp/cosφ/độ cao lắp mặc định theo loại thiết bị khi mới đặt.
   * ⚠️ Giá trị giả định để tính sơ bộ — sửa trực tiếp tại đây cho từng công trình,
   * kỹ sư xác nhận theo thiết bị thực tế.
   */
  deviceDefaults: {
    socket: { powerW: 1000, voltageV: 220, powerFactor: 0.85, mountingHeightMm: 300 },
    switch: { powerW: 0, voltageV: 220, powerFactor: 1, mountingHeightMm: 1200 },
    "light-ceiling": { powerW: 18, voltageV: 220, powerFactor: 0.9, mountingHeightMm: 2600 },
    "light-wall": { powerW: 12, voltageV: 220, powerFactor: 0.9, mountingHeightMm: 2200 },
    fan: { powerW: 75, voltageV: 220, powerFactor: 0.8, mountingHeightMm: 2600 },
    ac: { powerW: 1500, voltageV: 220, powerFactor: 0.85, mountingHeightMm: 2200 },
    panel: { powerW: 0, voltageV: 380, powerFactor: 1, mountingHeightMm: 1500 },
    breaker: { powerW: 0, voltageV: 220, powerFactor: 1, mountingHeightMm: 1500 },
    tv: { powerW: 150, voltageV: 220, powerFactor: 0.85, mountingHeightMm: 1200 },
    fridge: { powerW: 150, voltageV: 220, powerFactor: 0.85, mountingHeightMm: 900 },
    washer: { powerW: 500, voltageV: 220, powerFactor: 0.85, mountingHeightMm: 600 },
    "water-heater": { powerW: 1500, voltageV: 220, powerFactor: 1, mountingHeightMm: 1800 },
    cooktop: { powerW: 2000, voltageV: 220, powerFactor: 1, mountingHeightMm: 900 },
    motor: { powerW: 3000, voltageV: 380, powerFactor: 0.85, mountingHeightMm: 800 },
    custom: { powerW: 0, voltageV: 220, powerFactor: 0.85, mountingHeightMm: 300 },
    bed: { powerW: 0, voltageV: 220, powerFactor: 1, mountingHeightMm: 0 },
    desk: { powerW: 0, voltageV: 220, powerFactor: 1, mountingHeightMm: 0 },
    chair: { powerW: 0, voltageV: 220, powerFactor: 1, mountingHeightMm: 0 },
    sofa: { powerW: 0, voltageV: 220, powerFactor: 1, mountingHeightMm: 0 },
    wardrobe: { powerW: 0, voltageV: 220, powerFactor: 1, mountingHeightMm: 0 },
    toilet: { powerW: 0, voltageV: 220, powerFactor: 1, mountingHeightMm: 0 },
    sink: { powerW: 0, voltageV: 220, powerFactor: 1, mountingHeightMm: 900 },
    shower: { powerW: 0, voltageV: 220, powerFactor: 1, mountingHeightMm: 2000 },
    table: { powerW: 0, voltageV: 220, powerFactor: 1, mountingHeightMm: 0 },
  } as Record<string, { powerW: number; voltageV: number; powerFactor: number; mountingHeightMm: number }>,
  /**
   * Dòng cho phép của dây đồng PVC (A) theo tiết diện (mm²).
   * ⚠️ BẢNG SƠ BỘ CHƯA XÁC MINH — thay bằng số liệu đã kiểm chứng
   * (TCVN 9207 / IEC 60364-5-52 theo phương pháp lắp đặt thực tế) trước khi thi công.
   */
  cableAmpacityA: [
    { sizeMm2: 1.5, ampacityA: 17.5 },
    { sizeMm2: 2.5, ampacityA: 24 },
    { sizeMm2: 4, ampacityA: 32 },
    { sizeMm2: 6, ampacityA: 41 },
    { sizeMm2: 10, ampacityA: 57 },
    { sizeMm2: 16, ampacityA: 76 },
    { sizeMm2: 25, ampacityA: 96 },
    { sizeMm2: 35, ampacityA: 119 },
    { sizeMm2: 50, ampacityA: 144 },
    { sizeMm2: 70, ampacityA: 185 },
    { sizeMm2: 95, ampacityA: 224 },
  ],
  /**
   * Đơn giá tham khảo (VNĐ) cho bóc tách/báo giá sơ bộ — sửa theo báo giá thị trường hiện hành.
   * Giá dây tính theo mét cho từng tiết diện; giá thiết bị tính theo cái.
   */
  unitPricesVnd: {
    cablePerMeter: {
      1.5: 9000,
      2.5: 13000,
      4: 19000,
      6: 27000,
      10: 44000,
      16: 68000,
      25: 103000,
      35: 140000,
      50: 190000,
      70: 270000,
      95: 360000,
    } as Record<number, number>,
    device: {
      socket: 85000,
      switch: 65000,
      "light-ceiling": 250000,
      "light-wall": 180000,
      fan: 1200000,
      ac: 250000,
      panel: 350000,
      breaker: 150000,
    } as Record<string, number>,
    breakerPerRating: 150000,
    rcdPerRating: 450000,
    doorPerUnit: 1200000,
    windowPerUnit: 900000,
    wallPerMeterLength: 0,
  },
} as const;

export type ElectricalConfig = typeof ELECTRICAL_CONFIG;
