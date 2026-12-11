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
  /** Ngưỡng lệch pha cảnh báo (%) giữa các pha A/B/C. */
  phaseImbalanceWarningPercent: 15,
  /** Dòng điện định mức aptomat tiêu chuẩn (A) — dãy thông dụng IEC 60898. */
  breakerRatingsA: [6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125],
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
    doorPerUnit: 1200000,
    windowPerUnit: 900000,
    wallPerMeterLength: 0,
  },
} as const;

export type ElectricalConfig = typeof ELECTRICAL_CONFIG;
