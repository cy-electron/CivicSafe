import Navbar from "../components/Navbar";
import Register from "../components/Register";
export default function Public() {
  return (
    <main>
      <Navbar />
      <section className="pilot max-w-5xl">
        <p className="eyebrow">Greater Mumbai · Public data</p>
        <h1>Case map & data</h1>
        <p>
          Select a pin to see the location, share the case or submit a cleanup
          photo. Reporter names and original submissions stay private.
        </p>
        <Register />
      </section>
    </main>
  );
}
