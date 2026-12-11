"use client";

import { ELECTRICAL_CONFIG } from "@/config/electrical";
import { suggestLightPositions, targetLuxForRoom } from "@/lib/floorplan/autolayout";
import {
  createElementId,
  deviceCatalogItem,
  polylineLength,
  roomAreaM2,
  withImageWidth,
  type CircuitElement,
  type FloorElement,
  type Phase,
} from "@/lib/floorplan/model";
import { useEditorStore } from "@/lib/floorplan/store";

const editorStore = useEditorStore.getState;

export function ElementProperties({
  element,
  canEdit,
}: {
  element: FloorElement;
  canEdit: boolean;
}) {
  const apply = useEditorStore((s) => s.applyToElements);
  const allElements = useEditorStore((s) => s.elements);
  const circuitList = allElements.filter(
    (el): el is CircuitElement => el.kind === "circuit",
  );
  const panelList = allElements.filter(
    (el) => el.kind === "device" && el.deviceType === "panel",
  );
  const deviceList = allElements.filter((el) => el.kind === "device");
  const disabled = !canEdit;

  function commitLabel(value: string) {
    if (disabled || element.kind !== "device") return;
    apply([element.id], (el) => (el.kind === "device" ? { ...el, label: value } : el));
  }

  function commitNumber(
    value: string,
    update: (el: FloorElement) => FloorElement,
  ) {
    if (disabled) return;
    const num = Number(value.replace(",", "."));
    if (!Number.isFinite(num)) return;
    apply([element.id], update);
  }

  if (element.kind === "device") {
    const item = deviceCatalogItem(element.deviceType);
    const numField = (
      label: string,
      value: number,
      step: string,
      update: (el: FloorElement, num: number) => FloorElement,
    ) => (
      <label key={label} className="block">
        <span className="label">{label}</span>
        <input
          key={element.id + label + value}
          type="number"
          step={step}
          defaultValue={value}
          disabled={disabled}
          onBlur={(e) => commitNumber(e.target.value, (el) => update(el, Number(e.target.value.replace(",", "."))))}
          className="input"
        />
      </label>
    );
    return (
      <div className="mt-2 space-y-3">
        <p className="text-[13px] font-semibold text-ink-900">
          {item.label} <span className="font-mono text-[11px] text-ink-400">({element.w}×{element.h} mm)</span>
        </p>
        <label className="block">
          <span className="label">Nhãn thiết bị</span>
          <input
            key={element.id + element.label}
            defaultValue={element.label}
            disabled={disabled}
            onBlur={(e) => commitLabel(e.target.value)}
            className="input"
          />
        </label>
        {numField("Công suất (W)", element.powerW ?? 0, "any", (el, num) =>
          el.kind === "device" ? { ...el, powerW: num } : el,
        )}
        {numField("Điện áp (V)", element.voltageV ?? 220, "any", (el, num) =>
          el.kind === "device" ? { ...el, voltageV: num } : el,
        )}
        {numField("Hệ số công suất cosφ", element.powerFactor ?? 0.85, "0.01", (el, num) =>
          el.kind === "device" ? { ...el, powerFactor: num } : el,
        )}
        {numField("Độ cao lắp đặt (mm so với sàn)", element.mountingHeightMm ?? 300, "any", (el, num) =>
          el.kind === "device" ? { ...el, mountingHeightMm: num } : el,
        )}
        <label className="block">
          <span className="label">Thuộc lộ</span>
          <select
            key={element.id + (element.circuitId ?? "")}
            defaultValue={element.circuitId ?? ""}
            disabled={disabled}
            onChange={(e) =>
              apply([element.id], (el) =>
                el.kind === "device" ? { ...el, circuitId: e.target.value || null } : el,
              )
            }
            className="input cursor-pointer"
          >
            <option value="">Chưa thuộc lộ nào</option>
            {circuitList.map((circuit) => (
              <option key={circuit.id} value={circuit.id}>
                {circuit.name}
              </option>
            ))}
          </select>
        </label>
        {element.deviceType === "panel" ? (
          <>
            {numField("Hệ số đồng thời của tủ", element.demandFactor ?? ELECTRICAL_CONFIG.demandFactorDefault, "0.01", (el, num) =>
              el.kind === "device" ? { ...el, demandFactor: num } : el,
            )}
            <label className="block">
              <span className="label">Tủ cha cấp nguồn</span>
              <select
                key={element.id + (element.parentPanelId ?? "")}
                defaultValue={element.parentPanelId ?? ""}
                disabled={disabled}
                onChange={(e) =>
                  apply([element.id], (el) =>
                    el.kind === "device" ? { ...el, parentPanelId: e.target.value || null } : el,
                  )
                }
                className="input cursor-pointer"
              >
                <option value="">Tủ tổng (không có tủ cha)</option>
                {panelList
                  .filter((panel) => panel.id !== element.id)
                  .map((panel) => (
                    <option key={panel.id} value={panel.id}>
                      {panel.kind === "device" ? panel.label : panel.id}
                    </option>
                  ))}
              </select>
            </label>
          </>
        ) : null}
        <p className="text-[12px] text-ink-400">
          Góc xoay: {Math.round(element.rotation)}° — dùng nút “Xoay 45°” hoặc phím R.
        </p>
      </div>
    );
  }

  if (element.kind === "door" || element.kind === "window") {
    return (
      <div className="mt-2 space-y-3">
        <p className="text-[13px] font-semibold text-ink-900">
          {element.kind === "door" ? "Cửa đi" : "Cửa sổ"}
        </p>
        <label className="block">
          <span className="label">Chiều rộng thông thuỷ (mm)</span>
          <input
            key={element.id + element.width}
            type="number"
            min={50}
            max={20000}
            defaultValue={element.width}
            disabled={disabled}
            onBlur={(e) =>
              commitNumber(e.target.value, (el) =>
                el.kind === "door" || el.kind === "window" ? { ...el, width: Number(e.target.value) } : el,
              )
            }
            className="input"
          />
        </label>
        <p className="text-[12px] text-ink-400">
          {element.hostWallId ? "Đã gắn vào tường gần nhất khi đặt." : "Đặt tự do (chưa gắn tường)."}
        </p>
      </div>
    );
  }

  if (element.kind === "circuit") {
    return (
      <div className="mt-2 space-y-3">
        <p className="text-[13px] font-semibold text-ink-900">Lộ điện</p>
        <label className="block">
          <span className="label">Tên lộ</span>
          <input
            key={element.id + element.name}
            defaultValue={element.name}
            disabled={disabled}
            onBlur={(e) =>
              apply([element.id], (el) =>
                el.kind === "circuit" ? { ...el, name: e.target.value } : el,
              )
            }
            className="input"
            placeholder="VD: Lộ 1 — chiếu sáng phòng khách"
          />
        </label>
        <label className="block">
          <span className="label">Thuộc tủ điện</span>
          <select
            key={element.id + (element.panelId ?? "")}
            defaultValue={element.panelId ?? ""}
            disabled={disabled}
            onChange={(e) =>
              apply([element.id], (el) =>
                el.kind === "circuit" ? { ...el, panelId: e.target.value || null } : el,
              )
            }
            className="input cursor-pointer"
          >
            <option value="">Chưa thuộc tủ nào</option>
            {panelList.map((panel) => (
              <option key={panel.id} value={panel.id}>
                {panel.kind === "device" ? panel.label : panel.id}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="label">Pha</span>
          <select
            key={element.id + element.phase}
            defaultValue={element.phase}
            disabled={disabled}
            onChange={(e) =>
              apply([element.id], (el) =>
                el.kind === "circuit" ? { ...el, phase: e.target.value as Phase | "" } : el,
              )
            }
            className="input cursor-pointer"
          >
            <option value="">Chưa chọn pha</option>
            <option value="A">Pha A</option>
            <option value="B">Pha B</option>
            <option value="C">Pha C</option>
            <option value="3P">3 pha</option>
          </select>
        </label>
        <label className="block">
          <span className="label">Aptomat đặt tay (A) — để trống = tự chọn theo dòng tính</span>
          <input
            key={element.id + (element.breakerRatingA ?? "")}
            type="number"
            min={0}
            defaultValue={element.breakerRatingA ?? ""}
            disabled={disabled}
            placeholder="Tự động"
            onBlur={(e) =>
              apply([element.id], (el) =>
                el.kind === "circuit"
                  ? { ...el, breakerRatingA: e.target.value ? Number(e.target.value) : null }
                  : el,
              )
            }
            className="input"
          />
        </label>
        <label className="flex items-center gap-2 text-[13px] font-medium text-ink-700">
          <input
            type="checkbox"
            defaultChecked={element.hasRcd}
            disabled={disabled}
            onChange={(e) =>
              apply([element.id], (el) =>
                el.kind === "circuit" ? { ...el, hasRcd: e.target.checked } : el,
              )
            }
            className="h-4 w-4 accent-[#cf8412]"
          />
          Có RCD bảo vệ dòng rò cho lộ này
        </label>
        {element.legacyLoadW && element.legacyLoadW > 0 ? (
          <p className="text-[12px] text-ink-400">
            Tải nhập tay từ bản cũ: {element.legacyLoadW}W (chỉ dùng khi lộ chưa có thiết bị).
          </p>
        ) : null}
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            const store = editorStore();
            const memberIds = store.elements
              .filter(
                (el) =>
                  (el.kind === "device" && el.circuitId === element.id) ||
                  (el.kind === "wire" && el.circuitId === element.id),
              )
              .map((el) => el.id);
            store.applyToElements(memberIds, (el) => {
              if (el.kind === "device" || el.kind === "wire") return { ...el, circuitId: null };
              return el;
            });
            store.deleteElements([element.id]);
          }}
          className="rounded-xl border border-danger-500/25 bg-white px-3 py-2 text-[12px] font-semibold text-danger-500 disabled:opacity-40"
        >
          Xoá lộ (thiết bị và dây trở về chưa thuộc lộ)
        </button>
      </div>
    );
  }

  if (element.kind === "wire") {
    const deviceOptions = deviceList.map((device) => ({
      id: device.id,
      label: device.kind === "device" ? device.label || deviceCatalogItem(device.deviceType).label : device.id,
      x: device.kind === "device" ? device.x : 0,
      y: device.kind === "device" ? device.y : 0,
    }));
    const setEndpoint = (which: "from" | "to", deviceId: string | null) => {
      const device = deviceOptions.find((d) => d.id === deviceId);
      editorStore().applyToElements([element.id], (el) => {
        if (el.kind !== "wire") return el;
        const points = el.points.map((p, index) => {
          const isTarget =
            (which === "from" && index === 0) ||
            (which === "to" && index === el.points.length - 1);
          return isTarget && device ? { x: device.x, y: device.y } : p;
        });
        return which === "from"
          ? { ...el, points, fromDeviceId: deviceId }
          : { ...el, points, toDeviceId: deviceId };
      });
    };
    return (
      <div className="mt-2 space-y-3">
        <p className="text-[13px] font-semibold text-ink-900">
          Dây — {(polylineLength(element.points) / 1000).toFixed(2)} m trên mặt bằng
        </p>
        <label className="block">
          <span className="label">Thiết bị đầu dây</span>
          <select
            key={element.id + (element.fromDeviceId ?? "")}
            defaultValue={element.fromDeviceId ?? ""}
            disabled={disabled}
            onChange={(e) => setEndpoint("from", e.target.value || null)}
            className="input cursor-pointer"
          >
            <option value="">Đầu tự do</option>
            {deviceOptions.map((device) => (
              <option key={device.id} value={device.id}>{device.label}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="label">Thiết bị cuối dây</span>
          <select
            key={element.id + (element.toDeviceId ?? "")}
            defaultValue={element.toDeviceId ?? ""}
            disabled={disabled}
            onChange={(e) => setEndpoint("to", e.target.value || null)}
            className="input cursor-pointer"
          >
            <option value="">Đầu tự do</option>
            {deviceOptions.map((device) => (
              <option key={device.id} value={device.id}>{device.label}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="label">Thuộc lộ</span>
          <select
            key={element.id + (element.circuitId ?? "")}
            defaultValue={element.circuitId ?? ""}
            disabled={disabled}
            onChange={(e) =>
              apply([element.id], (el) =>
                el.kind === "wire" ? { ...el, circuitId: e.target.value || null } : el,
              )
            }
            className="input cursor-pointer"
          >
            <option value="">Chưa thuộc lộ nào</option>
            {circuitList.map((circuit) => (
              <option key={circuit.id} value={circuit.id}>{circuit.name}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="label">Cao độ đi dây trên tường (mm)</span>
          <input
            key={element.id + element.routeHeightMm}
            type="number"
            min={0}
            defaultValue={element.routeHeightMm || ELECTRICAL_CONFIG.defaultRouteHeightMm}
            disabled={disabled}
            onBlur={(e) =>
              commitNumber(e.target.value, (el) =>
                el.kind === "wire" ? { ...el, routeHeightMm: Number(e.target.value) } : el,
              )
            }
            className="input"
          />
        </label>
        <p className="text-[12px] leading-relaxed text-ink-400">
          Tải của lộ tự tính từ các thiết bị thuộc lộ — không nhập watt trên dây.
          Chiều dài tính cả đoạn lên/xuống từ độ cao lắp thiết bị tới cao độ đi dây.
        </p>
      </div>
    );
  }

  if (element.kind === "image") {
    return (
      <div className="mt-2 space-y-3">
        <p className="text-[13px] font-semibold text-ink-900">
          Ảnh nền: <span className="font-normal text-ink-400">{element.name || "Không tên"}</span>
        </p>
        <label className="block">
          <span className="label">Bề rộng thật của ảnh (mm)</span>
          <input
            key={element.id + element.w}
            type="number"
            min={100}
            defaultValue={element.w}
            disabled={disabled}
            onBlur={(e) =>
              apply([element.id], (el) =>
                el.kind === "image" ? withImageWidth(el, Number(e.target.value)) : el,
              )
            }
            className="input"
          />
        </label>
        <p className="text-[12px] leading-relaxed text-ink-400">
          Đo một đoạn chuẩn trên ảnh (ví dụ chiều dài phòng), nhập bề rộng thật
          tương ứng của toàn ảnh — chiều cao tự co giãn theo tỷ lệ. Sau hiệu
          chỉnh, vẽ tường đè lên ảnh để số hoá mặt bằng.
        </p>
      </div>
    );
  }

  if (element.kind === "room") {
    return (
      <div className="mt-2 space-y-3">
        <p className="text-[13px] font-semibold text-ink-900">
          Phòng — {roomAreaM2(element).toFixed(1)} m²
        </p>
        <label className="block">
          <span className="label">Tên phòng</span>
          <input
            key={element.id + element.name}
            defaultValue={element.name}
            disabled={disabled}
            onBlur={(e) =>
              apply([element.id], (el) =>
                el.kind === "room" ? { ...el, name: e.target.value } : el,
              )
            }
            className="input"
            placeholder="VD: Phòng khách"
          />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="label">Rộng (mm)</span>
            <input
              key={element.id + element.w}
              type="number"
              min={100}
              defaultValue={element.w}
              disabled={disabled}
              onBlur={(e) =>
                commitNumber(e.target.value, (el) =>
                  el.kind === "room" ? { ...el, w: Number(e.target.value) } : el,
                )
              }
              className="input"
            />
          </label>
          <label className="block">
            <span className="label">Sâu (mm)</span>
            <input
              key={element.id + element.h}
              type="number"
              min={100}
              defaultValue={element.h}
              disabled={disabled}
              onBlur={(e) =>
                commitNumber(e.target.value, (el) =>
                  el.kind === "room" ? { ...el, h: Number(e.target.value) } : el,
                )
              }
              className="input"
            />
          </label>
        </div>
        <p className="text-[12px] text-ink-400">
          Diện tích theo kích thước hình chữ nhật. Đổi rộng/sâu chỉ đổi nhãn phòng —
          kéo thả để di chuyển nhãn.
        </p>
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            const store = editorStore();
            const devices = store.elements.filter(
              (el): el is Extract<FloorElement, { kind: "device" }> => el.kind === "device",
            );
            const positions = suggestLightPositions(element, devices);
            if (positions.length === 0) return;
            const panels = devices.filter((d) => d.deviceType === "panel");
            const mainPanel = panels.find((p) => !p.parentPanelId) ?? panels[0];
            const circuitName = `Lộ chiếu sáng — ${element.name || "Phòng"}`;
            let circuit = store.elements.find(
              (el): el is CircuitElement => el.kind === "circuit" && el.name === circuitName,
            );
            const newElements: FloorElement[] = [];
            if (!circuit) {
              circuit = {
                id: createElementId(),
                kind: "circuit",
                name: circuitName,
                panelId: mainPanel ? mainPanel.id : null,
                phase: "A",
                breakerRatingA: null,
                hasRcd: false,
              };
              newElements.push(circuit);
            }
            const lamp = deviceCatalogItem("light-ceiling");
            const circuitId = circuit.id;
            for (const position of positions) {
              newElements.push({
                id: createElementId(),
                kind: "device",
                deviceType: "light-ceiling",
                x: position.x,
                y: position.y,
                w: lamp.w,
                h: lamp.h,
                rotation: 0,
                label: `Đèn ${element.name || "phòng"}`,
                powerW: lamp.powerW,
                voltageV: lamp.voltageV,
                powerFactor: lamp.powerFactor,
                mountingHeightMm: lamp.mountingHeightMm,
                circuitId,
              });
            }
            store.addElements(newElements);
          }}
          className="rounded-xl bg-ink-900 px-3 py-2 text-[12px] font-semibold text-white disabled:opacity-40"
        >
          Gợi ý bố trí đèn ({targetLuxForRoom(element.name)} lux)
        </button>
        <p className="text-[11px] leading-relaxed text-ink-400">
          Thêm đèn trần theo diện tích phòng và độ rọi mục tiêu trong cấu hình —
          sửa/xoá tự do sau khi thêm.
        </p>
      </div>
    );
  }

  return (
    <div className="mt-2 space-y-3">
      <p className="text-[13px] font-semibold text-ink-900">
        Tường — {Math.round(polylineLength(element.points))} mm
      </p>
      <label className="block">
        <span className="label">Độ dày tường (mm)</span>
        <input
          key={element.id + element.thickness}
          type="number"
          min={0}
          max={2000}
          defaultValue={element.thickness}
          disabled={disabled}
          onBlur={(e) =>
            commitNumber(e.target.value, (el) =>
              el.kind === "wall" ? { ...el, thickness: Number(e.target.value) } : el,
            )
          }
          className="input"
        />
      </label>
      <p className="text-[12px] text-ink-400">
        Kéo đầu mút không di chuyển được từng điểm — dùng chọn toàn bộ tường rồi kéo
        để dịch chuyển cả đoạn.
      </p>
    </div>
  );
}
