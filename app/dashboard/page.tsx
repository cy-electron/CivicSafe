import { T } from "@/app/components/Language";
import Navbar from "../components/Navbar";
import Link from "next/link";
import { MyCases } from "../components/Participate";
import Tracker from "../components/Tracker";
export const metadata = { title: "Track a report · CivicSafe" };
export default function Dashboard() {
  return (
    <main>
      <Navbar />
      <section className="pilot max-w-3xl">
        <p className="eyebrow">
          <T text={"Private tracking"} />
        </p>
        <h1>
          <T text={"Track a report"} />
        </h1>
        <p>
          <T
            text={
              "Enter a private receipt or a public case ID starting with CS-. Keep your receipt private."
            }
          />
        </p>
        <Tracker />
        <MyCases />
        <aside className="support">
          <h3>Lost your receipt?</h3>
          <p>
            Private receipts cannot be recovered. If the case has been approved,{" "}
            <Link href="/transparency">search by area and category</Link> to
            find its public updates.
          </p>
        </aside>
      </section>
    </main>
  );
}
