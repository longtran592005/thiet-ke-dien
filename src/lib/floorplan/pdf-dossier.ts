import type { BomRow } from "./bom";
import type { CircuitCalculation, PanelCalculation } from "./electrical";

/** Bộ bản vẽ PDF (qua cửa sổ in của trình duyệt): mặt bằng + khung tên, sơ đồ một sợi, bảng lộ, vật tư. */

export function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildSldSvg(panels: PanelCalculation[], calculations: CircuitCalculation[]): string {
  const groups: { label: string; mainBreakerA: number | null; currentA: number; circuits: CircuitCalculation[] }[] = [
    ...panels.map((panel) => ({
      label: panel.panelName,
      mainBreakerA: panel.mainBreakerA,
      currentA: panel.currentA,
      circuits: calculations.filter((calc) => calc.panelId === panel.panelId),
    })),
    ...(calculations.some((calc) => calc.panelId === null)
      ? [
          {
            label: "Lộ chưa thuộc tủ",
            mainBreakerA: null,
            currentA: 0,
            circuits: calculations.filter((calc) => calc.panelId === null),
          },
        ]
      : []),
  ].filter((group) => group.circuits.length > 0);

  const width = 900;
  const groupHeight = (count: number) => 70 + count * 54;
  const totalHeight = groups.reduce((sum, group) => sum + groupHeight(group.circuits.length) + 30, 30);
  let yOffset = 16;
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${totalHeight}" width="1000" style="background:#fbfcfe;border:1px solid #c3cede">`,
  ];

  for (const group of groups) {
    const busX = 200;
    const top = yOffset + 34;
    parts.push(
      `<text x="16" y="${yOffset + 14}" font-size="15" font-weight="bold" fill="#11203a">${escapeHtmlText(group.label)} — aptomat tổng ${group.mainBreakerA ?? "?"}A</text>`,
    );
    parts.push(
      `<rect x="16" y="${top + 26}" width="120" height="44" rx="8" fill="#081120"/>`,
      `<text x="76" y="${top + 53}" text-anchor="middle" font-size="13" font-weight="bold" fill="#f7bd5c">TỦ</text>`,
      `<text x="76" y="${top + 88}" text-anchor="middle" font-size="11" fill="#5f7697">${group.currentA.toFixed(1)}A</text>`,
      `<line x1="136" y1="${top + 48}" x2="${busX}" y2="${top + 48}" stroke="#11203a" stroke-width="3"/>`,
      `<rect x="150" y="${top + 34}" width="36" height="28" rx="4" fill="#ffffff" stroke="#11203a" stroke-width="2"/>`,
      `<text x="168" y="${top + 52}" text-anchor="middle" font-size="10" font-weight="bold" fill="#11203a">${group.mainBreakerA ?? "?"}</text>`,
      `<line x1="${busX}" y1="${top}" x2="${busX}" y2="${top + group.circuits.length * 54}" stroke="#11203a" stroke-width="4"/>`,
    );
    group.circuits.forEach((calc, index) => {
      const y = top + index * 54;
      parts.push(
        `<line x1="${busX}" y1="${y}" x2="${width - 24}" y2="${y}" stroke="#11203a" stroke-width="2"/>`,
        `<rect x="${busX + 44}" y="${y - 11}" width="40" height="22" rx="3" fill="#ffffff" stroke="#11203a" stroke-width="1.6"/>`,
        `<text x="${busX + 64}" y="${y + 4}" text-anchor="middle" font-size="10" font-weight="bold" fill="#11203a">${calc.breakerA ?? "?"}</text>`,
        `<text x="${busX + 98}" y="${y + 4}" font-size="12" fill="#11203a">${escapeHtmlText(calc.circuit)}${calc.phase ? ` · pha ${calc.phase}` : ""} · ${calc.currentA.toFixed(1)}A${calc.cableMm2 !== null ? ` · ${calc.cableMm2}mm²` : ""}${calc.rcdA !== null ? ` · RCD ${calc.rcdA}A` : ""}</text>`,
      );
    });
    yOffset += groupHeight(group.circuits.length) + 30;
  }

  parts.push("</svg>");
  return parts.join("");
}

