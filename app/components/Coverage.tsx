"use client";
import dynamic from "next/dynamic";
const MapView = dynamic(() => import("./IncidentPin"), { ssr: false });
export default function Coverage() {
  return (
    <section className="pilot max-w-4xl">
      <p className="eyebrow">Service coverage · India</p>
      <h2>Mumbai City and Mumbai Suburban</h2>
      <p>
        Reporting is currently limited to Greater Mumbai. Thane, Navi Mumbai and
        Mira-Bhayandar are outside the service area.
      </p>
      <MapView />
    </section>
  );
}
