import { T } from "@/app/components/Language";
import Navbar from "../components/Navbar";
import Link from "next/link";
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
              "Paste the receipt shown after submission to check the latest status. Keep this code private."
            }
          />
        </p>
        <Tracker />
        <aside className="support">
          <h3>
            <T text={"Have a public case ID?"} />
          </h3>
          <p>
            <T text={"Look up a code beginning with CS- in"} />{" "}
            <Link href="/transparency">
              <T text={"Explore cases"} />
            </Link>
            <T
              text={
                ". You can also search by ward if you lost your receipt. Private codes cannot be recovered."
              }
            />
          </p>
        </aside>
      </section>
    </main>
  );
}