export type DossierInput = {
  projectName: string;
  floorName: string;
  userEmail?: string;
  stamp: string;
  floorVersion: number;
  planSvgHtml: string;
  panels: PanelCalculation[];
  calculations: CircuitCalculation[];
  bomRows: BomRow[];
  totalVnd: number;
};

export function buildDossierHtml(input: DossierInput): string {
  const sld = buildSldSvg(input.panels, input.calculations);
  const circuitRows = input.calculations
    .map(
      (calc) =>
        `<tr><td>${escapeHtmlText(calc.circuit)}</td><td>${escapeHtmlText(calc.panelName)}</td><td>${escapeHtmlText(calc.phase || "1φ")}</td><td>${calc.loadW}</td><td>${calc.lengthM.toFixed(1)}</td><td>${calc.currentA.toFixed(1)}</td><td>${calc.breakerA ?? "—"}</td><td>${calc.cableMm2 ?? "—"}</td><td>${calc.voltageDropPercent.toFixed(1)}%</td></tr>`,
    )
    .join("");
  const bomRowsHtml = input.bomRows
    .map(
      (row) =>
        `<tr><td>${escapeHtmlText(row.item)}</td><td>${escapeHtmlText(row.unit)}</td><td>${row.quantity}</td><td>${row.unitPriceVnd}</td><td>${row.amountVnd}</td></tr>`,
    )
    .join("");

  return (
    `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtmlText(input.floorName)} — Hồ sơ bản vẽ</title>` +
    `<style>body{font-family:Arial,Helvetica,sans-serif;margin:24px;color:#11203a}` +
    `table{border-collapse:collapse;margin:10px 0 18px}td,th{border:1px solid #93a6c0;padding:5px 10px;font-size:13px}` +
    `.page{page-break-after:always}svg{background:#fbfcfe;border:1px solid #c3cede;max-width:100%}` +
    `.warn{color:#b3261e;font-weight:bold}.titleblock td:first-child{font-weight:bold;background:#eef2f8}</style></head><body>` +
    `<section class="page"><h2>${escapeHtmlText(input.projectName)} — ${escapeHtmlText(input.floorName)}</h2>` +
    input.planSvgHtml +
    `<table class="titleblock">` +
    `<tr><td>Dự án</td><td>${escapeHtmlText(input.projectName)}</td><td>Tầng</td><td>${escapeHtmlText(input.floorName)}</td></tr>` +
    `<tr><td>Ngày xuất</td><td>${escapeHtmlText(input.stamp)}</td><td>Người xuất</td><td>${escapeHtmlText(input.userEmail ?? "—")}</td></tr>` +
    `<tr><td>Đơn vị</td><td>mm</td><td>Phiên bản tầng</td><td>v${input.floorVersion}</td></tr>` +
    `</table></section>` +
    `<section class="page"><h2>Sơ đồ một sợi (sơ bộ)</h2>${sld}` +
    `<h3>Bảng lộ</h3><table><tr><th>Lộ</th><th>Tủ</th><th>Pha</th><th>Tải (W)</th><th>Dài (m)</th><th>Dòng (A)</th><th>Aptomat</th><th>Dây</th><th>Sụt áp</th></tr>${circuitRows}</table></section>` +
    `<section><h2>Vật tư &amp; báo giá sơ bộ</h2>` +
    `<table><tr><th>Hạng mục</th><th>Đơn vị</th><th>Số lượng</th><th>Đơn giá</th><th>Thành tiền</th></tr>${bomRowsHtml}` +
    `<tr><td colspan="4"><b>Tổng cộng (VND)</b></td><td><b>${input.totalVnd}</b></td></tr></table>` +
    `<p class="warn">Hồ sơ sơ bộ — cần kỹ sư xác nhận toàn bộ trước khi thi công.</p></section>` +
    `<script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script>` +
    `</body></html>`
  );
}
