import {
  circuitColor,
  deviceCatalogItem,
  distance,
  roomAreaM2,
  wallVisibleSegments,
  type CircuitElement,
  type FloorElement,
  type OpeningElement,
} from "@/lib/floorplan/model";

const PHASE_COLORS: Record<string, string> = {
  A: "#cf4b4b",
  B: "#e8a13a",
  C: "#2b93b8",
  "3P": "#11203a",
  "": "#5f7697",
};

export function ElementShape({
  element,
  circuits = [],
  openings = [],
  selected,
  fontSize,
}: {
  element: FloorElement;
  circuits?: CircuitElement[];
  openings?: OpeningElement[];
  selected: boolean;
  fontSize: number;
}) {
  const outline = selected ? "#eda32b" : undefined;

  if (element.kind === "wall") {
    const segments = wallVisibleSegments(element, openings);
    const half = element.thickness / 2;
    return (
      <g>
        {selected ? (
          <polyline
            points={element.points.map((p) => `${p.x},${p.y}`).join(" ")}
            fill="none"
            stroke="#eda32b"
            strokeWidth={element.thickness + 160}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={0.45}
          />
        ) : null}
        {segments.map((seg, index) => {
          const len = Math.hypot(seg.b.x - seg.a.x, seg.b.y - seg.a.y) || 1;
          const nx = (-(seg.b.y - seg.a.y) / len) * half;
          const ny = ((seg.b.x - seg.a.x) / len) * half;
          const corners = [
            { x: seg.a.x + nx, y: seg.a.y + ny },
            { x: seg.b.x + nx, y: seg.b.y + ny },
            { x: seg.b.x - nx, y: seg.b.y - ny },
            { x: seg.a.x - nx, y: seg.a.y - ny },
          ];
          return (
            <polygon
              key={index}
              points={corners.map((p) => `${p.x},${p.y}`).join(" ")}
              fill="#11203a"
            />
          );
        })}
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

  if (element.kind === "room") {
    return (
      <g>
        <rect
          x={element.x - element.w / 2}
          y={element.y - element.h / 2}
          width={element.w}
          height={element.h}
          fill="rgba(47,155,109,0.06)"
          stroke={outline ?? "#2f9b6d"}
          strokeWidth={selected ? 80 : 45}
          strokeDasharray="220 140"
        />
        <text
          x={element.x}
          y={element.y}
          textAnchor="middle"
          fontSize={fontSize}
          fontWeight={700}
          fill="#1d6b4a"
        >
          {element.name || "Phòng"}
        </text>
        <text
          x={element.x}
          y={element.y + fontSize * 1.2}
          textAnchor="middle"
          fontSize={fontSize * 0.85}
          fill="#2f9b6d"
        >
          {roomAreaM2(element).toFixed(1)} m²
        </text>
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
