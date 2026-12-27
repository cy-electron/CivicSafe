"use client";
import { T } from "@/app/components/Language";
import { Fragment } from "react";
import {
  MapContainer,
  CircleMarker,
  Popup,
  Circle,
  GeoJSON,
  Tooltip,
} from "react-leaflet";
import { MapLayers, Heat } from "./MapLayers";
import { mumbai, regionalView } from "./mapView";
import type { GeoJsonObject } from "geojson";
import { regions } from "@/lib/pilot";
import { CasePin, shortId } from "@/lib/community";
import Link from "next/link";
export default function CaseMap({
  cases,
  detail = false,
  heat = false,
}: {
  cases: CasePin[];
  detail?: boolean;
  heat?: boolean;
}) {
  const first = cases[0];
  return (
    <MapContainer
      {...regionalView}
      key={detail ? first.id : "all"}
      center={detail ? [first.latitude!, first.longitude!] : undefined}
      zoom={detail ? 18 : undefined}
      bounds={detail ? undefined : mumbai}
      className="caseMap"
    >
      <MapLayers />
      {heat && <Heat cases={cases} />}
      {regions.map((r) => (
        <GeoJSON
          key={r.id}
          data={r.geometry as unknown as GeoJsonObject}
          interactive={false}
          style={{ weight: 1, color: "#2855b3", fillOpacity: 0.05 }}
        />
      ))}
      {cases.map((c) => {
        if (heat && c.status === "Confirmed resolved") return null;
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
              radius={heat ? 5 : 9}
              color="white"
              weight={2.5}
              fillColor={color}
              fillOpacity={1}
            >
              <Tooltip>
                {c.area} · <T text={c.category} />
              </Tooltip>
              <Popup>
                <strong>
                  {shortId(c.id)} · <T text={c.status} />
                </strong>
                <br />
                {c.area}
                <br />
                <T text={c.category} />
                <br />
                <T
                  text={
                    c.sample ? "Demonstration only" : "Public incident location"
                  }
                />
                <br />
                <Link href={"/cases/" + c.id}>
                  <T text={"Open case →"} />
                </Link>
              </Popup>
            </CircleMarker>
          </Fragment>
        );
      })}
    </MapContainer>
  );
}
