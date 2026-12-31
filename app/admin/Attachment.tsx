import { useRef, useState } from "react";

export function downloadFile(file: Blob, name: string) {
  const link = document.createElement("a");
  link.download = name;
  link.href = URL.createObjectURL(file);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
export default function Attachment({
  ids,
  token,
  code,
  local,
}: {
  ids: string[];
  token: string;
  code: string;
  local: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [notice, setNotice] = useState(""),
    [ready, setReady] = useState(false),
    [approved, approve] = useState(false),
    [loading, setLoading] = useState(false);
  async function load(input: File | string) {
    setReady(false);
    approve(false);
    setLoading(true);
    setNotice("");
    try {
      let file: Blob;
      if (typeof input === "string") {
        let r = await fetch("/api/admin?evidence=" + input, {
          headers: { Authorization: "Bearer " + token },
          cache: "no-store",
        });
        if (!r.ok) throw Error();
        if (!local) {
          const signed = await r.json();
          r = await fetch(signed.url, {
            cache: "no-store",
            referrerPolicy: "no-referrer",
          });
          if (!r.ok) throw Error();
        }
        file = await r.blob();
      } else file = input;
      if (
        !["image/jpeg", "image/webp", "image/png"].includes(file.type) ||
        file.size > 20971520
      )
        throw Error();
      const image = await createImageBitmap(file);
      try {
        const c = canvas.current!;
        const scale = Math.min(1, 1440 / Math.max(image.width, image.height));
        c.width = Math.max(1, Math.round(image.width * scale));
        c.height = Math.max(1, Math.round(image.height * scale));
        c.getContext("2d")!.drawImage(image, 0, 0, c.width, c.height);
        setReady(true);
      } finally {
        image.close();
      }
    } catch {
      setNotice(
        "Use an authorised JPEG, PNG or WebP up to 20 MB. For videos use a reviewed still.",
      );
    } finally {
      setLoading(false);
    }
  }
  function cover(e: React.PointerEvent<HTMLCanvasElement>) {
    const c = e.currentTarget,
      r = c.getBoundingClientRect(),
      x = ((e.clientX - r.left) * c.width) / r.width,
      y = ((e.clientY - r.top) * c.height) / r.height;
    const size = Math.ceil(c.width / 9);
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#101a2c";
    ctx.fillRect(
      Math.floor(x - size / 2),
      Math.floor(y - size / 2),
      size,
      size,
    );
    approve(false);
  }
  return (
    <details>
      <summary>Prepare a photo attachment</summary>
      <p>
        Work on a copy. Tap or drag over faces, plates and identifying details
        to black them out. Reload to start over. Inspect the entire photo before
        sharing.
      </p>
      {ids.map((id, k) => (
        <button
          disabled={loading}
          key={id}
          type="button"
          onClick={() => load(id)}
        >
          Load photo {k + 1}
        </button>
      ))}
      <label>
        Or choose a reviewed still
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={loading}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void load(f);
            e.target.value = "";
          }}
        />
      </label>
      <canvas
        ref={canvas}
        hidden={!ready}
        style={{ maxWidth: "100%", touchAction: "none", cursor: "crosshair" }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          cover(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) cover(e);
        }}
      />
      {ready && (
        <>
          <label className="check">
            <input
              type="checkbox"
              checked={approved}
              onChange={(e) => approve(e.target.checked)}
            />
            I have permission to share this copy and checked its redactions.
          </label>
          <button
            type="button"
            disabled={!approved}
            onClick={() =>
              canvas.current?.toBlob(
                (b) => {
                  if (!b || b.size > 5000000)
                    return setNotice("Choose a smaller photo.");
                  downloadFile(b, code + "-reviewed.jpg");
                  setNotice(
                    "JPEG exported. Check the destination’s size limit and remove the local copy after use.",
                  );
                },
                "image/jpeg",
                0.85,
              )
            }
          >
            Download reviewed JPEG
          </button>
        </>
      )}
      <p role="status">{loading ? "Preparing photo…" : notice}</p>
    </details>
  );
}
