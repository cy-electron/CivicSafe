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
          <T text={"Explore Mumbai cases"} />
        </h1>
        <p>
          <T
            text={
              "Find an issue near you, check its progress or help with a cleanup."
            }
          />
        </p>
        <Register />
      </section>
    </main>
  );
}
