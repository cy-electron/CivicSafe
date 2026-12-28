"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
export type Proof = {
  id: string;
  incident_id: string;
  distance_m: number;
  consent: boolean;
};
export default function ReviewProof({
  item,
  original,
  token,
  decide,
}: {
  item: Proof;
  original?: string;
  token: string;
  decide: (accepted: boolean, share: boolean) => void;
}) {
  const [url, set] = useState(""),
    [prior, setPrior] = useState(""),
    [error, notice] = useState(""),
    [share, allow] = useState(false),
    [match, confirm] = useState(false);
  const [privateSource, source] = useState(false),
    [video, isVideo] = useState(false),
    [loading, load] = useState(false);
  useEffect(
    () => () => {
      if (prior) URL.revokeObjectURL(prior);
      if (url) URL.revokeObjectURL(url);
    },
    [url, prior],
  );
  async function preview() {
    load(true);
    try {
      const res = await fetch("/api/proof?review=" + item.id, {
        headers: { Authorization: "Bearer " + token },
      });
      if (!res.ok) throw Error();
      const after = await res.blob();
      if (res.headers.get("X-Photo-Pair") === "yes") {
        const first = await fetch(
          "/api/proof?review=" + item.id + "&side=before",
          { headers: { Authorization: "Bearer " + token } },
        );
        if (!first.ok) throw Error();
        setPrior(URL.createObjectURL(await first.blob()));
      } else if (original) {
        const response = await fetch("/api/admin?evidence=" + original, {
          headers: { Authorization: "Bearer " + token },
        });
        if (!response.ok) throw Error();
        if (
          response.headers.get("content-type")?.includes("application/json")
        ) {
          const { url } = await response.json();
          isVideo(/\.mp4(?:\?|$)/i.test(url));
          setPrior(url);
        } else {
          const evidence = await response.blob();
          isVideo(evidence.type === "video/mp4");
          setPrior(URL.createObjectURL(evidence));
        }
        source(true);
      }
      set(URL.createObjectURL(after));
      notice("");
    } catch {
      notice("Could not load all evidence. Retry before deciding.");
    } finally {
      load(false);
    }
  }
  return (
    <div className="reviewPhoto">
      <h3>Cleanup proof · {Math.ceil(item.distance_m)} m from the case pin</h3>
      {error && <p role="alert">{error}</p>}
      {!url ? (
        <button disabled={loading} onClick={preview}>
          Review cleanup photo
        </button>
      ) : (
        <>
          <div className="photoPair">
            {prior && (
              <figure>
                <h3>
                  {privateSource
                    ? "Original report · private"
                    : "Before · contributor photo"}
                </h3>
                {video ? (
                  <video controls src={prior} className="max-h-72" />
                ) : (
                  <Image
                    unoptimized
                    width={540}
                    height={380}
                    className="max-h-72 object-contain"
                    src={prior}
                    alt="Before cleanup"
                  />
                )}
              </figure>
            )}
            <figure>
              <h3>After</h3>
              <Image
                unoptimized
                width={540}
                height={380}
                className="max-h-72 object-contain"
                src={url}
                alt="Pending cleanup evidence"
              />
            </figure>
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={match}
              onChange={(e) => confirm(e.target.checked)}
            />
            I checked the original location and evidence. This photo shows the
            same site cleaned up.
          </label>
          {item.consent ? (
            <label className="check">
              <input
                type="checkbox"
                checked={share}
                onChange={(e) => allow(e.target.checked)}
              />
              I checked for faces, plates and identifiers. Publish consented
              cleanup photos only. Original report evidence stays private.
            </label>
          ) : (
            <p>Private proof. No publication consent.</p>
          )}
          <button disabled={!match} onClick={() => decide(true, share)}>
            Confirm cleanup
          </button>
          <button onClick={() => decide(false, false)}>Reject proof</button>
        </>
      )}
    </div>
  );
}
