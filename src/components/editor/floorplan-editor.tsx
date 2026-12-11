"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Box,
  Cable,
  Copy,
  DoorOpen,
  Download,
  Eye,
  EyeOff,
  FileImage,
  FileText,
  FileUp,
  FlipHorizontal2,
  Hand,
  Magnet,
  Maximize,
  MousePointer2,
  PencilRuler,
  RotateCw,
  Ruler,
  Save,
  Search,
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
  FURNITURE_CATALOG,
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
  CIRCUIT_COLORS,
  migrateFloorData,
  type CircuitElement,
  type DeviceCatalogItem,
  type DeviceType,
  type FloorData,
  type ImageElement,
  type FloorElement,
  type OpeningElement,
  type Point,
} from "@/lib/floorplan/model";
import { generateDxf, slugifyDxfFileName } from "@/lib/floorplan/dxf";
import { buildBom, bomTotalVnd } from "@/lib/floorplan/bom";
import { calculateCircuits, calculatePanels } from "@/lib/floorplan/electrical";
import { buildDossierHtml } from "@/lib/floorplan/pdf-dossier";
import { parseDxfToFloorData } from "@/lib/floorplan/import-dxf";
import { useEditorStore, type EditorTool } from "@/lib/floorplan/store";
import { ElementProperties } from "./element-properties";
import { ElementShape } from "./element-shape";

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
  const [pendingRect, setPendingRect] = useState<Point | null>(null);
  const [wallLenInput, setWallLenInput] = useState("");
  const wallLenRef = useRef("");
  const cursorRef = useRef<Point | null>(null);
  const [paletteQuery, setPaletteQuery] = useState("");
  const [paletteCategory, setPaletteCategory] = useState<"all" | "dien" | "noithat">("all");
  const [pendingCustomId, setPendingCustomId] = useState<string | null>(null);
  const [hiddenKinds, setHiddenKinds] = useState<Set<string>>(new Set());
  const [showOnboard, setShowOnboard] = useState(false);
  const [customDevices, setCustomDevices] = useState<
    { id: string; name: string; w: number; h: number; powerW: number; voltageV: number; powerFactor: number; mountingHeightMm: number }[]
  >(() => {
    try {
      const raw = localStorage.getItem("tkd-custom-devices");
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("tkd-custom-devices", JSON.stringify(customDevices));
    } catch {
      // Lưu trữ cục bộ lỗi thì bỏ qua.
    }
  }, [customDevices]);
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        setShowOnboard(localStorage.getItem("tkd-onboarded") !== "1");
      } catch {
        setShowOnboard(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);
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

  /**
   * Bắt điểm khi vẽ tường: đầu mút thiết bị/tường/cửa → điểm giữa đoạn tường →
   * vuông góc với đoạn trước (khi hướng đi gần vuông góc) → lưới 100mm.
   */
  const snapForWall = useCallback(
    (raw: Point): Point => {
      const els = editorStore().elements;
      const candidates: Point[] = [];
      for (const el of els) {
        if (el.kind === "wall") {
          candidates.push(...el.points);
          for (let i = 1; i < el.points.length; i += 1) {
            candidates.push({
              x: (el.points[i - 1].x + el.points[i].x) / 2,
              y: (el.points[i - 1].y + el.points[i].y) / 2,
            });
          }
        } else if (el.kind === "device" || el.kind === "door" || el.kind === "window" || el.kind === "image" || el.kind === "room") {
          candidates.push({ x: el.x, y: el.y });
        }
      }
      let best: Point | null = null;
      let bestDist = 350;
      for (const candidate of candidates) {
        const d = Math.hypot(candidate.x - raw.x, candidate.y - raw.y);
        if (d < bestDist) {
          bestDist = d;
          best = candidate;
        }
      }
      if (best) return { ...best };

      const pending = pendingWallRef.current;
      if (pending.length >= 2) {
        const last = pending[pending.length - 1];
        const prev = pending[pending.length - 2];
        const segLen = Math.hypot(last.x - prev.x, last.y - prev.y);
        if (segLen > 0) {
          const ux = (last.x - prev.x) / segLen;
          const uy = (last.y - prev.y) / segLen;
          const rel = { x: raw.x - last.x, y: raw.y - last.y };
          const relLen = Math.hypot(rel.x, rel.y);
          if (relLen > 50) {
            for (const sign of [1, -1]) {
              const px = -uy * sign;
              const py = ux * sign;
              const cos = (rel.x * px + rel.y * py) / relLen;
              if (cos > 0.966) {
                const t = rel.x * px + rel.y * py;
                return { x: last.x + px * t, y: last.y + py * t };
              }
            }
          }
        }
      }
      return maybeSnap(raw);
    },
    [maybeSnap],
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

  const placeCustomDevice = useCallback(
    (
      world: Point,
      def: {
        name: string;
        w: number;
        h: number;
        powerW: number;
        voltageV: number;
        powerFactor: number;
        mountingHeightMm: number;
      },
    ) => {
      if (!canEdit) return;
      const id = createElementId();
      editorStore().addElements([
        {
          id,
          kind: "device",
          deviceType: "custom",
          x: world.x,
          y: world.y,
          w: def.w,
          h: def.h,
          rotation: 0,
          label: def.name,
          powerW: def.powerW,
          voltageV: def.voltageV,
          powerFactor: def.powerFactor,
          mountingHeightMm: def.mountingHeightMm,
          circuitId: null,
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
      if (
        canEdit &&
        state.tool === "wall" &&
        pendingWallRef.current.length >= 1 &&
        /^[0-9]$/.test(event.key)
      ) {
        wallLenRef.current += event.key;
        setWallLenInput(wallLenRef.current);
        return;
      }
      if (
        canEdit &&
        state.tool === "wall" &&
        event.key === "Backspace" &&
        wallLenRef.current
      ) {
        wallLenRef.current = wallLenRef.current.slice(0, -1);
        setWallLenInput(wallLenRef.current);
        event.preventDefault();
        return;
      }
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
        if (state.tool === "wall") {
          if (wallLenRef.current) {
            const len = Number(wallLenRef.current);
            const pend = pendingWallRef.current;
            const last = pend[pend.length - 1];
            if (len > 0 && last) {
              let dirX = 1;
              let dirY = 0;
              const cur = cursorRef.current;
              if (cur && Math.hypot(cur.x - last.x, cur.y - last.y) > 1) {
                dirX = cur.x - last.x;
                dirY = cur.y - last.y;
              } else if (pend.length >= 2) {
                const prev = pend[pend.length - 2];
                dirX = last.x - prev.x;
                dirY = last.y - prev.y;
              }
              const dl = Math.hypot(dirX, dirY) || 1;
              const nextPoint = {
                x: Math.round(last.x + (dirX / dl) * len),
                y: Math.round(last.y + (dirY / dl) * len),
              };
              setPendingWallBoth([...pend, nextPoint]);
            }
            wallLenRef.current = "";
            setWallLenInput("");
          } else {
            finishWall();
          }
        }
        if (state.tool === "wire") finishWire();
      } else if (event.key === "Escape") {
        wallLenRef.current = "";
        setWallLenInput("");
        setPendingRect(null);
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
      if (pendingCustomId) {
        const def = customDevices.find((item) => item.id === pendingCustomId);
        if (def) placeCustomDevice(world, def);
      } else {
        placeDevice(world, pendingDeviceType);
      }
      return;
    }
    if (effectiveTool === "wall") {
      const wp = snapForWall(raw);
      const prev = pendingWallRef.current;
      const last = prev[prev.length - 1];
      if (!(last && Math.hypot(last.x - wp.x, last.y - wp.y) < 1)) {
        setPendingWallBoth([...prev, wp]);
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
    if (effectiveTool === "room") {
      if (!pendingRect) {
        setPendingRect(world);
      } else {
        const x1 = Math.min(pendingRect.x, world.x);
        const x2 = Math.max(pendingRect.x, world.x);
        const y1 = Math.min(pendingRect.y, world.y);
        const y2 = Math.max(pendingRect.y, world.y);
        setPendingRect(null);
        if (x2 - x1 >= 100 && y2 - y1 >= 100 && canEdit) {
          const roomCount = state.elements.filter((el) => el.kind === "room").length;
          state.addElements([
            {
              id: createElementId(),
              kind: "wall",
              thickness: 200,
              points: [
                { x: x1, y: y1 },
                { x: x2, y: y1 },
                { x: x2, y: y2 },
                { x: x1, y: y2 },
                { x: x1, y: y1 },
              ],
            },
            {
              id: createElementId(),
              kind: "room",
              x: (x1 + x2) / 2,
              y: (y1 + y2) / 2,
              w: x2 - x1,
              h: y2 - y1,
              name: `Phòng ${roomCount + 1}`,
            },
          ]);
        }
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
    cursorRef.current = raw;
    setCursor(tool === "wall" ? snapForWall(raw) : maybeSnap(raw));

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
    const rawType = event.dataTransfer.getData("application/x-device-type");
    const world = maybeSnap(toWorld(event.clientX, event.clientY));
    if (rawType.startsWith("custom:")) {
      const def = customDevices.find((item) => item.id === rawType.slice("custom:".length));
      if (def) placeCustomDevice(world, def);
      return;
    }
    const type = rawType as DeviceType;
    if (![...DEVICE_CATALOG, ...FURNITURE_CATALOG].some((item) => item.type === type)) return;
    placeDevice(world, type);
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

  function getPlanSvgHtml(): string | null {
    const svg = svgRef.current;
    if (!svg) return null;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("width", "1100");
    clone.setAttribute("height", "760");
    clone.removeAttribute("class");
    return new XMLSerializer().serializeToString(clone);
  }

  function openPrintHtml(html: string) {
    const win = window.open("", "_blank");
    if (!win) {
      setImportMsg("Trình duyệt đang chặn cửa sổ xuất PDF. Hãy cho phép popup rồi bấm lại.");
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  }

  function exportPdf() {
    const svgHtml = getPlanSvgHtml();
    if (!svgHtml) return;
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
    openPrintHtml(html);
  }

  function exportDossierPdf() {
    const svgHtml = getPlanSvgHtml();
    if (!svgHtml) return;
    const data = { elements: editorStore().elements };
    const calculations = calculateCircuits(data);
    const panels = calculatePanels(data, calculations);
    const bomRows = buildBom(data, calculations, panels);
    const html = buildDossierHtml({
      projectName: projectName ?? "Dự án",
      floorName,
      userEmail,
      stamp: new Date().toLocaleString("vi-VN"),
      floorVersion: serverVersion,
      planSvgHtml: svgHtml,
      panels,
      calculations,
      bomRows,
      totalVnd: bomTotalVnd(bomRows),
    });
    openPrintHtml(html);
  }

  const selected = elements.filter((el) => selectedIds.includes(el.id));
  const single = selected.length === 1 ? selected[0] : null;
  const wires = elements.filter((el) => el.kind === "wire");
  const circuits = elements.filter(
    (el): el is CircuitElement => el.kind === "circuit",
  );
  const paletteItems: (DeviceCatalogItem & { customId?: string })[] = [
    ...DEVICE_CATALOG,
    ...FURNITURE_CATALOG,
    ...customDevices.map((def) => ({
      type: "custom" as const,
      label: def.name,
      w: def.w,
      h: def.h,
      glyph: def.name.slice(0, 2).toUpperCase(),
      category: "dien" as const,
      powerW: def.powerW,
      voltageV: def.voltageV,
      powerFactor: def.powerFactor,
      mountingHeightMm: def.mountingHeightMm,
      customId: def.id,
    })),
  ].filter((item) => {
    if (paletteCategory !== "all" && item.category !== paletteCategory) return false;
    const q = paletteQuery.trim().toLowerCase();
    return !q || item.label.toLowerCase().includes(q);
  });
  const visibleElements = elements.filter((el) => {
    const group =
      el.kind === "door" || el.kind === "window" ? "opening" : el.kind;
    return !hiddenKinds.has(group);
  });
  const openings = elements.filter(
    (el): el is OpeningElement => el.kind === "door" || el.kind === "window",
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
    { tool: "room", label: "Phòng chữ nhật", icon: <Box className="h-4 w-4" /> },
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
        <button
          type="button"
          onClick={() => exportDossierPdf()}
          className={buttonClass({ variant: "secondary", size: "sm" })}
        >
          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
          Hồ sơ PDF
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

          <p className="eyebrow mb-2 mt-5">Thiết bị &amp; nội thất — kéo thả hoặc bấm rồi bấm vào mặt bằng</p>
          <div className="mb-2 flex gap-1.5">
            <label className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-300" aria-hidden="true" />
              <input
                value={paletteQuery}
                onChange={(e) => setPaletteQuery(e.target.value)}
                placeholder="Tìm thiết bị…"
                aria-label="Tìm thiết bị"
                className="input h-9 pl-8 text-[12.5px]"
              />
            </label>
          </div>
          <div className="mb-2 flex gap-1.5">
            {(
              [
                ["all", "Tất cả"],
                ["dien", "Thiết bị điện"],
                ["noithat", "Nội thất"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setPaletteCategory(value)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-[11px] font-semibold",
                  paletteCategory === value
                    ? "border-ink-900 bg-ink-900 text-white"
                    : "border-ink-900/12 bg-white text-ink-400 hover:border-ink-900/25",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="scrollbar-thin grid max-h-[260px] grid-cols-2 gap-1.5 overflow-y-auto pr-0.5">
            {paletteItems.map((item) => (
              <button
                key={item.customId ?? item.type}
                type="button"
                draggable={canEdit}
                disabled={!canEdit}
                onDragStart={(event) => {
                  event.dataTransfer.setData(
                    "application/x-device-type",
                    item.customId ? `custom:${item.customId}` : item.type,
                  );
                  event.dataTransfer.effectAllowed = "copy";
                }}
                onClick={() => {
                  if (item.customId) {
                    setPendingCustomId(item.customId);
                  } else {
                    setPendingCustomId(null);
                    setPendingDeviceType(item.type);
                  }
                  editorStore().setTool("device");
                }}
                title={`${item.label} — ${item.powerW}W · ${item.mountingHeightMm}mm`}
                className={cn(
                  "rounded-lg border px-2.5 py-2 text-left text-[12px] font-semibold transition-colors disabled:opacity-40",
                  tool === "device" &&
                    ((item.customId && pendingCustomId === item.customId) ||
                      (!item.customId && !pendingCustomId && pendingDeviceType === item.type))
                    ? "border-signal-400 bg-signal-300/20 text-signal-600"
                    : "border-ink-900/12 bg-white text-ink-700 hover:border-ink-900/25",
                )}
              >
                <span className="font-mono text-[11px] text-wire-500">{item.glyph}</span>{" "}
                {item.label}
              </button>
            ))}
            {paletteItems.length === 0 ? (
              <p className="col-span-2 py-3 text-center text-[12px] text-ink-400">
                Không tìm thấy thiết bị phù hợp.
              </p>
            ) : null}
          </div>
          {canEdit ? (
            <details className="mt-2 rounded-lg border border-dashed border-ink-900/15 bg-paper/60 p-2.5">
              <summary className="cursor-pointer text-[12px] font-semibold text-ink-700">
                + Tự tạo thiết bị
              </summary>
              <form
                className="mt-2 grid grid-cols-2 gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  const data = new FormData(event.currentTarget);
                  const name = String(data.get("customName") ?? "").trim();
                  if (!name) return;
                  setCustomDevices((prev) => [
                    ...prev,
                    {
                      id: createElementId(),
                      name,
                      w: Math.max(10, Number(data.get("customW")) || 200),
                      h: Math.max(10, Number(data.get("customH")) || 200),
                      powerW: Math.max(0, Number(data.get("customPower")) || 0),
                      voltageV: 220,
                      powerFactor: 0.85,
                      mountingHeightMm: Math.max(0, Number(data.get("customMount")) || 300),
                    },
                  ]);
                  event.currentTarget.reset();
                }}
              >
                <input name="customName" required placeholder="Tên thiết bị" aria-label="Tên thiết bị tự tạo" className="input col-span-2 h-8 text-[12px]" />
                <input name="customW" type="number" min={10} defaultValue={200} placeholder="Rộng mm" aria-label="Chiều rộng mm" className="input h-8 text-[12px]" />
                <input name="customH" type="number" min={10} defaultValue={200} placeholder="Sâu mm" aria-label="Chiều sâu mm" className="input h-8 text-[12px]" />
                <input name="customPower" type="number" min={0} defaultValue={0} placeholder="Công suất W" aria-label="Công suất W" className="input h-8 text-[12px]" />
                <input name="customMount" type="number" min={0} defaultValue={300} placeholder="Độ cao lắp mm" aria-label="Độ cao lắp mm" className="input h-8 text-[12px]" />
                <button type="submit" className="col-span-2 rounded-lg bg-ink-900 py-1.5 text-[12px] font-semibold text-white">
                  Thêm vào thư viện
                </button>
              </form>
            </details>
          ) : null}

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
              onClick={() => editorStore().mirrorElementsById(selectedIds)}
              className="inline-flex items-center gap-1 rounded-lg border border-ink-900/12 bg-white px-2.5 py-2 text-[12px] font-semibold text-ink-700 disabled:opacity-40"
            >
              <FlipHorizontal2 className="h-3.5 w-3.5" /> Đối xứng
            </button>
            <button
              type="button"
              disabled={!canEdit || selectedIds.length === 0}
              onClick={() => editorStore().alignElementsById(selectedIds, "left")}
              className="inline-flex items-center gap-1 rounded-lg border border-ink-900/12 bg-white px-2.5 py-2 text-[12px] font-semibold text-ink-700 disabled:opacity-40"
            >
              Căn trái
            </button>
            <button
              type="button"
              disabled={!canEdit || selectedIds.length === 0}
              onClick={() => editorStore().alignElementsById(selectedIds, "top")}
              className="inline-flex items-center gap-1 rounded-lg border border-ink-900/12 bg-white px-2.5 py-2 text-[12px] font-semibold text-ink-700 disabled:opacity-40"
            >
              Căn trên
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
          <details className="mt-3 rounded-lg border border-ink-900/8 bg-paper/60 p-2.5">
            <summary className="cursor-pointer text-[12px] font-semibold text-ink-700">
              Danh sách phím tắt
            </summary>
            <ul className="mt-2 space-y-1 text-[11.5px] leading-relaxed text-ink-600">
              <li><strong>Space / chuột giữa</strong>: di chuyển mặt bằng</li>
              <li><strong>Wheel</strong>: phóng to/thu nhỏ quanh con trỏ</li>
              <li><strong>Enter</strong>: kết thúc tường/dây; khi đang vẽ tường, gõ số trước rồi Enter để đặt đúng chiều dài đoạn</li>
              <li><strong>Double-click</strong>: kết thúc tường/dây</li>
              <li><strong>Esc</strong>: huỷ đang vẽ, về công cụ chọn</li>
              <li><strong>Delete</strong>: xoá đối tượng đã chọn</li>
              <li><strong>R</strong>: xoay 45°</li>
              <li><strong>Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y</strong>: hoàn tác / làm lại</li>
              <li><strong>Ctrl+C / Ctrl+V</strong>: sao chép / dán đối tượng</li>
              <li><strong>Shift + bấm</strong>: chọn nhiều đối tượng</li>
              <li><strong>Kéo chuột trên nền</strong>: chọn theo vùng</li>
            </ul>
          </details>
        </aside>

        {/* Canvas */}
        <div className="relative order-1 lg:order-2">
          <div ref={wrapRef} className="paper-grid h-[440px] w-full sm:h-[560px]">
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
                  {visibleElements
                    .filter((el) => el.kind === "image")
                    .map((el) => (
                      <ElementShape
                        key={el.id}
                        element={el}
                        circuits={circuits}
                        openings={openings}
                        selected={selectedIds.includes(el.id)}
                        fontSize={fontSize}
                      />
                    ))}
                  {visibleElements
                    .filter((el) => el.kind !== "image")
                    .map((el) => (
                      <ElementShape
                        key={el.id}
                        element={el}
                        circuits={circuits}
                        openings={openings}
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
                  {pendingRect && cursor ? (
                    <rect
                      x={Math.min(pendingRect.x, cursor.x)}
                      y={Math.min(pendingRect.y, cursor.y)}
                      width={Math.abs(cursor.x - pendingRect.x)}
                      height={Math.abs(cursor.y - pendingRect.y)}
                      fill="rgba(237,163,43,0.10)"
                      stroke="#cf8412"
                      strokeWidth={60}
                      strokeDasharray="180 120"
                    />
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
          {showOnboard ? (
            <div className="pointer-events-none absolute left-3 top-3 z-10 max-w-[320px] rounded-2xl border border-ink-900/10 bg-white/95 p-4 shadow-[var(--shadow-lift)]">
              <p className="text-[13px] font-bold text-ink-900">Bắt đầu vẽ trong 3 bước</p>
              <ol className="mt-2 list-decimal space-y-1 pl-4 text-[12px] leading-relaxed text-ink-600">
                <li>Chọn “Phòng chữ nhật” hoặc “Vẽ tường”, bấm các điểm để dựng phòng (gõ số + Enter để nhập đúng chiều dài đoạn).</li>
                <li>Kéo thả thiết bị từ thư viện bên trái, đặt cửa lên tường.</li>
                <li>Tạo lộ điện, gán thiết bị vào lộ, vẽ dây giữa các thiết bị — tải tự tính ở panel bên dưới.</li>
              </ol>
              <button
                type="button"
                onClick={() => {
                  setShowOnboard(false);
                  try {
                    localStorage.setItem("tkd-onboarded", "1");
                  } catch {
                    // bỏ qua lưu trữ cục bộ
                  }
                }}
                className="pointer-events-auto mt-3 rounded-xl bg-ink-900 px-4 py-2 text-[12.5px] font-semibold text-white"
              >
                Bắt đầu
              </button>
            </div>
          ) : null}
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
              {wallLenInput ? (
                <span className="block text-signal-300">
                  Đang gõ độ dài: {wallLenInput} mm — Enter áp dụng đoạn
                </span>
              ) : pendingWall.length > 0 ? (
                <span className="block opacity-70">Gõ số để nhập đúng chiều dài đoạn tiếp theo</span>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Cột phải: thuộc tính + lộ dây */}
        <aside className="order-3 border-t border-ink-900/8 p-4 lg:border-l lg:border-t-0">
          <p className="eyebrow mb-2">Lớp hiển thị</p>
          <div className="mb-4 flex flex-wrap gap-1.5">
            {(
              [
                ["wall", "Tường"],
                ["opening", "Cửa"],
                ["device", "Thiết bị"],
                ["wire", "Dây"],
                ["image", "Ảnh nền"],
                ["room", "Phòng"],
              ] as const
            ).map(([kind, label]) => {
              const hidden = hiddenKinds.has(kind);
              return (
                <button
                  key={kind}
                  type="button"
                  aria-pressed={!hidden}
                  onClick={() =>
                    setHiddenKinds((prev) => {
                      const next = new Set(prev);
                      if (next.has(kind)) next.delete(kind);
                      else next.add(kind);
                      return next;
                    })
                  }
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold",
                    hidden
                      ? "border-ink-900/15 bg-paper text-ink-300 line-through"
                      : "border-ink-900/15 bg-white text-ink-700",
                  )}
                >
                  {hidden ? (
                    <EyeOff className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <Eye className="h-3 w-3" aria-hidden="true" />
                  )}
                  {label}
                </button>
              );
            })}
          </div>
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
