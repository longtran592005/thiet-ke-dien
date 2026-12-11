"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Cable,
  Copy,
  DoorOpen,
  Download,
  FileImage,
  FileText,
  FileUp,
  Hand,
  Magnet,
  Maximize,
  MousePointer2,
  PencilRuler,
  RotateCw,
  Ruler,
  Save,
  Square,
  Trash2,
  Undo2,
  Redo2,
} from "lucide-react";
import { ELECTRICAL_CONFIG } from "@/config/electrical";
import { saveFloorAction } from "@/app/actions/floors";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import {
  DEVICE_CATALOG,
  createElementId,
  dataBounds,
  deviceCatalogItem,
  distance,
  elementCenter,
  placeOpeningOnWalls,
  pointToSegment,
  polylineLength,
  snapPoint,
  translateElementsWithAttachments,
  circuitColor,
  CIRCUIT_COLORS,
  migrateFloorData,
  withImageWidth,
  type CircuitElement,
  type DeviceType,
  type FloorData,
  type ImageElement,
  type FloorElement,
  type Phase,
  type Point,
} from "@/lib/floorplan/model";
import { generateDxf, slugifyDxfFileName } from "@/lib/floorplan/dxf";
import { parseDxfToFloorData } from "@/lib/floorplan/import-dxf";
import { useEditorStore, type EditorTool } from "@/lib/floorplan/store";

