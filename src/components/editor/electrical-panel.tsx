"use client";

import { useMemo } from "react";
import { FileSpreadsheet, TriangleAlert } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { buildBom, bomTotalVnd } from "@/lib/floorplan/bom";
import {
  calculateCircuits,
  mainBreakerRating,
  phaseBalance,
} from "@/lib/floorplan/electrical";
import { useEditorStore } from "@/lib/floorplan/store";
import { buildBomXlsx } from "@/lib/floorplan/xlsx";
import { formatNumber } from "@/lib/format-number";

export function ElectricalPanel() {
  const elements = useEditorStore((s) => s.elements);

  const { calculations, balance, mainBreaker, bomRows, totalVnd } = useMemo(() => {
    const calculations = calculateCircuits({ elements });
    const bomRows = buildBom({ elements }, calculations);
    return {
      calculations,
      balance: phaseBalance(calculations),
      mainBreaker: mainBreakerRating(calculations),
      bomRows,
      totalVnd: bomTotalVnd(bomRows),
    };
  }, [elements]);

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

  const sldWidth = Math.max(680, 240 + calculations.length * 190);
  const busX = 200;
  const branchTop = 36;

  return (
    <section className="card overflow-hidden" data-testid="electrical-panel">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ink-900/8 px-5 py-4">
        <div>
          <h2 className="text-[14.5px] font-bold text-ink-900">
            Tính tải sơ bộ · Sơ đồ một sợi · Vật tư &amp; báo giá
          </h2>
          <p className="mt-0.5 max-w-2xl text-[12px] leading-relaxed text-ink-400">
            Dòng điện tính từ công suất đã nhập ở thuộc tính dây. Aptomat chọn theo
            dòng tính; dây chọn theo dòng aptomat trong bảng cấu hình
            <code className="mx-1 font-mono">src/config/electrical.ts</code>.
          </p>
        </div>
        <button
          type="button"
          onClick={downloadExcel}
          className={buttonClass({ variant: "secondary", size: "sm" })}
        >
          <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
          Xuất Excel vật tư
        </button>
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
        <p className="px-5 py-8 text-center text-[13px] text-ink-400">
          Chưa có dây nào trên mặt bằng này. Vẽ dây nối giữa các thiết bị và nhập
          công suất ở thuộc tính dây để bắt đầu tính tải.
        </p>
      ) : (
        <>
          <div className="scrollbar-thin overflow-x-auto">
            <table className="w-full min-w-[820px] text-left">
              <thead>
                <tr>
                  <th className="table-head">Lộ</th>
                  <th className="table-head">Pha</th>
                  <th className="table-head">Công suất (W)</th>
                  <th className="table-head">Chiều dài (m)</th>
                  <th className="table-head">Dòng tính (A)</th>
                  <th className="table-head">Aptomat chọn</th>
                  <th className="table-head">Dây chọn</th>
                  <th className="table-head">Sụt áp</th>
                </tr>
              </thead>
              <tbody>
                {calculations.map((calc) => (
                  <tr key={calc.wireId} className="border-b border-ink-900/6 last:border-0">
                    <td className="px-5 py-3 text-[12.5px] font-semibold text-ink-900">
                      {calc.circuit}
                    </td>
                    <td className="px-5 py-3 font-mono text-[12px] text-ink-700">
                      {calc.phase || "1φ"}
                    </td>
                    <td className="px-5 py-3 font-mono text-[12px]">{formatNumber(calc.loadW)}</td>
                    <td className="px-5 py-3 font-mono text-[12px]">
                      {calc.lengthM.toFixed(1)}
                    </td>
                    <td className="px-5 py-3 font-mono text-[12px] font-semibold">
                      {calc.currentA.toFixed(1)}
                    </td>
                    <td className="px-5 py-3 font-mono text-[12px]">
                      {calc.breakerA !== null ? `${calc.breakerA} A` : "—"}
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
              Tổng tải:{" "}
              <strong className="font-mono">
                {formatNumber(calculations.reduce((s, c) => s + c.loadW, 0))} W
              </strong>
            </p>
            <p>
              Aptomat tổng chọn theo tổng dòng:{" "}
              <strong className="font-mono">
                {mainBreaker !== null ? `${mainBreaker} A` : "chưa chọn được"}
              </strong>
            </p>
            <p>
              Lệch pha:{" "}
              <strong className="font-mono">{balance.imbalancePercent.toFixed(0)}%</strong>{" "}
              (A {formatNumber(balance.perPhaseW.A)}W · B {formatNumber(balance.perPhaseW.B)}W · C{" "}
              {formatNumber(balance.perPhaseW.C)}W)
            </p>
          </div>

          {warnings.length > 0 ? (
            <ul className="space-y-1 border-b border-ink-900/8 bg-danger-100/50 px-5 py-3 text-[12px] text-[#8f2b2b]">
              {warnings.map((warning) => (
                <li key={warning}>• {warning}</li>
              ))}
            </ul>
          ) : null}

          <div className="border-b border-ink-900/8 px-5 py-4">
            <p className="eyebrow mb-2">Sơ đồ một sợi (sơ bộ)</p>
            <div className="scrollbar-thin overflow-x-auto">
              <svg
                viewBox={`0 0 ${sldWidth} ${branchTop + calculations.length * 54 + 30}`}
                className="min-w-[640px]"
                role="img"
                aria-label="Sơ đồ một sợi sơ bộ"
              >
                <rect x={16} y={branchTop + 40} width={120} height={44} rx={8} fill="#081120" />
                <text x={76} y={branchTop + 67} textAnchor="middle" fontSize={13} fontWeight={700} fill="#f7bd5c">
                  NGUỒN
                </text>
                <text x={76} y={branchTop + 102} textAnchor="middle" fontSize={11} fill="#5f7697">
                  220/380V
                </text>
                <line x1={136} y1={branchTop + 62} x2={busX} y2={branchTop + 62} stroke="#11203a" strokeWidth={3} />
                <rect x={150} y={branchTop + 48} width={36} height={28} rx={4} fill="#fff" stroke="#11203a" strokeWidth={2} />
                <text x={168} y={branchTop + 66} textAnchor="middle" fontSize={10} fontWeight={700} fill="#11203a">
                  {mainBreaker ?? "?"}
                </text>
                <line x1={busX} y1={branchTop + 12} x2={busX} y2={branchTop + calculations.length * 54} stroke="#11203a" strokeWidth={4} />
                {calculations.map((calc, index) => {
                  const y = branchTop + 12 + index * 54;
                  const x2 = sldWidth - 24;
                  return (
                    <g key={calc.wireId}>
                      <line x1={busX} y1={y} x2={x2} y2={y} stroke="#11203a" strokeWidth={2} />
                      <rect x={busX + 44} y={y - 11} width={40} height={22} rx={3} fill="#fff" stroke="#11203a" strokeWidth={1.6} />
                      <text x={busX + 64} y={y + 4} textAnchor="middle" fontSize={10} fontWeight={700} fill="#11203a">
                        {calc.breakerA ?? "?"}
                      </text>
                      <text x={busX + 98} y={y + 4} fontSize={12} fill="#11203a">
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
