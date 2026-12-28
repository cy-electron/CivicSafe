import { site } from "@/lib/site";
// import { cookies } from "next/headers";
import { Languages } from "./components/Language";
import { T } from "@/app/components/Language";
import "leaflet/dist/leaflet.css";
import "./globals.css";
import "./service.css";
import "./citizens.css";
import Link from "next/link";
export const dynamic = "force-dynamic";
export const metadata = {
  metadataBase: site,
  robots: { index: false, follow: false },
  title: "CivicSafe · Greater Mumbai",
  description:
    "Report garbage dumping and follow verified incidents across Greater Mumbai.",
};
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // const value = (await cookies()).get("civic_language")?.value;
  // const lang = value === "mr" || value === "hi" ? value : "en";
  const lang = "en";
  return (
    <html lang={lang}>
      <body>
        <Languages initial={lang}>
          {process.env.CIVIC_LOCAL === "yes" && (
            <div className="ribbon">
              <div className="wrap">
                <span>
                  <T text={"Local preview · Test data only"} />
                </span>
                <Link href="/admin">
                  <T text={"Reviewer sign-in ↗"} />
                </Link>
              </div>
            </div>
          )}
          {children}
          <footer>
            <div className="wrap">
              <div>
                <strong>
                  <T text={"CivicSafe · Mumbai"} />
                </strong>
                <p>
                  <T
                    text={
                      "Independent community service for Mumbai City and Mumbai Suburban. Our team reviews reports and records follow-ups."
                    }
                  />
                </p>
              </div>
              <div className="footlinks">
                <Link href="/dashboard">
                  <T text={"Track report"} />
                </Link>
                <Link href="/about#privacy">
                  <T text={"Privacy"} />
                </Link>
                <Link href="/contact">
                  <T text={"Corrections"} />
                </Link>
                <Link href="/community">Community</Link>
                <Link href="/municipal">Officer access</Link>
                <Link href="/admin">
                  <T text={"Staff access"} />
                </Link>
              </div>
            </div>
          </footer>
        </Languages>
      </body>
    </html>
  );
}
