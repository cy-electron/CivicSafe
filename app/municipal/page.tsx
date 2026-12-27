import Navbar from "../components/Navbar";
import Desk from "./Desk";
import { local } from "@/lib/local";
export const metadata = { title: "Municipal workspace · CivicSafe" };
export default function Municipal() {
  return (
    <main>
      <Navbar />
      <section className="pilot max-w-5xl">
        <p className="eyebrow">CivicSafe · Municipal officers</p>
        <h1>Ward workspace</h1>
        <Desk local={local} />
      </section>
    </main>
  );
}
