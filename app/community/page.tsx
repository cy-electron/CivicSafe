import { pageMetadata } from "@/lib/site";
export const metadata = pageMetadata("/community");
import Link from "next/link";
import Navbar from "../components/Navbar";
import CommunityWall from "./CommunityWall";

export default function Community() {
  return (
    <main>
      <Navbar />
      <section className="pilot max-w-5xl">
        <p className="eyebrow">Greater Mumbai · Community</p>
        <h1>Help clean up Mumbai</h1>
        <p>
          <Link href="#help">Find a case</Link> ·{" "}
          <Link href="#gallery">See cleanups</Link> ·{" "}
          <Link href="#wards">Compare wards</Link>
        </p>
        <CommunityWall />
      </section>
    </main>
  );
}
