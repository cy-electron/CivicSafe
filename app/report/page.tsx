import { pageMetadata } from "@/lib/site";
export const metadata = pageMetadata("/report");
import ReportForm from "./ReportForm";
export const dynamic = "force-dynamic";
export default function Report() {
  return <ReportForm enabled={process.env.PILOT_INTAKE === "open"} />;
}