const editorStore = useEditorStore.getState;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Đọc file ảnh, thu nhỏ tối đa 1600px và trả về phần tử ảnh nền mặc định rộng 4000mm. */
async function fileToImageElement(file: File, center: Point): Promise<ImageElement> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Không đọc được file ảnh."));
      img.src = objectUrl;
    });
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Không xử lý được ảnh.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const widthMm = 4000;
    return {
      id: createElementId(),
      kind: "image",
      x: center.x,
      y: center.y,
      w: widthMm,
      h: Math.max(10, Math.round((widthMm * canvas.height) / Math.max(1, canvas.width))),
      rotation: 0,
      src: canvas.toDataURL("image/jpeg", 0.82),
      name: file.name,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function fitBoundsToView(
  bounds: { minX: number; minY: number; maxX: number; maxY: number },
  width: number,
  height: number,
): { scale: number; tx: number; ty: number } {
  const pad = 500;
  const bw = Math.max(1000, bounds.maxX - bounds.minX + pad * 2);
  const bh = Math.max(1000, bounds.maxY - bounds.minY + pad * 2);
  const scale = Math.min(width / bw, height / bh, 1);
  return {
    scale,
    tx: (width - bw * scale) / 2 - (bounds.minX - pad) * scale,
    ty: (height - bh * scale) / 2 - (bounds.minY - pad) * scale,
  };
}

type ViewState = { scale: number; tx: number; ty: number };

type EditorProps = {
  projectId: string;
  projectName?: string;
  userEmail?: string;
  floorId: string;
  floorName: string;
  initialData: FloorData;
  initialVersion: number;
  canEdit: boolean;
};

const PHASE_COLORS: Record<string, string> = {
  A: "#cf4b4b",
  B: "#e8a13a",
  C: "#2b93b8",
  "3P": "#11203a",
  "": "#5f7697",
};

export function FloorplanEditor({
  projectId,
  projectName,
  userEmail,
  floorId,
  floorName,
  initialData,
  initialVersion,
  canEdit,
}: EditorProps) {
  const elements = useEditorStore((s) => s.elements);
  const selectedIds = useEditorStore((s) => s.selectedIds);
  const tool = useEditorStore((s) => s.tool);
  const changeCounter = useEditorStore((s) => s.changeCounter);

  const [viewState, setViewState] = useState<ViewState | null>(null);
  const [size, setSize] = useState({ w: 900, h: 560 });
  const fittedView = fitBoundsToView(dataBounds(initialData), size.w, size.h);
  const view = viewState ?? fittedView;
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [pendingDeviceType, setPendingDeviceType] = useState<DeviceType>("socket");
  const [pendingWall, setPendingWall] = useState<Point[]>([]);
  const [pendingWire, setPendingWire] = useState<Point[]>([]);
  const pendingWallRef = useRef<Point[]>([]);
  const pendingWireRef = useRef<Point[]>([]);
  const pendingWireFromRef = useRef<string | null>(null);
  const setPendingWallBoth = useCallback((points: Point[]) => {
    pendingWallRef.current = points;
    setPendingWall(points);
  }, []);
  const setPendingWireBoth = useCallback((points: Point[]) => {
    pendingWireRef.current = points;
    setPendingWire(points);
  }, []);
  const [measure, setMeasure] = useState<{ a: Point; b: Point | null } | null>(null);
  const [cursor, setCursor] = useState<Point | null>(null);
  const [band, setBand] = useState<{ a: Point; b: Point } | null>(null);
  const [saveState, setSaveState] = useState<
    | { kind: "idle" }
    | { kind: "dirty" }
    | { kind: "saving" }
    | { kind: "saved"; at: string; version: number }
    | { kind: "error"; message: string }
  >({ kind: "idle" });
  const [serverVersion, setServerVersion] = useState(initialVersion);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const dxfInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{
    ids: string[];
    start: Point;
    startSnapped: Point;
    snapshot: FloorElement[];
    moved: boolean;
  } | null>(null);
  const panRef = useRef<{ x: number; y: number } | null>(null);
  const spaceRef = useRef(false);
  const clipboardRef = useRef<string[]>([]);
  const savingRef = useRef(false);
  const lastSavedCounterRef = useRef(0);
  const initializedFloorRef = useRef<string | null>(null);

  /* Khởi tạo dữ liệu tầng đồng bộ ngay lần render đầu (tránh effect chạy muộn xoá nét vẽ đầu tiên) */
  const [initialized] = useState(() => {
    editorStore().loadElements(migrateFloorData(initialData).elements);
    return true;
  });
  void initialized;

  useEffect(() => {
    if (initializedFloorRef.current !== floorId) {
      initializedFloorRef.current = floorId;
      lastSavedCounterRef.current = editorStore().changeCounter;
      setServerVersion(initialVersion);
      setSaveState({ kind: "idle" });
      setPendingWallBoth([]);
      setPendingWireBoth([]);
      setMeasure(null);
      setViewState(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [floorId]);

  useEffect(() => {
    const node = wrapRef.current;
    if (!node) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 50 && rect.height > 50) {
        setSize({ w: rect.width, h: rect.height });
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const fitView = useCallback(
    (
      bounds = dataBounds(
        editorStore().elements.length
          ? { elements: editorStore().elements }
          : initialData,
      ),
    ) => {
      setViewState(fitBoundsToView(bounds, size.w, size.h));
    },
    [size.w, size.h, initialData],
  );

  const toWorld = useCallback(
    (clientX: number, clientY: number): Point => {
      const rect = svgRef.current?.getBoundingClientRect();
      if (!rect || !view) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - view.tx) / view.scale,
        y: (clientY - rect.top - view.ty) / view.scale,
      };
    },
    [view],
  );

  const maybeSnap = useCallback(
    (p: Point): Point => snapPoint(p, 100, snapEnabled),
    [snapEnabled],
  );

  /* Zoom quanh con trỏ */
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const handler = (event: WheelEvent) => {
      event.preventDefault();
      const rect = svg.getBoundingClientRect();
      const mx = event.clientX - rect.left;
      const my = event.clientY - rect.top;
      setViewState((current) => {
        const base = current ?? fittedView;
        const factor = event.deltaY < 0 ? 1.12 : 0.89;
        const scale = Math.min(2, Math.max(0.005, base.scale * factor));
        const ratio = scale / base.scale;
        return {
          scale,
          tx: mx - (mx - base.tx) * ratio,
          ty: my - (my - base.ty) * ratio,
        };
      });
    };
    svg.addEventListener("wheel", handler, { passive: false });
    return () => svg.removeEventListener("wheel", handler);
  }, [fittedView]);

  /* Lưu tự động */
  const saveNow = useCallback(async () => {
    if (!canEdit || savingRef.current) return;
    savingRef.current = true;
    setSaveState({ kind: "saving" });
    let expectedVersion = serverVersion;
    try {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const sentCounter = editorStore().changeCounter;
        const result = await saveFloorAction({
          projectId,
          floorId,
          expectedVersion,
          data: { elements: editorStore().elements },
        });
        if (result.status !== "success" || typeof result.version !== "number") {
          setSaveState({ kind: "error", message: result.message });
          break;
        }
        expectedVersion = result.version;
        setServerVersion(result.version);
        lastSavedCounterRef.current = sentCounter;
        if (editorStore().changeCounter === sentCounter) {
          setSaveState({
            kind: "saved",
            at: new Date().toLocaleTimeString("vi-VN"),
            version: result.version,
          });
          break;
        }
      }
    } catch {
      setSaveState({ kind: "error", message: "Không lưu được bản vẽ. Kiểm tra kết nối rồi thử lại." });
    } finally {
      savingRef.current = false;
    }
  }, [canEdit, projectId, floorId, serverVersion]);

  useEffect(() => {
    if (!canEdit) return;
    if (changeCounter === lastSavedCounterRef.current) return;
    setSaveState({ kind: "dirty" });
    const timer = setTimeout(() => void saveNow(), 1200);
    return () => clearTimeout(timer);
  }, [changeCounter, canEdit, saveNow]);

  const finishWall = useCallback(() => {
    const raw = pendingWallRef.current;
    const points = raw.filter(
      (p, i) => i === 0 || Math.hypot(p.x - raw[i - 1].x, p.y - raw[i - 1].y) > 0,
    );
    if (points.length >= 2 && canEdit) {
      editorStore().addElements([
        { id: createElementId(), kind: "wall", points, thickness: 200 },
      ]);
      editorStore().setSelectedIds([]);
    }
    setPendingWallBoth([]);
  }, [canEdit, setPendingWallBoth]);

  const finishWire = useCallback(
    (extraPoint?: Point, toDeviceId?: string) => {
      const points = extraPoint ? [...pendingWireRef.current, extraPoint] : pendingWireRef.current;
      if (points.length >= 2 && canEdit) {
        const all = editorStore().elements;
        const fromDevice = all.find((el) => el.id === pendingWireFromRef.current);
        const toDevice = all.find((el) => el.id === toDeviceId);
        const circuitId =
          (fromDevice?.kind === "device" ? fromDevice.circuitId : null) ??
          (toDevice?.kind === "device" ? toDevice.circuitId : null);
        const circuit =
          all.find((el) => el.kind === "circuit" && el.id === circuitId) as CircuitElement | undefined;
        const id = createElementId();
        editorStore().addElements([
          {
            id,
            kind: "wire",
            points,
            circuit: circuit?.name ?? "",
            phase: circuit?.phase ?? "",
            loadW: 0,
            circuitId,
            fromDeviceId: pendingWireFromRef.current,
            toDeviceId: toDeviceId ?? null,
            routeHeightMm: ELECTRICAL_CONFIG.defaultRouteHeightMm,
          },
        ]);
        editorStore().setSelectedIds([id]);
      }
      pendingWireFromRef.current = null;
      setPendingWireBoth([]);
    },
    [canEdit, setPendingWireBoth],
  );

  const placeDevice = useCallback(
    (world: Point, type: DeviceType) => {
      if (!canEdit) return;
      const item = deviceCatalogItem(type);
      const id = createElementId();
      editorStore().addElements([
        {
          id,
          kind: "device",
          deviceType: type,
          x: world.x,
          y: world.y,
          w: item.w,
          h: item.h,
          rotation: 0,
          label: item.label,
          powerW: item.powerW,
          voltageV: item.voltageV,
          powerFactor: item.powerFactor,
          mountingHeightMm: item.mountingHeightMm,
          circuitId: null,
          ...(type === "panel"
            ? {
                demandFactor: ELECTRICAL_CONFIG.demandFactorDefault,
                parentPanelId: null,
              }
            : {}),
        },
      ]);
      editorStore().setSelectedIds([id]);
    },
    [canEdit],
  );

  const deviceAt = useCallback(
    (p: Point): FloorElement | undefined => {
      for (const el of useEditorStore.getState().elements) {
        if (el.kind !== "device") continue;
        if (Math.hypot(el.x - p.x, el.y - p.y) <= Math.max(el.w, el.h)) return el;
      }
      return undefined;
    },
    [],
  );

  const hitTest = useCallback((p: Point): string | null => {
    const els = useEditorStore.getState().elements;
    for (let i = els.length - 1; i >= 0; i -= 1) {
      const el = els[i];
      if (el.kind === "device") {
        if (Math.hypot(el.x - p.x, el.y - p.y) <= Math.max(el.w, el.h) * 0.75) return el.id;
      } else if (el.kind === "door" || el.kind === "window") {
        if (Math.hypot(el.x - p.x, el.y - p.y) <= el.width / 2 + 150) return el.id;
      } else if (el.kind === "image") {
        if (Math.hypot(el.x - p.x, el.y - p.y) <= Math.max(el.w, el.h) / 2) return el.id;
      }
    }
    for (let i = els.length - 1; i >= 0; i -= 1) {
      const el = els[i];
      if (el.kind !== "wire") continue;
      for (let j = 1; j < el.points.length; j += 1) {
        if (pointToSegment(p, el.points[j - 1], el.points[j]).distance <= 220) return el.id;
      }
    }
    for (let i = els.length - 1; i >= 0; i -= 1) {
      const el = els[i];
      if (el.kind !== "wall") continue;
      for (let j = 1; j < el.points.length; j += 1) {
        if (pointToSegment(p, el.points[j - 1], el.points[j]).distance <= 300) return el.id;
      }
    }
    return null;
  }, []);

  /* Bàn phím: xoá, undo/redo, copy/paste, xoay, huỷ */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
      if (event.code === "Space" && !typing) {
        spaceRef.current = true;
        event.preventDefault();
        return;
      }
      if (typing) return;
      const state = editorStore();
      if ((event.key === "Delete" || event.key === "Backspace") && canEdit) {
        state.deleteElements(state.selectedIds);
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) state.redo();
        else state.undo();
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") {
        event.preventDefault();
        state.redo();
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "c") {
        clipboardRef.current = [...state.selectedIds];
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "v" && canEdit) {
        event.preventDefault();
        if (clipboardRef.current.length > 0) state.duplicateElementsById(clipboardRef.current);
      } else if ((event.key === "r" || event.key === "R") && canEdit) {
        state.rotateElements(state.selectedIds, 45);
      } else if (event.key === "Enter") {
        if (useEditorStore.getState().tool === "wall") finishWall();
        if (useEditorStore.getState().tool === "wire") finishWire();
      } else if (event.key === "Escape") {
        setPendingWallBoth([]);
        setPendingWireBoth([]);
        setMeasure(null);
        state.setTool("select");
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === "Space") spaceRef.current = false;
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [canEdit, finishWall, finishWire, setPendingWallBoth, setPendingWireBoth]);

  const onPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!view) return;
    svgRef.current?.setPointerCapture(event.pointerId);
    if (event.button === 1 || spaceRef.current) {
      panRef.current = { x: event.clientX, y: event.clientY };
      return;
    }
    if (event.button !== 0) return;

    const raw = toWorld(event.clientX, event.clientY);
    const world = maybeSnap(raw);
    const effectiveTool = canEdit ? tool : "select";
    const state = editorStore();

    if (effectiveTool === "device") {
      placeDevice(world, pendingDeviceType);
      return;
    }
    if (effectiveTool === "wall") {
      const prev = pendingWallRef.current;
      const last = prev[prev.length - 1];
      if (!(last && Math.hypot(last.x - world.x, last.y - world.y) < 1)) {
        setPendingWallBoth([...prev, world]);
      }
      return;
    }
    if (effectiveTool === "door" || effectiveTool === "window") {
      const walls = state.elements.filter((el) => el.kind === "wall");
      const width = effectiveTool === "door" ? 900 : 1400;
      const placed = placeOpeningOnWalls(world, walls, width);
      const id = createElementId();
      state.addElements([
        { id, kind: effectiveTool, ...placed, width },
      ]);
      state.setSelectedIds([id]);
      return;
    }
    if (effectiveTool === "wire") {
      const device = deviceAt(raw);
      const point = device && device.kind === "device" ? { x: device.x, y: device.y } : world;
      if (pendingWireRef.current.length >= 1 && device && device.kind === "device") {
        finishWire(point, device.id);
      } else {
        if (pendingWireRef.current.length === 0) {
          pendingWireFromRef.current =
            device && device.kind === "device" ? device.id : null;
        }
        setPendingWireBoth([...pendingWireRef.current, point]);
      }
      return;
    }
    if (effectiveTool === "measure") {
      setMeasure((prev) =>
        !prev || (prev.a && prev.b) ? { a: world, b: null } : { ...prev, b: world },
      );
      return;
    }

    const hit = hitTest(raw);
    if (hit) {
      let nextSelection: string[];
      if (event.shiftKey) {
        state.toggleSelected(hit);
        nextSelection = state.selectedIds.includes(hit)
          ? state.selectedIds.filter((id) => id !== hit)
          : [...state.selectedIds, hit];
      } else if (state.selectedIds.includes(hit)) {
        nextSelection = state.selectedIds;
      } else {
        state.setSelectedIds([hit]);
        nextSelection = [hit];
      }
      if (canEdit && nextSelection.length > 0) {
        dragRef.current = {
          ids: nextSelection,
          start: raw,
          startSnapped: maybeSnap(raw),
          snapshot: structuredClone(state.elements),
          moved: false,
        };
      }
    } else {
      if (!event.shiftKey) state.setSelectedIds([]);
      setBand({ a: raw, b: raw });
    }
  };

  const onPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const raw = toWorld(event.clientX, event.clientY);
    setCursor(maybeSnap(raw));

    if (panRef.current && view) {
      const dx = event.clientX - panRef.current.x;
      const dy = event.clientY - panRef.current.y;
      panRef.current = { x: event.clientX, y: event.clientY };
      setViewState({ ...view, tx: view.tx + dx, ty: view.ty + dy });
      return;
    }

    const drag = dragRef.current;
    if (drag && canEdit) {
      const snapped = maybeSnap(raw);
      const dx = snapped.x - drag.startSnapped.x;
      const dy = snapped.y - drag.startSnapped.y;
      if (dx !== 0 || dy !== 0) drag.moved = true;
      const next = translateElementsWithAttachments(drag.snapshot, drag.ids, dx, dy);
      editorStore().replaceElements(next);
      return;
    }

    if (band) setBand({ a: band.a, b: raw });
  };

  const onPointerUp = () => {
    panRef.current = null;
    const drag = dragRef.current;
    if (drag) {
      if (drag.moved) editorStore().pushHistory(drag.snapshot);
      dragRef.current = null;
    }
    if (band) {
      const minX = Math.min(band.a.x, band.b.x);
      const maxX = Math.max(band.a.x, band.b.x);
      const minY = Math.min(band.a.y, band.b.y);
      const maxY = Math.max(band.a.y, band.b.y);
      if (Math.abs(band.b.x - band.a.x) > 5 || Math.abs(band.b.y - band.a.y) > 5) {
        const ids = editorStore()
          .elements.filter((el) => {
            if (el.kind === "wall" || el.kind === "wire") {
              return el.points.some((p) => p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY);
            }
            const c = elementCenter(el);
            return c.x >= minX && c.x <= maxX && c.y >= minY && c.y <= maxY;
          })
          .map((el) => el.id);
        editorStore().setSelectedIds(ids);
      }
      setBand(null);
    }
  };

  const onDrop = (event: React.DragEvent<SVGSVGElement>) => {
    event.preventDefault();
    const type = event.dataTransfer.getData("application/x-device-type") as DeviceType;
    if (!DEVICE_CATALOG.some((item) => item.type === type)) return;
    placeDevice(maybeSnap(toWorld(event.clientX, event.clientY)), type);
  };

  async function handleDxfImport(file: File) {
    if (!canEdit) return;
    try {
      const text = await file.text();
      const result = parseDxfToFloorData(text);
      if (result.data.elements.length === 0) {
        setImportMsg("Không đọc được phần tử hình học nào từ file DXF này (chỉ hỗ trợ LINE/LWPOLYLINE/CIRCLE/INSERT).");
        return;
      }
      editorStore().addElements(result.data.elements);
      const skippedNote = result.stats.skippedEntities > 0 ? ` Bỏ qua ${result.stats.skippedEntities} thực thể khác.` : "";
      setImportMsg(
        `Đã nhập DXF: ${result.stats.walls} tường, ${result.stats.devices} thiết bị (đơn vị gốc: ${result.unit}${result.unitScaleToMm !== 1 ? `, quy đổi x${result.unitScaleToMm}` : ""}).${skippedNote} Hãy kiểm tra vị trí trước khi dùng.`,
      );
    } catch {
      setImportMsg("Không đọc được file DXF. Kiểm tra lại file rồi thử lại.");
    }
  }

  async function handleImageImport(file: File) {
    if (!canEdit) return;
    try {
      const bounds = dataBounds({ elements: editorStore().elements });
      const center = {
        x: (bounds.minX + bounds.maxX) / 2,
        y: (bounds.minY + bounds.maxY) / 2,
      };
      const image = await fileToImageElement(file, center);
      editorStore().addElements([image]);
      editorStore().setSelectedIds([image.id]);
      setImportMsg(
        "Đã nhập ảnh nền (mặc định rộng 4000mm). Nhập bề rộng thật của một đoạn chuẩn trên ảnh ở thuộc tính ảnh để hiệu chỉnh tỷ lệ.",
      );
    } catch {
      setImportMsg("Không đọc được file ảnh. Thử ảnh JPG/PNG khác.");
    }
  }

  function exportPdf() {
    const svg = svgRef.current;
    if (!svg) return;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("width", "1100");
    clone.setAttribute("height", "760");
    clone.removeAttribute("class");
    const svgHtml = new XMLSerializer().serializeToString(clone);
    const stamp = new Date().toLocaleString("vi-VN");
    const circuitRows = editorStore()
      .elements.filter((el) => el.kind === "wire")
      .map(
        (wire) =>
          `<tr><td>${escapeHtml(wire.circuit || "Chưa đặt tên")}</td><td>${escapeHtml(wire.phase || "1φ")}</td><td>${(polylineLength(wire.points) / 1000).toFixed(1)} m</td></tr>`,
      )
      .join("");
    const html =
      `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(floorName)}</title>` +
      `<style>body{font-family:Arial,Helvetica,sans-serif;margin:24px;color:#11203a}` +
      `table{border-collapse:collapse;margin-top:12px}td,th{border:1px solid #93a6c0;padding:5px 10px;font-size:13px}` +
      `.warn{color:#b3261e;font-weight:bold}svg{background:#fbfcfe;border:1px solid #c3cede}</style></head><body>` +
      `<h2>${escapeHtml(projectName ?? "Dự án")} — ${escapeHtml(floorName)}</h2>` +
      svgHtml +
      `<table><tr><td><b>Dự án</b></td><td>${escapeHtml(projectName ?? "—")}</td><td><b>Tầng</b></td><td>${escapeHtml(floorName)}</td></tr>` +
      `<tr><td><b>Ngày xuất</b></td><td>${escapeHtml(stamp)}</td><td><b>Người xuất</b></td><td>${escapeHtml(userEmail ?? "—")}</td></tr>` +
      `<tr><td><b>Đơn vị</b></td><td>mm</td><td><b>Phiên bản tầng</b></td><td>v${serverVersion}</td></tr></table>` +
      (circuitRows
        ? `<h3>Lộ dây</h3><table><tr><th>Lộ</th><th>Pha</th><th>Chiều dài</th></tr>${circuitRows}</table>`
        : "") +
      `<p class="warn">Bản vẽ và tính toán đi kèm là sơ bộ — cần kỹ sư xác nhận trước khi thi công.</p>` +
      `<script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script>` +
      `</body></html>`;
    const win = window.open("", "_blank");
    if (!win) {
      setImportMsg("Trình duyệt đang chặn cửa sổ xuất PDF. Hãy cho phép popup rồi bấm lại.");
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  }

  const selected = elements.filter((el) => selectedIds.includes(el.id));
  const single = selected.length === 1 ? selected[0] : null;
  const wires = elements.filter((el) => el.kind === "wire");
  const circuits = elements.filter(
    (el): el is CircuitElement => el.kind === "circuit",
  );
  const totalWireMm = wires.reduce((sum, wire) => sum + polylineLength(wire.points), 0);

  const gridLines: { x1: number; y1: number; x2: number; y2: number; major: boolean }[] = [];
  if (view) {
    const x0 = -view.tx / view.scale;
    const x1 = x0 + size.w / view.scale;
    const y0 = -view.ty / view.scale;
    const y1 = y0 + size.h / view.scale;
    for (let x = Math.ceil(x0 / 500) * 500; x <= x1 && gridLines.length < 400; x += 500) {
      gridLines.push({ x1: x, y1: y0, x2: x, y2: y1, major: x % 2000 === 0 });
    }
    for (let y = Math.ceil(y0 / 500) * 500; y <= y1 && gridLines.length < 400; y += 500) {
      gridLines.push({ x1: x0, y1: y, x2: x1, y2: y, major: y % 2000 === 0 });
    }
  }

  const fontSize = view ? 15 / view.scale : 150;

  const toolButtons: { tool: EditorTool; label: string; icon: React.ReactNode }[] = [
    { tool: "select", label: "Chọn/di chuyển (V)", icon: <MousePointer2 className="h-4 w-4" /> },
    { tool: "wall", label: "Vẽ tường (W)", icon: <PencilRuler className="h-4 w-4" /> },
    { tool: "door", label: "Đặt cửa (D)", icon: <DoorOpen className="h-4 w-4" /> },
    { tool: "window", label: "Đặt cửa sổ", icon: <Square className="h-4 w-4" /> },
    { tool: "wire", label: "Vẽ dây theo lộ", icon: <Cable className="h-4 w-4" /> },
    { tool: "measure", label: "Đo kích thước (M)", icon: <Ruler className="h-4 w-4" /> },
  ];

  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-ink-900/8 px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[14.5px] font-bold text-ink-900">
            Mặt bằng — {floorName}
          </h2>
          <p className="text-[12px] text-ink-400">
            {elements.length} đối tượng · {wires.length} dây · tổng dây{" "}
            {(totalWireMm / 1000).toFixed(1)} m
          </p>
        </div>
        <span
          className={cn(
            "rounded-full border px-2.5 py-1 text-[11px] font-semibold",
            !canEdit
              ? "border-ink-900/10 bg-ink-900/5 text-ink-400"
              : saveState.kind === "error"
                ? "border-danger-500/30 bg-danger-100 text-[#8f2b2b]"
                : saveState.kind === "saved"
                  ? "border-leaf-500/30 bg-leaf-100 text-[#1d6b4a]"
                  : "border-wire-400/35 bg-wire-300/15 text-[#1b6079]",
          )}
        >
          {!canEdit
            ? "Chỉ xem"
            : saveState.kind === "saving"
              ? "Đang lưu…"
              : saveState.kind === "dirty"
                ? "Chưa lưu — tự lưu sau 1,2 giây"
                : saveState.kind === "saved"
                  ? `Đã lưu v${saveState.version} · ${saveState.at}`
                  : saveState.kind === "error"
                    ? saveState.message
                    : `Bản vẽ v${serverVersion}`}
        </span>
        {canEdit && saveState.kind === "error" ? (
          <button
            type="button"
            onClick={() => void saveNow()}
            className={buttonClass({ variant: "danger", size: "sm" })}
          >
            Thử lưu lại
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => {
            const dxf = generateDxf(
              { elements: editorStore().elements },
              { projectName, floorName },
            );
            const blob = new Blob([dxf], { type: "application/dxf" });
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement("a");
            anchor.href = url;
            anchor.download = slugifyDxfFileName(`${projectName ?? "du-an"}-${floorName}`);
            anchor.click();
            URL.revokeObjectURL(url);
          }}
          className={buttonClass({ variant: "secondary", size: "sm" })}
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Xuất DXF
        </button>
        <button
          type="button"
          onClick={() => exportPdf()}
          className={buttonClass({ variant: "secondary", size: "sm" })}
        >
          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
          Xuất PDF
        </button>
        {canEdit ? (
          <>
            <button
              type="button"
              onClick={() => dxfInputRef.current?.click()}
              className={buttonClass({ variant: "ghost", size: "sm" })}
            >
              <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
              Nhập DXF
            </button>
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className={buttonClass({ variant: "ghost", size: "sm" })}
            >
              <FileImage className="h-3.5 w-3.5" aria-hidden="true" />
              Nhập ảnh
            </button>
            <input
              ref={dxfInputRef}
              data-testid="import-dxf-input"
              type="file"
              accept=".dxf"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void handleDxfImport(file);
              }}
            />
            <input
              ref={imageInputRef}
              data-testid="import-image-input"
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void handleImageImport(file);
              }}
            />
          </>
        ) : null}
      </div>

      {importMsg ? (
        <p className="border-b border-wire-400/25 bg-[#eaf6fb] px-4 py-2.5 text-[12px] leading-relaxed text-[#1b6079]">
          {importMsg}
        </p>
      ) : null}

      {!canEdit ? (
        <p className="border-b border-ink-900/8 bg-paper px-4 py-2.5 text-[12px] text-ink-400">
          Bạn đang xem bản vẽ của người khác ở chế độ chỉ xem. Chỉ chủ dự án hoặc
          quản trị viên mới sửa và lưu được (kiểm tra ở server).
        </p>
      ) : null}

      <div className="grid lg:grid-cols-[248px_minmax(0,1fr)_280px]">
        {/* Cột trái: công cụ + thiết bị */}
        <aside className="order-2 border-t border-ink-900/8 p-3 lg:order-1 lg:border-r lg:border-t-0">
          <p className="eyebrow mb-2">Công cụ vẽ</p>
          <div className="flex flex-wrap gap-1.5 lg:grid lg:grid-cols-2">
            {toolButtons.map((item) => (
              <button
                key={item.tool}
                type="button"
                disabled={!canEdit && item.tool !== "select" && item.tool !== "measure"}
                onClick={() => {
                  editorStore().setTool(item.tool);
                  setPendingWallBoth([]);
                  setPendingWireBoth([]);
                  setMeasure(null);
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-[12px] font-semibold transition-colors disabled:opacity-40",
                  tool === item.tool
                    ? "border-ink-900 bg-ink-900 text-white"
                    : "border-ink-900/12 bg-white text-ink-700 hover:border-ink-900/25",
                )}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </div>

          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSnapEnabled((v) => !v)}
              aria-pressed={snapEnabled}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-[12px] font-semibold",
                snapEnabled
                  ? "border-wire-400/40 bg-wire-300/20 text-[#1b6079]"
                  : "border-ink-900/12 bg-white text-ink-400",
              )}
            >
              <Magnet className="h-3.5 w-3.5" /> Bắt điểm 100mm
            </button>
            <button
              type="button"
              onClick={() => fitView()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-ink-900/12 bg-white px-2.5 py-2 text-[12px] font-semibold text-ink-700 hover:border-ink-900/25"
            >
              <Maximize className="h-3.5 w-3.5" /> Vừa màn hình
            </button>
          </div>

          <p className="eyebrow mb-2 mt-5">Thiết bị — kéo thả hoặc bấm rồi bấm vào mặt bằng</p>
          <div className="grid grid-cols-2 gap-1.5">
            {DEVICE_CATALOG.map((item) => (
              <button
                key={item.type}
                type="button"
                draggable={canEdit}
                disabled={!canEdit}
                onDragStart={(event) => {
                  event.dataTransfer.setData("application/x-device-type", item.type);
                  event.dataTransfer.effectAllowed = "copy";
                }}
                onClick={() => {
                  setPendingDeviceType(item.type);
                  editorStore().setTool("device");
                }}
                className={cn(
                  "rounded-lg border px-2.5 py-2 text-left text-[12px] font-semibold transition-colors disabled:opacity-40",
                  tool === "device" && pendingDeviceType === item.type
                    ? "border-signal-400 bg-signal-300/20 text-signal-600"
                    : "border-ink-900/12 bg-white text-ink-700 hover:border-ink-900/25",
                )}
              >
                <span className="font-mono text-[11px] text-wire-500">{item.glyph}</span>{" "}
                {item.label}
              </button>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={!canEdit || selectedIds.length === 0}
              onClick={() => editorStore().rotateElements(selectedIds, 45)}
              className="inline-flex items-center gap-1 rounded-lg border border-ink-900/12 bg-white px-2.5 py-2 text-[12px] font-semibold text-ink-700 disabled:opacity-40"
            >
              <RotateCw className="h-3.5 w-3.5" /> Xoay 45°
            </button>
            <button
              type="button"
              disabled={!canEdit || selectedIds.length === 0}
              onClick={() => editorStore().duplicateElementsById(selectedIds)}
              className="inline-flex items-center gap-1 rounded-lg border border-ink-900/12 bg-white px-2.5 py-2 text-[12px] font-semibold text-ink-700 disabled:opacity-40"
            >
              <Copy className="h-3.5 w-3.5" /> Nhân bản
            </button>
            <button
              type="button"
              disabled={!canEdit || selectedIds.length === 0}
              onClick={() => editorStore().deleteElements(selectedIds)}
              className="inline-flex items-center gap-1 rounded-lg border border-danger-500/25 bg-white px-2.5 py-2 text-[12px] font-semibold text-danger-500 disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" /> Xoá
            </button>
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => editorStore().undo()}
              className="inline-flex items-center gap-1 rounded-lg border border-ink-900/12 bg-white px-2.5 py-2 text-[12px] font-semibold text-ink-700 disabled:opacity-40"
            >
              <Undo2 className="h-3.5 w-3.5" /> Hoàn tác
            </button>
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => editorStore().redo()}
              className="inline-flex items-center gap-1 rounded-lg border border-ink-900/12 bg-white px-2.5 py-2 text-[12px] font-semibold text-ink-700 disabled:opacity-40"
            >
              <Redo2 className="h-3.5 w-3.5" /> Làm lại
            </button>
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => void saveNow()}
              className="inline-flex items-center gap-1 rounded-lg bg-signal-500 px-2.5 py-2 text-[12px] font-semibold text-ink-950 disabled:opacity-40"
            >
              <Save className="h-3.5 w-3.5" /> Lưu ngay
            </button>
          </div>

          <p className="mt-4 flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-400">
            <Hand className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Giữ Space hoặc chuột giữa để di chuyển mặt bằng; lăn chuột để phóng to.
            Phím: Delete xoá, R xoay, Ctrl+Z/Y hoàn tác/làm lại, Ctrl+C/V nhân bản.
          </p>
        </aside>

        {/* Canvas */}
        <div ref={wrapRef} className="relative order-1 lg:order-2">
          <div className="paper-grid h-[440px] w-full sm:h-[560px]">
            <svg
              ref={svgRef}
              data-testid="floorplan-canvas"
              data-scale={view?.scale ?? 0}
              data-tx={view?.tx ?? 0}
              data-ty={view?.ty ?? 0}
              className="block h-full w-full touch-none"
              style={{ cursor: tool === "select" ? "default" : "crosshair" }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerLeave={() => setCursor(null)}
              onDoubleClick={() => {
                if (tool === "wall") finishWall();
                if (tool === "wire") finishWire();
              }}
              onDragOver={(event) => event.preventDefault()}
              onDrop={onDrop}
            >
              {view ? (
                <g transform={`translate(${view.tx} ${view.ty}) scale(${view.scale})`}>
                  {gridLines.map((line, i) => (
                    <line
                      key={i}
                      x1={line.x1}
                      y1={line.y1}
                      x2={line.x2}
                      y2={line.y2}
                      stroke={line.major ? "#c3cede" : "#e4eaf2"}
                      strokeWidth={line.major ? 18 : 10}
                    />
                  ))}
                  {elements
                    .filter((el) => el.kind === "image")
                    .map((el) => (
                      <ElementShape
                        key={el.id}
                        element={el}
                        circuits={circuits}
                        selected={selectedIds.includes(el.id)}
                        fontSize={fontSize}
                      />
                    ))}
                  {elements
                    .filter((el) => el.kind !== "image")
                    .map((el) => (
                      <ElementShape
                        key={el.id}
                        element={el}
                        circuits={circuits}
                        selected={selectedIds.includes(el.id)}
                        fontSize={fontSize}
                      />
                    ))}
                  {pendingWall.length > 0 ? (
                    <g>
                      <polyline
                        points={[...pendingWall, ...(cursor ? [cursor] : [])]
                          .map((p) => `${p.x},${p.y}`)
                          .join(" ")}
                        fill="none"
                        stroke="#cf8412"
                        strokeWidth={220}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      {pendingWall.map((p, i) => (
                        <circle key={i} cx={p.x} cy={p.y} r={90} fill="#cf8412" />
                      ))}
                    </g>
                  ) : null}
                  {pendingWire.length > 0 ? (
                    <g>
                      <polyline
                        points={[...pendingWire, ...(cursor ? [cursor] : [])]
                          .map((p) => `${p.x},${p.y}`)
                          .join(" ")}
                        fill="none"
                        stroke="#11203a"
                        strokeWidth={45}
                        strokeDasharray="120 80"
                      />
                      {pendingWire.map((p, i) => (
                        <circle key={i} cx={p.x} cy={p.y} r={80} fill="#11203a" />
                      ))}
                    </g>
                  ) : null}
                  {measure?.a && measure.b ? (
                    <g>
                      <line
                        x1={measure.a.x}
                        y1={measure.a.y}
                        x2={measure.b.x}
                        y2={measure.b.y}
                        stroke="#cf4b4b"
                        strokeWidth={40}
                      />
                      <text
                        x={(measure.a.x + measure.b.x) / 2}
                        y={(measure.a.y + measure.b.y) / 2 - 120}
                        textAnchor="middle"
                        fontSize={fontSize}
                        fontWeight={700}
                        fill="#cf4b4b"
                      >
                        {Math.round(distance(measure.a, measure.b))} mm
                      </text>
                    </g>
                  ) : null}
                  {band ? (
                    <rect
                      x={Math.min(band.a.x, band.b.x)}
                      y={Math.min(band.a.y, band.b.y)}
                      width={Math.abs(band.b.x - band.a.x)}
                      height={Math.abs(band.b.y - band.a.y)}
                      fill="rgba(47,147,184,0.12)"
                      stroke="#2b93b8"
                      strokeWidth={30}
                      strokeDasharray="140 100"
                    />
                  ) : null}
                </g>
              ) : null}
            </svg>
          </div>
          <div className="pointer-events-none absolute bottom-2 left-3 rounded-md bg-white/85 px-2 py-1 font-mono text-[11px] text-ink-400">
            {cursor ? `X ${Math.round(cursor.x)} · Y ${Math.round(cursor.y)} mm` : "— mm"}
            {view ? ` · zoom ${Math.round(view.scale * 10000) / 100}%` : ""}
          </div>
          {(pendingWall.length > 0 || pendingWire.length > 0) && cursor ? (
            <div className="pointer-events-none absolute right-3 top-2 rounded-md bg-ink-900 px-2.5 py-1 font-mono text-[11px] font-semibold text-white">
              Đoạn hiện tại:{" "}
              {Math.round(
                distance(
                  (pendingWall.length ? pendingWall : pendingWire)[
                    (pendingWall.length ? pendingWall : pendingWire).length - 1
                  ],
                  cursor,
                ),
              )}{" "}
              mm · Enter để kết thúc · Esc huỷ
            </div>
          ) : null}
        </div>

        {/* Cột phải: thuộc tính + lộ dây */}
        <aside className="order-3 border-t border-ink-900/8 p-4 lg:border-l lg:border-t-0">
          <p className="eyebrow">Thuộc tính</p>
          {selected.length === 0 ? (
            <p className="mt-2 text-[12.5px] leading-relaxed text-ink-400">
              Chọn một đối tượng trên mặt bằng để xem và sửa thuộc tính. Giữ Shift
              để chọn nhiều.
            </p>
          ) : selected.length > 1 ? (
            <p className="mt-2 text-[12.5px] text-ink-700">
              Đã chọn <strong>{selected.length} đối tượng</strong>. Kéo để di chuyển
              cả nhóm, R để xoay, Delete để xoá.
            </p>
          ) : single ? (
            <ElementProperties element={single} canEdit={canEdit} />
          ) : null}

          <p className="eyebrow mb-2 mt-6">Lộ điện ({circuits.length})</p>
          {canEdit ? (
            <button
              type="button"
              onClick={() => {
                const store = editorStore();
                const panels = store.elements.filter(
                  (el) => el.kind === "device" && el.deviceType === "panel",
                );
                const id = createElementId();
                store.addElements([
                  {
                    id,
                    kind: "circuit",
                    name: `Lộ ${circuits.length + 1}`,
                    panelId:
                      panels[0]?.kind === "device" ? panels[0].id : null,
                    phase: "",
                    breakerRatingA: null,
                    hasRcd: false,
                  },
                ]);
                store.setSelectedIds([id]);
              }}
              className="mb-2 w-full rounded-lg bg-ink-900 px-3 py-2 text-[12px] font-semibold text-white transition-colors hover:bg-ink-800"
            >
              + Thêm lộ mới
            </button>
          ) : null}
          {circuits.length === 0 ? (
            <p className="text-[12.5px] leading-relaxed text-ink-400">
              Chưa có lộ nào. Tạo lộ, chọn tủ điện cho lộ, rồi gán thiết bị vào lộ
              ở thuộc tính thiết bị. Vẽ dây giữa các thiết bị để nối chúng lại.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {circuits.map((circuit, index) => {
                const circuitDevices = elements.filter(
                  (el) => el.kind === "device" && el.circuitId === circuit.id,
                );
                const circuitWires = wires.filter((wire) => wire.circuitId === circuit.id);
                const loadW = circuitDevices.reduce(
                  (sum, d) => sum + (d.kind === "device" ? d.powerW : 0),
                  0,
                );
                return (
                  <li key={circuit.id}>
                    <button
                      type="button"
                      onClick={() => editorStore().setSelectedIds([circuit.id])}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-[12px]",
                        selectedIds.includes(circuit.id)
                          ? "border-ink-900 bg-ink-900 text-white"
                          : "border-ink-900/10 bg-white text-ink-700 hover:border-ink-900/25",
                      )}
                    >
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ background: CIRCUIT_COLORS[index % CIRCUIT_COLORS.length] }}
                      />
                      <span className="min-w-0 flex-1 truncate font-semibold">
                        {circuit.name || "Lộ chưa đặt tên"}
                      </span>
                      <span className="font-mono text-[11px] opacity-70">
                        {circuitDevices.length}TB · {circuitWires.length} dây · {loadW}W
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-4 text-[11px] leading-relaxed text-ink-400">
            Màu dây và chấm trên thiết bị theo màu của lộ. Kiểm tra tiêu chuẩn màu
            dây hiện hành là việc của kỹ sư xác nhận.
          </p>
        </aside>
      </div>
    </section>
  );
}

function ElementShape({
  element,
  circuits = [],
  selected,
  fontSize,
}: {
  element: FloorElement;
  circuits?: CircuitElement[];
  selected: boolean;
  fontSize: number;
}) {
  const outline = selected ? "#eda32b" : undefined;

  if (element.kind === "wall") {
    const points = element.points.map((p) => `${p.x},${p.y}`).join(" ");
    return (
      <g>
        {selected ? (
          <polyline
            points={points}
            fill="none"
            stroke="#eda32b"
            strokeWidth={element.thickness + 160}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={0.45}
          />
        ) : null}
        <polyline
          points={points}
          fill="none"
          stroke="#11203a"
          strokeWidth={element.thickness}
          strokeLinecap="square"
          strokeLinejoin="miter"
        />
        {element.points.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={70} fill="#11203a" />
        ))}
        {element.points.slice(1).map((p, i) => {
          const a = element.points[i];
          return (
            <text
              key={`len-${i}`}
              x={(a.x + p.x) / 2}
              y={(a.y + p.y) / 2 - 140}
              textAnchor="middle"
              fontSize={fontSize * 0.8}
              fill="#5f7697"
            >
              {Math.round(distance(a, p))}
            </text>
          );
        })}
      </g>
    );
  }

  if (element.kind === "door") {
    return (
      <g transform={`translate(${element.x} ${element.y}) rotate(${element.angle})`}>
        <line x1={-element.width / 2} y1={0} x2={element.width / 2} y2={0} stroke={outline ?? "#11203a"} strokeWidth={selected ? 90 : 60} />
        <path
          d={`M ${-element.width / 2} 0 A ${element.width} ${element.width} 0 0 1 ${element.width / 2} ${element.width}`}
          fill="none"
          stroke={outline ?? "#8a94a6"}
          strokeWidth={45}
          strokeDasharray="90 70"
        />
        <line x1={-element.width / 2} y1={0} x2={-element.width / 2} y2={element.width} stroke={outline ?? "#5f7697"} strokeWidth={55} />
        <text x={0} y={-160} textAnchor="middle" fontSize={fontSize * 0.8} fill="#5f7697">
          C {element.width}
        </text>
      </g>
    );
  }

  if (element.kind === "window") {
    return (
      <g transform={`translate(${element.x} ${element.y}) rotate(${element.angle})`}>
        <rect
          x={-element.width / 2}
          y={-70}
          width={element.width}
          height={140}
          fill="#d9eef7"
          stroke={outline ?? "#2b93b8"}
          strokeWidth={selected ? 90 : 55}
        />
        <line x1={-element.width / 2} y1={0} x2={element.width / 2} y2={0} stroke={outline ?? "#2b93b8"} strokeWidth={40} />
        <text x={0} y={-220} textAnchor="middle" fontSize={fontSize * 0.8} fill="#1b6079">
          S {element.width}
        </text>
      </g>
    );
  }

  if (element.kind === "wire") {
    const points = element.points.map((p) => `${p.x},${p.y}`).join(" ");
    const mid = element.points[Math.floor(element.points.length / 2)];
    const wireColor = element.circuitId
      ? circuitColor(element.circuitId, circuits)
      : (PHASE_COLORS[element.phase] ?? PHASE_COLORS[""]);
    const circuitName =
      circuits.find((circuit) => circuit.id === element.circuitId)?.name ?? element.circuit;
    return (
      <g>
        {selected ? (
          <polyline points={points} fill="none" stroke="#eda32b" strokeWidth={180} opacity={0.4} />
        ) : null}
        <polyline
          points={points}
          fill="none"
          stroke={wireColor}
          strokeWidth={selected ? 80 : 45}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {element.points.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={65} fill={wireColor} />
        ))}
        {circuitName ? (
          <text
            x={mid.x}
            y={mid.y - 160}
            textAnchor="middle"
            fontSize={fontSize * 0.85}
            fontWeight={600}
            fill="#11203a"
          >
            {circuitName}
          </text>
        ) : null}
      </g>
    );
  }

  if (element.kind === "image") {
    return (
      <g transform={`translate(${element.x} ${element.y}) rotate(${element.rotation})`}>
        <image
          href={element.src}
          x={-element.w / 2}
          y={-element.h / 2}
          width={element.w}
          height={element.h}
          preserveAspectRatio="none"
          opacity={0.92}
        />
        {selected ? (
          <rect
            x={-element.w / 2}
            y={-element.h / 2}
            width={element.w}
            height={element.h}
            fill="none"
            stroke="#eda32b"
            strokeWidth={70}
            strokeDasharray="180 120"
          />
        ) : null}
      </g>
    );
  }

  if (element.kind === "circuit") {
    return null;
  }

  const item = deviceCatalogItem(element.deviceType);
  return (
    <g transform={`translate(${element.x} ${element.y}) rotate(${element.rotation})`}>
      <rect
        x={-element.w / 2 - (selected ? 60 : 0)}
        y={-element.h / 2 - (selected ? 60 : 0)}
        width={element.w + (selected ? 120 : 0)}
        height={element.h + (selected ? 120 : 0)}
        rx={90}
        fill={selected ? "rgba(237,163,43,0.18)" : "rgba(255,255,255,0.92)"}
        stroke={outline ?? "#2b93b8"}
        strokeWidth={selected ? 80 : 50}
      />
      <text
        x={0}
        y={fontSize * 0.42}
        textAnchor="middle"
        fontSize={fontSize}
        fontWeight={700}
        fill="#1b6079"
      >
        {item.glyph}
      </text>
      {element.circuitId ? (
        <circle
          cx={element.w / 2}
          cy={-element.h / 2}
          r={Math.max(26, fontSize * 0.38)}
          fill={circuitColor(element.circuitId, circuits)}
          stroke="#ffffff"
          strokeWidth={Math.max(10, fontSize * 0.12)}
        />
      ) : null}
      {element.label ? (
        <text
          x={0}
          y={element.h / 2 + fontSize * 1.1}
          textAnchor="middle"
          fontSize={fontSize * 0.8}
          fill="#29446b"
        >
          {element.label}
        </text>
      ) : null}
    </g>
  );
}

function ElementProperties({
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
