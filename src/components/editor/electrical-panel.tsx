"use client";

import { useMemo, useState } from "react";
import { FileSpreadsheet, ListChecks, TriangleAlert, WandSparkles } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { autoLayoutCircuits, validateFloorData } from "@/lib/floorplan/autolayout";
import { buildBom, bomTotalVnd, parsePriceCsv, type BomPriceOverrides } from "@/lib/floorplan/bom";
import {
  calculateCircuits,
  calculatePanels,
  phaseBalance,
  totalLoadW,
  type PanelCalculation,
} from "@/lib/floorplan/electrical";
import { useEditorStore } from "@/lib/floorplan/store";
import { buildBomXlsx } from "@/lib/floorplan/xlsx";
import { formatNumber } from "@/lib/format-number";

export function ElectricalPanel({ canEdit = false }: { canEdit?: boolean }) {
  const elements = useEditorStore((s) => s.elements);
  const [priceOverrides, setPriceOverrides] = useState<BomPriceOverrides>(() => {
    try {
      const raw = localStorage.getItem("tkd-price-overrides");
      return raw ? (JSON.parse(raw) as BomPriceOverrides) : {};
    } catch {
      return {};
    }
  });

  const { calculations, panels, balance, bomRows, totalVnd, issues } = useMemo(() => {
    const calculations = calculateCircuits({ elements });
    const panels = calculatePanels({ elements }, calculations);
    const bomRows = buildBom({ elements }, calculations, panels, priceOverrides);
    return {
      calculations,
      panels,
      balance: phaseBalance(calculations),
      bomRows,
      totalVnd: bomTotalVnd(bomRows),
      issues: validateFloorData({ elements }),
    };
  }, [elements, priceOverrides]);

  const warnings = [
    ...calculations.flatMap((calc) =>
      calc.warnings.map((warning) => `${calc.circuit}: ${warning}`),
    ),
    ...(balance.warning ? [balance.warning] : []),
  ];

  function downloadExcel() {
    const bytes = buildBomXlsx(bomRows, calculations, totalVnd);
    const blob = new Blob([bytes.buffer as ArrayBuffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "vat-tu-bao-gia-so-bo.xlsx";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="card overflow-hidden" data-testid="electrical-panel">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ink-900/8 px-5 py-4">
        <div>
          <h2 className="text-[14.5px] font-bold text-ink-900">
            Tính tải theo lộ · Sơ đồ một sợi · Vật tư &amp; báo giá
          </h2>
          <p className="mt-0.5 max-w-2xl text-[12px] leading-relaxed text-ink-400">
            Tải tự tính từ thiết bị thuộc từng lộ (công suất đặt ở thuộc tính thiết
            bị). Aptomat/dây/RCD chọn theo dòng tính trong
            <code className="mx-1 font-mono">src/config/electrical.ts</code>.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canEdit ? (
            <button
              type="button"
              onClick={() => {
                const store = useEditorStore.getState();
                const previous = structuredClone(store.elements);
                const next = autoLayoutCircuits({ elements: store.elements });
                store.pushHistory(previous);
                store.replaceElements(next.elements);
              }}
              className={buttonClass({ variant: "dark", size: "sm" })}
            >
              <WandSparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Tự chia lộ &amp; đi dây
            </button>
          ) : null}
          <button
            type="button"
            onClick={downloadExcel}
            className={buttonClass({ variant: "secondary", size: "sm" })}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            Xuất Excel vật tư
          </button>
          {canEdit ? (
            <>
              <label className={buttonClass({ variant: "ghost", size: "sm" })}>
                Nhập bảng giá CSV
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (!file) return;
                    const text = await file.text();
                    const parsed = parsePriceCsv(text);
                    setPriceOverrides(parsed);
                    try {
                      localStorage.setItem("tkd-price-overrides", JSON.stringify(parsed));
                    } catch {
                      // bỏ qua lưu cục bộ
                    }
                  }}
                />
              </label>
              {Object.keys(priceOverrides).length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setPriceOverrides({});
                    try {
                      localStorage.removeItem("tkd-price-overrides");
                    } catch {
                      // bỏ qua
                    }
                  }}
                  className={buttonClass({ variant: "ghost", size: "sm" })}
                >
                  Xoá bảng giá riêng
                </button>
              ) : null}
            </>
          ) : null}
        </div>
      </div>

      <div className="flex items-start gap-2.5 border-b border-signal-400/25 bg-[#fdf6e7] px-5 py-3 text-[12px] leading-relaxed text-[#7a5410]">
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p>
          <strong className="font-semibold">Kết quả sơ bộ — cần kỹ sư xác nhận.</strong>{" "}
          Bảng dòng cho phép, giá và ngưỡng cảnh báo trong cấu hình chưa được xác minh
          theo TCVN 9207/IEC và điều kiện lắp đặt thực tế. Không dùng trực tiếp để thi công.
        </p>
      </div>

      {calculations.length === 0 ? (
        <p className="px-5 py-8 text-center text-[13px] leading-relaxed text-ink-400">
          Chưa có lộ điện nào. Thêm lộ ở cột công cụ bên phải của trình vẽ, đặt tủ
          điện cho lộ rồi gán thiết bị vào lộ ở thuộc tính thiết bị.
        </p>
      ) : (
        <>
          <div className="scrollbar-thin overflow-x-auto">
            <table className="w-full min-w-[980px] text-left">
              <thead>
                <tr>
                  <th className="table-head">Lộ</th>
                  <th className="table-head">Tủ</th>
                  <th className="table-head">Pha</th>
                  <th className="table-head">Thiết bị</th>
                  <th className="table-head">Tải (W)</th>
                  <th className="table-head">Dài dây (m)</th>
                  <th className="table-head">Dòng tính (A)</th>
                  <th className="table-head">Aptomat</th>
                  <th className="table-head">RCD</th>
                  <th className="table-head">Dây chọn</th>
                  <th className="table-head">Sụt áp</th>
                </tr>
              </thead>
              <tbody>
                {calculations.map((calc) => (
                  <tr key={calc.circuitId} className="border-b border-ink-900/6 last:border-0">
                    <td className="px-5 py-3 text-[12.5px] font-semibold text-ink-900">
                      {calc.circuit}
                    </td>
                    <td className="px-5 py-3 text-[12px] text-ink-700">{calc.panelName}</td>
                    <td className="px-5 py-3 font-mono text-[12px] text-ink-700">
                      {calc.phase || "1φ"}
                    </td>
                    <td className="px-5 py-3 font-mono text-[12px]">{calc.deviceCount}</td>
                    <td className="px-5 py-3 font-mono text-[12px]">{formatNumber(calc.loadW)}</td>
                    <td className="px-5 py-3 font-mono text-[12px]">{calc.lengthM.toFixed(1)}</td>
                    <td className="px-5 py-3 font-mono text-[12px] font-semibold">
                      {calc.currentA.toFixed(1)}
                    </td>
                    <td className="px-5 py-3 font-mono text-[12px]">
                      {calc.breakerA !== null ? `${calc.breakerA} A` : "—"}
                      {calc.breakerIsOverride ? " (đặt tay)" : ""}
                    </td>
                    <td className="px-5 py-3 font-mono text-[12px]">
                      {calc.rcdA !== null ? `${calc.rcdA} A` : "—"}
                    </td>
                    <td className="px-5 py-3 font-mono text-[12px]">
                      {calc.cableMm2 !== null ? `${calc.cableMm2} mm²` : "—"}
                    </td>
                    <td className="px-5 py-3 font-mono text-[12px]">
                      <span
                        className={
                          calc.voltageDropPercent > 5 ? "font-semibold text-danger-500" : undefined
                        }
                      >
                        {calc.voltageDropPercent.toFixed(1)}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid gap-2 border-b border-ink-900/8 px-5 py-3 text-[12px] text-ink-700 sm:grid-cols-3">
            <p>
              Tổng tải các lộ:{" "}
              <strong className="font-mono">{formatNumber(totalLoadW(calculations))} W</strong>
            </p>
            <p>
              Lệch pha:{" "}
              <strong className="font-mono">{balance.imbalancePercent.toFixed(0)}%</strong>{" "}
              (A {formatNumber(balance.perPhaseW.A)}W · B {formatNumber(balance.perPhaseW.B)}W · C{" "}
              {formatNumber(balance.perPhaseW.C)}W)
            </p>
            <p>
              Số tủ điện: <strong className="font-mono">{panels.length}</strong>
            </p>
          </div>

          {panels.length > 0 ? (
            <div className="grid gap-3 border-b border-ink-900/8 px-5 py-4 sm:grid-cols-2">
              {panels.map((panel) => (
                <div key={panel.panelId} className="rounded-xl border border-ink-900/10 bg-paper/60 px-4 py-3">
                  <p className="text-[13px] font-bold text-ink-900">{panel.panelName}</p>
                  <p className="mt-1 font-mono text-[11.5px] leading-relaxed text-ink-400">
                    Hệ số đồng thời {panel.demandFactor} · tải sau hệ số{" "}
                    {formatNumber(panel.loadW)}W · dòng {panel.currentA.toFixed(1)}A
                  </p>
                  <p className="mt-1 text-[12.5px] text-ink-700">
                    Aptomat tổng chọn:{" "}
                    <strong className="font-mono">
                      {panel.mainBreakerA !== null ? `${panel.mainBreakerA} A` : "chưa chọn được"}
                    </strong>
                    <span className="text-ink-400">
                      {" "}
                      · {panel.directCircuitIds.length} lộ trực thuộc
                      {panel.parentPanelId ? " · có tủ cha" : " · tủ tổng"}
                    </span>
                  </p>
                </div>
              ))}
            </div>
          ) : null}

          <div className="border-b border-ink-900/8 px-5 py-4">
            <p className="eyebrow mb-2 flex items-center gap-1.5">
              <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
              Kiểm tra lỗi ({issues.length})
            </p>
            {issues.length === 0 ? (
              <p className="text-[12.5px] text-[#1d6b4a]">
                Không phát hiện lỗi cấu trúc/bảo vệ theo các quy tắc hiện tại.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {issues.map((issue, index) => (
                  <li key={`${issue.message}-${index}`}>
                    <button
                      type="button"
                      disabled={!issue.elementId}
                      onClick={() =>
                        issue.elementId &&
                        useEditorStore.getState().setSelectedIds([issue.elementId])
                      }
                      className={
                        issue.level === "error"
                          ? "w-full rounded-lg border border-danger-500/25 bg-danger-100/60 px-3 py-2 text-left text-[12px] font-medium text-[#8f2b2b] disabled:cursor-default"
                          : "w-full rounded-lg border border-signal-400/30 bg-[#fdf6e7] px-3 py-2 text-left text-[12px] font-medium text-[#7a5410] disabled:cursor-default"
                      }
                    >
                      {issue.level === "error" ? "Lỗi: " : "Cảnh báo: "}
                      {issue.message}
                      {issue.elementId ? " (bấm để chọn đối tượng)" : ""}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {warnings.length > 0 ? (
            <ul className="space-y-1 border-b border-ink-900/8 bg-danger-100/50 px-5 py-3 text-[12px] text-[#8f2b2b]">
              {warnings.map((warning) => (
                <li key={warning}>• {warning}</li>
              ))}
            </ul>
          ) : null}

          <PanelSld panels={panels} calculations={calculations} />

          <div className="px-5 py-4">
            <p className="eyebrow mb-2">Bóc tách vật tư &amp; báo giá sơ bộ</p>
            <div className="scrollbar-thin overflow-x-auto">
              <table className="w-full min-w-[720px] text-left">
                <thead>
                  <tr>
                    <th className="table-head">Hạng mục</th>
                    <th className="table-head">Đơn vị</th>
                    <th className="table-head">Số lượng</th>
                    <th className="table-head">Đơn giá (VND)</th>
                    <th className="table-head">Thành tiền (VND)</th>
                  </tr>
                </thead>
                <tbody>
                  {bomRows.map((row) => (
                    <tr key={row.item} className="border-b border-ink-900/6 last:border-0">
                      <td className="px-5 py-2.5 text-[12.5px] text-ink-900">{row.item}</td>
                      <td className="px-5 py-2.5 text-[12px] text-ink-400">{row.unit}</td>
                      <td className="px-5 py-2.5 font-mono text-[12px]">{row.quantity}</td>
                      <td className="px-5 py-2.5 font-mono text-[12px]">
                        {row.unitPriceVnd > 0 ? formatNumber(row.unitPriceVnd) : "—"}
                      </td>
                      <td className="px-5 py-2.5 font-mono text-[12px]">
                        {row.amountVnd > 0 ? formatNumber(row.amountVnd) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={4} className="px-5 py-3 text-right text-[13px] font-bold text-ink-900">
                      Tổng cộng
                    </td>
                    <td className="px-5 py-3 font-mono text-[13px] font-bold text-ink-900">
                      {formatNumber(totalVnd)} VND
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

function PanelSld({
  panels,
  calculations,
}: {
  panels: PanelCalculation[];
  calculations: ReturnType<typeof calculateCircuits>;
}) {
  const orphanCircuits = calculations.filter((calc) => calc.panelId === null);
  const groups: { panel: PanelCalculation | null; circuits: typeof calculations }[] = [
    ...panels.map((panel) => ({
      panel,
      circuits: calculations.filter((calc) => calc.panelId === panel.panelId),
    })),
    ...(orphanCircuits.length > 0 ? [{ panel: null, circuits: orphanCircuits }] : []),
  ];

  return (
    <div className="space-y-4 border-b border-ink-900/8 px-5 py-4">
      <p className="eyebrow">Sơ đồ một sợi (sơ bộ) theo tủ điện</p>
      {groups.map((group) => {
        if (group.circuits.length === 0) return null;
        const width = Math.max(680, 240 + group.circuits.length * 190);
        const busX = 200;
        const top = 36;
        const height = top + group.circuits.length * 54 + 24;
        const label = group.panel
          ? `${group.panel.panelName} — aptomat tổng ${group.panel.mainBreakerA ?? "?"}A`
          : "Lộ chưa thuộc tủ nào";
        return (
          <div key={group.panel?.panelId ?? "orphan"}>
            <p className="mb-1.5 text-[12px] font-semibold text-ink-700">{label}</p>
            <div className="scrollbar-thin overflow-x-auto">
              <svg
                viewBox={`0 0 ${width} ${height}`}
                className="min-w-[640px]"
                role="img"
                aria-label={`Sơ đồ một sợi ${label}`}
              >
                <rect x={16} y={top + 40} width={120} height={44} rx={8} fill="#081120" />
                <text x={76} y={top + 67} textAnchor="middle" fontSize={13} fontWeight={700} fill="#f7bd5c">
                  {group.panel ? "TỦ" : "NGUỒN"}
                </text>
                <text x={76} y={top + 102} textAnchor="middle" fontSize={11} fill="#5f7697">
                  {group.panel ? `${group.panel.currentA.toFixed(1)}A` : "220/380V"}
                </text>
                <line x1={136} y1={top + 62} x2={busX} y2={top + 62} stroke="#11203a" strokeWidth={3} />
                <rect x={150} y={top + 48} width={36} height={28} rx={4} fill="#fff" stroke="#11203a" strokeWidth={2} />
                <text x={168} y={top + 66} textAnchor="middle" fontSize={10} fontWeight={700} fill="#11203a">
                  {group.panel?.mainBreakerA ?? "?"}
                </text>
                <line x1={busX} y1={top + 12} x2={busX} y2={top + group.circuits.length * 54} stroke="#11203a" strokeWidth={4} />
                {group.circuits.map((calc, index) => {
                  const y = top + 12 + index * 54;
                  const x2 = width - 24;
                  return (
                    <g key={calc.circuitId}>
                      <line x1={busX} y1={y} x2={x2} y2={y} stroke="#11203a" strokeWidth={2} />
                      <rect x={busX + 44} y={y - 11} width={40} height={22} rx={3} fill="#fff" stroke="#11203a" strokeWidth={1.6} />
                      <text x={busX + 64} y={y + 4} textAnchor="middle" fontSize={10} fontWeight={700} fill="#11203a">
                        {calc.breakerA ?? "?"}
                      </text>
                      {calc.rcdA !== null ? (
                        <rect x={busX + 92} y={y - 11} width={40} height={22} rx={3} fill="#eaf6fb" stroke="#2b93b8" strokeWidth={1.4} />
                      ) : null}
                      {calc.rcdA !== null ? (
                        <text x={busX + 112} y={y + 4} textAnchor="middle" fontSize={9} fontWeight={700} fill="#1b6079">
                          RCD{calc.rcdA}
                        </text>
                      ) : null}
                      <text x={busX + (calc.rcdA !== null ? 140 : 98)} y={y + 4} fontSize={12} fill="#11203a">
                        {calc.circuit}
                        {calc.phase ? ` · pha ${calc.phase}` : ""} · {calc.currentA.toFixed(1)}A
                        {calc.cableMm2 !== null ? ` · ${calc.cableMm2}mm²` : ""}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        );
      })}
    </div>
  );
}
