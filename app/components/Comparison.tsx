"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
import { useLanguage } from "./Language";
export default function Comparison({
  id,
  demo = false,
}: {
  id: string;
  demo?: boolean;
}) {
  const t = useLanguage(),
    url = "/api/proof?case=" + id;
  const [pair, set] = useState(demo),
    [split, move] = useState(50);
  useEffect(() => {
    if (demo) return;
    const ctrl = new AbortController();
    fetch(url, { method: "HEAD", signal: ctrl.signal })
      .then((r) => set(r.ok && r.headers.get("X-Photo-Pair") === "yes"))
      .catch(() => {});
    return () => ctrl.abort();
  }, [url, demo]);
  return (
    <>
      {demo && <p>{t("Illustration only · No real evidence")}</p>}
      <div className="comparePhoto">
        {demo ? (
          <DemoStreet split={split} />
        ) : (
          <Image unoptimized fill src={url} alt={t("After cleanup")} />
        )}
        {pair && (
          <>
            {!demo && (
              <Image
                unoptimized
                fill
                src={url + "&side=before"}
                alt={t("Before cleanup")}
                style={{ clipPath: "inset(0 " + (100 - split) + "% 0 0)" }}
              />
            )}
            <b>{t("Before")}</b>
            <i style={{ left: split + "%" }} />
          </>
        )}
        <b className="afterTag">{t("After")}</b>
      </div>
      {pair && (
        <label>
          {t("Slide to compare photos")}
          <input
            type="range"
            min={0}
            max={100}
            value={split}
            onChange={(e) => move(Number(e.target.value))}
          />
        </label>
      )}
    </>
  );
}

function DemoStreet({ split }: { split: number }) {
  return (
    <svg viewBox="0 0 800 500" aria-hidden="true">
      <rect width="800" height="500" fill="#a6d8ef" />
      <circle cx="580" cy="86" r="46" fill="#ffe7a0" />
      {Array.from({ length: 10 }, (_, i) => (
        <g
          key={i}
          transform={
            "translate(" + i * 85 + " " + (70 + ((i * 43) % 120)) + ")"
          }
        >
          <rect
            width="82"
            height="240"
            fill={["#749cbd", "#5484a5", "#90b7cd"][i % 3]}
          />
          {Array.from({ length: 16 }, (_, j) => (
            <rect
              key={j}
              x={10 + (j % 4) * 17}
              y={12 + Math.floor(j / 4) * 24}
              width="10"
              height="15"
              fill="#d5e9f4"
            />
          ))}
        </g>
      ))}
      <path fill="#f9e7ca" d="M0 246H800V365H0Z" />
      <path fill="#d5c6b6" d="M0 350H800V422H0Z" />
      <path fill="#55687c" d="M0 422H800V500H0Z" />
      <path
        stroke="#fff"
        strokeWidth="7"
        strokeDasharray="68 40"
        d="M0 470H800"
      />
      {[85, 690].map((x) => (
        <g key={x}>
          <rect x={x - 11} y="155" width="22" height="208" fill="#7f5443" />
          <circle cx={x} cy="170" r="94" fill="#247161" />
          <circle cx={x - 29} cy="130" r="67" fill="#41986a" />
        </g>
      ))}
      <path fill="#147463" d="M336 251 H464L452 375H348Z" />
      <rect x="325" y="240" width="150" height="18" rx="6" fill="#104e43" />
      <path
        stroke="#e9fff3"
        fill="none"
        strokeWidth="8"
        d="M380 305l16 15 28-34"
      />
      <g style={{ clipPath: "inset(0 " + (100 - split) + "% 0 0)" }}>
        {[188, 239, 300, 481, 567, 380, 520, 280].map((x, i) => (
          <g
            key={x}
            transform={"translate(" + x + " " + (367 + ((i * 17) % 40)) + ")"}
          >
            <path
              fill={["#304252", "#475461", "#273441"][i % 3]}
              d="M-30 0 Q-60-32-8-72L-15-83H16L8-72Q58-27 30 0Z"
            />
            <path
              stroke="#8792a3"
              strokeWidth="4"
              fill="none"
              d="M-7-60Q-30-40-24-22"
            />
            <path fill="#ed9733" d="M22 3l18-10 14 14-23 5Z" />
          </g>
        ))}
      </g>
    </svg>
  );
}
