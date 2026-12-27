import { pageMetadata } from "@/lib/site";
export const metadata = pageMetadata("/transparency");
import { T } from "@/app/components/Language";
import Navbar from "../components/Navbar";
import Register from "../components/Register";
export default function Public() {
  return (
    <main>
      <Navbar />
      <section className="pilot max-w-5xl">
        <p className="eyebrow">
          <T text={"Greater Mumbai · Public data"} />
        </p>
        <h1>
          <T text={"Mumbai cleanup dashboard"} />
        </h1>
        <p>
          <T
            text={
              "Search public cases, see hotspots on the map or compare wards. Open a case to share it or submit cleanup proof."
            }
          />
        </p>
        <Register />
      </section>
    </main>
  );
}
