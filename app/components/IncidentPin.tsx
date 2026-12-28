"use client";
import { T } from "@/app/components/Language";
import { useEffect, useRef, useState } from "react";
import {
  MapContainer,
  Popup,
  CircleMarker,
  GeoJSON,
  useMapEvents,
} from "react-leaflet";
import { MapLayers } from "./MapLayers";
import { mumbai, regionalView } from "./mapView";
import type { GeoJsonObject } from "geojson";
import { CasePin, shortId } from "@/lib/community";
import Link from "next/link";
import type { Map } from "leaflet";
import { regions, inArea } from "@/lib/pilot";
type Point = [number, number];
function Select({ pick }: { pick: (p: Point) => void }) {
  useMapEvents({
    click(e) {
      pick([e.latlng.lat, e.latlng.lng]);
    },
  });
  return null;
}
export default function IncidentPin({
  point = null,
  cases = [],
  pick,
}: {
  point?: Point | null;
  cases?: CasePin[];
  pick?: (p: Point) => void;
}) {
  const [map, setMap] = useState<Map | null>(null);
  const manual = useRef<Point | null>(null);
  useEffect(() => {
    if (
      map &&
      point &&
      point !== manual.current &&
      regionalView.maxBounds.contains(point)
    ) {
      map.setView(point, 16);
    }
  }, [map, point]);
  const overlay = regions.map((region) => (
    <GeoJSON
      key={region.id}
      data={region.geometry as unknown as GeoJsonObject}
      interactive={false}
      style={{ color: "#1d4ed8", weight: 2, fillOpacity: 0.1 }}
    />
  ));
  return (
    <div className="my-4">
      <div className="flex gap-2 items-center flex-wrap">
        <button type="button" onClick={() => map?.fitBounds(mumbai)}>
          <T text={"Fit Mumbai"} />
        </button>
        {pick && (
          <button
            type="button"
            disabled={!map}
            onClick={() => {
              if (!map) return;
              const center = map.getCenter();
              const spot: Point = [center.lat, center.lng];
              manual.current = spot;
              pick(spot);
            }}
          >
            Pin map centre
          </button>
        )}
      </div>
      <MapContainer
        ref={setMap}
        {...regionalView}
        bounds={mumbai}
        className="h-[410px] rounded-xl z-0"
      >
        <MapLayers />
        {overlay}
        {cases.map((c) =>
          c.latitude != null && c.longitude != null ? (
            <CircleMarker
              key={c.id}
              center={[c.latitude, c.longitude]}
              radius={8}
              color="white"
              fillColor={
                c.status === "Confirmed resolved" ? "#047857" : "#1d4ed8"
              }
              fillOpacity={1}
            >
              <Popup>
                <T text={c.sample ? "Demo · " : ""} />
                <T text={c.category} />
                <br />
                <Link href={"/cases/" + c.id}>
                  <T text={"View"} /> {shortId(c.id)}
                </Link>
              </Popup>
            </CircleMarker>
          ) : null,
        )}
        {pick && (
          <Select
            pick={(p) => {
              manual.current = p;
              pick(p);
            }}
          />
        )}
        {point && (
          <CircleMarker
            center={point}
            radius={8}
            color={inArea(...point) ? "#174cc8" : "#b91c1c"}
            fillOpacity={0.8}
          />
        )}
      </MapContainer>
      <small>
        <T
          text={
            "Blue outlines Greater Mumbai, our current service area. Adapted from"
          }
        />{" "}
        <a
          className="underline"
          href="https://github.com/datameet/Municipal_Spatial_Data/tree/master/Mumbai"
        >
          DataMeet Pune
        </a>{" "}
        ·{" "}
        <a
          className="underline"
          href="https://creativecommons.org/licenses/by-sa/2.5/in/"
        >
          CC BY-SA 2.5 India
        </a>
        .
      </small>
    </div>
  );
}
