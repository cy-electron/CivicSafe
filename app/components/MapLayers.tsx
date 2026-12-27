"use client";
import { useEffect, useState } from "react";
import { TileLayer, useMap } from "react-leaflet";
import { imageOverlay, DomEvent } from "leaflet";
import type { CasePin } from "@/lib/community";
import { useLanguage } from "./Language";

export function MapLayers() {
  const map = useMap(),
    [sat, set] = useState(false),
    [failed, error] = useState(false);
  const t = useLanguage();
  return (
    <>
      <div
        className="layerSwitch"
        onClick={(e) => e.stopPropagation()}
        ref={(node) => {
          if (node) DomEvent.disableClickPropagation(node);
        }}
      >
        <button
          type="button"
          aria-pressed={sat}
          onClick={() => {
            error(false);
            set(!sat);
          }}
        >
          {sat ? t("Streets") : t("Satellite")}
        </button>
        {failed && <span role="status">{t("Satellite unavailable")}</span>}
      </div>

      <TileLayer
        key="osm"
        maxZoom={19}
        noWrap
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {sat && (
        <TileLayer
          key="esa"
          zIndex={3}
          noWrap
          maxNativeZoom={14}
          maxZoom={19}
          url="https://wmts.terrascope.be/WorldCover/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=esa-worldcover-s2rgbnir-10m-2021-v2_tcc&STYLE=default&TIME=2021-01-01&TILEMATRIXSET=EPSG:3857&TILEMATRIX={z}&TILECOL={x}&TILEROW={y}&FORMAT=image/png"
          attribution='© <a href="https://esa-worldcover.org/en/data-access">ESA WorldCover</a> · Copernicus Sentinel-2 2021 · 10 m · Terrascope'
          eventHandlers={{
            tileerror: () => {
              if (map.getContainer().isConnected) {
                set(false);
                error(true);
              }
            },
          }}
        />
      )}
    </>
  );
}

export function Heat({ cases }: { cases: CasePin[] }) {
  const map = useMap();
  useEffect(() => {
    const layer = imageOverlay("", map.getBounds(), {
      interactive: false,
      opacity: 0.78,
    });
    function draw() {
      const size = map.getSize(),
        canvas = document.createElement("canvas");
      canvas.width = size.x;
      canvas.height = size.y;
      const ctx = canvas.getContext("2d");
      if (!ctx || !canvas.width || !canvas.height) return;
      const radius = Math.min(
        95,
        Math.max(
          24,
          map.distance(
            map.containerPointToLatLng([0, 0]),
            map.containerPointToLatLng([1, 0]),
          ) **
            -1 *
            650,
        ),
      );
      for (const c of cases) {
        if (
          c.status === "Confirmed resolved" ||
          c.latitude == null ||
          c.longitude == null
        )
          continue;
        const { x, y } = map.latLngToContainerPoint([c.latitude, c.longitude]);
        if (
          x < -radius ||
          y < -radius ||
          x > size.x + radius ||
          y > size.y + radius
        )
          continue;
        const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
        g.addColorStop(0, "rgba(0,0,0,.45)");
        g.addColorStop(1, "transparent");
        ctx.fillStyle = g;
        ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      }
      const img = ctx.getImageData(0, 0, size.x, size.y),
        pixels = img.data;
      for (let i = 0; i < pixels.length; i += 4) {
        const a = pixels[i + 3];
        if (!a) continue;
        pixels[i] = 255;
        pixels[i + 1] = Math.max(0, 260 - a * 1.3);
        pixels[i + 2] = a > 165 ? 50 : 0;
        pixels[i + 3] = Math.min(255, a * 2);
      }
      ctx.putImageData(img, 0, 0);
      layer.setBounds(map.getBounds()).setUrl(canvas.toDataURL());
      if (!map.hasLayer(layer)) layer.addTo(map);
    }
    draw();
    map.on("moveend resize", draw);
    return () => {
      map.off("moveend resize", draw);
      layer.remove();
    };
  }, [map, cases]);
  return null;
}
