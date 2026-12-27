import { pageMetadata } from "@/lib/site";
export const metadata = pageMetadata("/community");
import Navbar from "../components/Navbar";
import CommunityWall from "./CommunityWall";

export default function Community() {
  return (
    <main>
      <Navbar />
      <section className="pilot max-w-5xl">
        <p className="eyebrow">Greater Mumbai · Community</p>
        <h1>Cleanups we verified together</h1>
        <p>
          Thank you to everyone who reported waste, cleared a site or sent a
          photo to confirm the result. Each case counts once. Contributors stay
          anonymous.
        </p>
        <CommunityWall />
      </section>
    </main>
  );
}
