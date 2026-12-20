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
  token,
  decide,
}: {
  item: Proof;
  token: string;
  decide: (accepted: boolean, share: boolean) => void;
}) {
  const [url, set] = useState(""),
    [share, allow] = useState(false),
    [match, confirm] = useState(false);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  async function preview() {
    const res = await fetch("/api/proof?review=" + item.id, {
      headers: { Authorization: "Bearer " + token },
    });
    if (res.ok) set(URL.createObjectURL(await res.blob()));
  }
  return (
    <div className="reviewPhoto">
      <h3>Cleanup proof · {Math.ceil(item.distance_m)} m from the case pin</h3>
      {!url ? (
        <button onClick={preview}>Review cleanup photo</button>
      ) : (
        <>
          <Image
            unoptimized
            width={540}
            height={380}
            className="max-h-72 object-contain"
            src={url}
            alt="Pending cleanup evidence"
          />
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
              I checked for faces, plates and identifiers. Publish this
              consented photo.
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
