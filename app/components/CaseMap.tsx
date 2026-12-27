"use client";
import { Fragment } from "react";
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Popup,
  Circle,
  GeoJSON,
  Tooltip,
} from "react-leaflet";
import type { GeoJsonObject } from "geojson";
import { regions } from "@/lib/pilot";
import { CasePin, shortId } from "@/lib/community";
import Link from "next/link";
export default function CaseMap({
  cases,
  detail = false,
}: {
  cases: CasePin[];
  detail?: boolean;
}) {
  const first = cases[0];
  return (
    <MapContainer
      key={detail ? first.id : "all"}
      center={detail ? [first.latitude!, first.longitude!] : [19.084, 72.877]}
      zoom={detail ? 18 : 10}
      bounds={
        detail
          ? undefined
          : [
              [18.88, 72.76],
              [19.29, 73],
            ]
      }
      zoomSnap={0.25}
      scrollWheelZoom={false}
      className="caseMap"
    >
      <TileLayer
        maxZoom={19}
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {regions.map((r) => (
        <GeoJSON
          key={r.id}
          data={r.geometry as unknown as GeoJsonObject}
          interactive={false}
          style={{ weight: 1, color: "#2855b3", fillOpacity: 0.05 }}
        />
      ))}
      {cases.map((c) => {
        if (c.latitude === null || c.longitude === null) return null;
        const center: [number, number] = [c.latitude, c.longitude];
        const color =
          c.status === "Confirmed resolved"
            ? "#047857"
            : c.status === "In progress"
              ? "#ca6809"
              : "#1d4ed8";
        return (
          <Fragment key={c.id}>
            <Circle
              interactive={false}
              center={center}
              radius={c.radius_m}
              pathOptions={{ color, weight: 2, fillOpacity: 0.15 }}
            />
            <CircleMarker
              center={center}
              radius={9}
              color="white"
              weight={2.5}
              fillColor={color}
              fillOpacity={1}
            >
              <Tooltip>
                {c.area} · {c.category}
              </Tooltip>
              <Popup>
                <strong>
                  {shortId(c.id)} · {c.status}
                </strong>
                <br />
                {c.area}
                <br />
                {c.category}
                <br />
                {c.sample ? "Demonstration only" : "Public incident location"}
                <br />
                <Link href={"/cases/" + c.id}>Open case →</Link>
              </Popup>
            </CircleMarker>
          </Fragment>
        );
      })}
    </MapContainer>
  );
}
