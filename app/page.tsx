import { pageMetadata } from "@/lib/site";
export const metadata = pageMetadata("/");
import Navbar from "./components/Navbar";
import Hero from "./components/Hero";
export default function Home() {
  return (
    <main>
      <Navbar />
      <Hero enabled={process.env.PILOT_INTAKE === "open"} />
    </main>
  );
}
