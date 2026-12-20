"use client";
import { useState } from "react";
import {
  MapContainer,
  TileLayer,
  Popup,
  CircleMarker,
  GeoJSON,
  Tooltip,
  useMapEvents,
} from "react-leaflet";
import type { GeoJsonObject } from "geojson";
import { CasePin, shortId } from "@/lib/community";
import Link from "next/link";
import india from "@/lib/india.json";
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
  const [national, setNational] = useState(!pick);
  const [reset, setReset] = useState(0);
  const viewIndia = national && !point;
  const city = () => {
    setNational(false);
    setReset((n) => n + 1);
  };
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
        {!point && (
          <button
            type="button"
            aria-pressed={viewIndia}
            onClick={() => setNational(true)}
          >
            India overview
          </button>
        )}
        <button type="button" aria-pressed={!viewIndia} onClick={city}>
          {point ? "Fit Mumbai" : "Greater Mumbai"}
        </button>
      </div>
      {viewIndia ? (
        <MapContainer
          key="india"
          bounds={[
            [6, 67],
            [43, 98],
          ]}
          zoomSnap={0.05}
          scrollWheelZoom={false}
          className="h-[410px] rounded-xl z-0 !bg-sky-50"
        >
          <GeoJSON
            data={india as GeoJsonObject}
            style={{
              color: "#2253b5",
              weight: 1.2,
              fillColor: "#8bb6fc",
              fillOpacity: 1,
            }}
          />
          <CircleMarker
            center={[19.076, 72.8777]}
            radius={7}
            color="white"
            fillColor="#1d4ed8"
            fillOpacity={1}
            eventHandlers={{ click: city }}
          >
            <Tooltip permanent direction="right">
              Greater Mumbai
            </Tooltip>
          </CircleMarker>
        </MapContainer>
      ) : (
        <MapContainer
          key={String(reset) + String(point)}
          bounds={
            point && !reset
              ? undefined
              : [
                  [18.88, 72.76],
                  [19.29, 73],
                ]
          }
          center={point && !reset ? point : undefined}
          zoom={point && !reset ? 16 : undefined}
          maxBounds={[
            [18.5, 72.3],
            [19.7, 73.5],
          ]}
          minZoom={9}
          scrollWheelZoom={false}
          className="h-[410px] rounded-xl z-0"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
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
                  {c.sample ? "Demo · " : ""}
                  {c.category}
                  <br />
                  <Link href={"/cases/" + c.id}>View {shortId(c.id)}</Link>
                </Popup>
              </CircleMarker>
            ) : null,
          )}
          {pick && (
            <Select
              pick={(p) => {
                setReset(0);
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
      )}
      <small>
        {viewIndia ? (
          <>
            National outline adapted from{" "}
            <a
              className="underline"
              href="https://surveyofindia.gov.in/pages/outline-maps-of-india"
            >
              Survey of India
            </a>
            . Select Mumbai for street details.
          </>
        ) : (
          <>
            Blue shows service coverage. Adapted from{" "}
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
          </>
        )}
      </small>
    </div>
  );
}
