import "leaflet/dist/leaflet.css";
import "./globals.css";
import Link from "next/link";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "CivicSafe · Greater Mumbai",
  description:
    "Report garbage dumping and follow verified incidents across Greater Mumbai.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        {process.env.CIVIC_LOCAL === "yes" && (
          <div className="ribbon">
            <div className="wrap">
              <span>Local preview · Test data only</span>
              <Link href="/admin">Reviewer sign-in ↗</Link>
            </div>
          </div>
        )}
        {children}
        <footer>
          <div className="wrap">
            <div>
              <strong>CivicSafe · Mumbai</strong>
              <p>
                Independent reporting service. Cleanup is handled by the
                authorities. Outcomes are not guaranteed.
              </p>
            </div>
            <div className="footlinks">
              <Link href="/about#privacy">Privacy</Link>
              <Link href="/contact">Corrections</Link>
              <Link href="/admin">Staff access</Link>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
