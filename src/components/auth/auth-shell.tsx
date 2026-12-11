import type { ReactNode } from "react";
import { CircuitBoard, Move3d, Ruler, ShieldCheck } from "lucide-react";
import { Brand } from "@/components/brand";

const FEATURES = [
  {
    icon: Ruler,
    title: "Kích thước thật, đơn vị mm",
    detail: "Tường, cửa, phòng và thiết bị đúng tỷ lệ — xuất DXF mở được trong AutoCAD.",
  },
  {
    icon: CircuitBoard,
    title: "Điện từ lộ đến tủ",
    detail: "Kéo thả thiết bị, dây gắn vào thiết bị, chia lộ và cân bằng pha.",
  },
  {
    icon: ShieldCheck,
    title: "Tính tải có kiểm chứng",
    detail: "Chọn dây, aptomat, sụt áp theo bảng tra TCVN và IEC, có cảnh báo quá tải.",
  },
];

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.02fr_0.98fr]">
      <aside className="blueprint relative hidden flex-col justify-between overflow-hidden p-12 lg:flex xl:p-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.55]"
        >
          <svg
            viewBox="0 0 800 900"
            fill="none"
            className="h-full w-full"
            preserveAspectRatio="xMidYMax slice"
          >
            <path
              d="M-40 690h180v-90h150v-60h130v90h150v-120h160v180h200"
              stroke="#4FB7DD"
              strokeWidth="1.4"
              strokeDasharray="7 7"
              opacity="0.5"
            />
            <path
              d="M-20 760h220v-70h160v-50h180v120h170v-90h180"
              stroke="#F7BD5C"
              strokeWidth="1.2"
              opacity="0.45"
            />
            <circle cx="140" cy="690" r="5" fill="#F7BD5C" />
            <circle cx="290" cy="600" r="4" fill="#4FB7DD" />
            <circle cx="420" cy="630" r="4" fill="#4FB7DD" />
            <circle cx="570" cy="510" r="5" fill="#F7BD5C" />
            <circle cx="730" cy="690" r="4" fill="#4FB7DD" />
            <circle cx="200" cy="760" r="4" fill="#F7BD5C" />
            <circle cx="540" cy="760" r="4" fill="#4FB7DD" />
            <rect
              x="612"
              y="662"
              width="46"
              height="56"
              rx="4"
              stroke="#8BD4EE"
              strokeWidth="1.2"
              opacity="0.4"
            />
            <path d="M620 674h30M620 684h30M620 694h18" stroke="#8BD4EE" strokeWidth="1" opacity="0.35" />
          </svg>
        </div>

        <div className="relative">
          <Brand inverted />
        </div>

        <div className="relative max-w-lg">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-signal-300">
            <span className="h-1.5 w-1.5 rounded-full bg-signal-400" />
            Công cụ thiết kế nội bộ
          </p>
          <h1 className="text-balance text-[34px] font-bold leading-[1.15] tracking-[-0.02em] text-white xl:text-[40px]">
            Từ mặt bằng đến tủ điện, gọn trong một bản vẽ.
          </h1>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-ink-300">
            Dành cho kỹ sư và thợ điện của công ty: vẽ mặt bằng, bố trí thiết bị,
            chia lộ, tính tải và xuất hồ sơ kỹ thuật.
          </p>

          <ul className="mt-9 space-y-5">
            {FEATURES.map((feature) => (
              <li key={feature.title} className="flex gap-3.5">
                <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/5">
                  <feature.icon className="h-4 w-4 text-wire-300" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[13.5px] font-semibold text-white">{feature.title}</p>
                  <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-300">
                    {feature.detail}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative flex items-start gap-2.5 rounded-xl border border-signal-400/20 bg-signal-400/[0.06] px-4 py-3 text-[12px] leading-relaxed text-signal-300">
          <Move3d className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            Kết quả tính toán là <strong className="font-semibold">sơ bộ</strong> — kỹ sư
            phải kiểm tra và xác nhận trước khi thi công. Bảng tra tham chiếu TCVN
            9206:2012, TCVN 9207:2012 và IEC.
          </p>
        </div>
      </aside>

      <main className="relative flex min-h-dvh flex-col bg-paper">
        <div className="flex items-center justify-between px-6 pt-6 lg:hidden">
          <Brand />
        </div>
        <div className="flex flex-1 items-center justify-center px-5 py-10 sm:px-8">
          <div className="w-full max-w-[420px]">{children}</div>
        </div>
        <p className="pb-6 text-center text-[11px] text-ink-400">
          Thiết Kế Điện · Hệ thống nội bộ · Kết quả tính là sơ bộ
        </p>
      </main>
    </div>
  );
}
