"use client";
import { T } from "@/app/components/Language";
import { useState, useEffect } from "react";
import { maxBytes } from "@/lib/pilot";
import Image from "next/image";
export default function ImageUploader() {
  const [file, set] = useState<File | null>(null),
    [url, setUrl] = useState("");
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  return (
    <div className="uploadArea">
      <label>
        <T text={"Photo or video · Up to 20 MB"} />
        <input
          type="file"
          required
          name="media"
          accept="image/jpeg,image/png,image/webp,video/mp4"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            const error =
              f &&
              (f.size > maxBytes
                ? "Choose a file up to 20 MB."
                : ![
                      "image/jpeg",
                      "image/png",
                      "image/webp",
                      "video/mp4",
                    ].includes(f.type)
                  ? "Choose a JPEG, PNG, WebP or MP4."
                  : "");
            e.currentTarget.setCustomValidity(error || "");
            if (error) {
              set(null);
              setUrl("");
              e.currentTarget.reportValidity();
              return;
            }
            set(f);
            setUrl(f ? URL.createObjectURL(f) : "");
          }}
        />
      </label>
      {file &&
        url &&
        (file.type.startsWith("video/") ? (
          <video controls className="mt-4 max-h-64 rounded-xl" src={url} />
        ) : (
          <Image
            unoptimized
            src={url}
            alt="Your selected evidence"
            width={520}
            height={320}
            className="mt-4 max-h-64 object-contain rounded-xl"
          />
        ))}
      <p>
        <T
          text={"One JPEG, PNG, WebP or MP4. Avoid faces and personal details."}
        />
      </p>
    </div>
  );
}
