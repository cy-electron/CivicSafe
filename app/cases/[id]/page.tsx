import Navbar from "../../components/Navbar";
import CaseDetail from "../../components/CaseDetail";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <main>
      <Navbar />
      <CaseDetail enabled={process.env.PILOT_INTAKE==="open"} id={(await params).id} />
    </main>
  );
}
