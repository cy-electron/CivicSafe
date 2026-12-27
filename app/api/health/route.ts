import { supabaseAdmin as db } from "@/lib/supabaseAdmin";
import { local, rows } from "@/lib/local";
import { reply } from "@/lib/pilotServer";
export async function GET() {
  try {
    if (local) await rows("select id from pilot_incidents limit 0");
    else {
      const { error } = await db
        .from("pilot_incidents")
        .select("id,proof_id,sample", { head: true })
        .limit(0)
        .abortSignal(AbortSignal.timeout(4000));
      if (error) throw Error();
    }
    return reply({
      ready: true,
      mode: local ? "local" : "supabase",
      intake: process.env.PILOT_INTAKE === "open",
    });
  } catch {
    return reply({ ready: false }, 503);
  }
}
