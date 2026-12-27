import { local, staffId } from "./local";
import "server-only";
import { createHash } from "node:crypto";
import { supabaseAdmin as db } from "./supabaseAdmin";
export const evidence = db.storage.from("pilot-evidence");
export const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export function reply(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
export function fail(
  message = "Service unavailable. Please try again later.",
  status = 503,
) {
  return reply({ success: false, message }, status);
}
export async function reviewer(req: Request) {
  const token = req.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) return null;
  if (local) return token === process.env.CIVIC_KEY ? staffId : null;
  const {
    data: { user },
  } = await db.auth.getUser(token);
  if (!user?.email_confirmed_at) return null;
  const { data } = await db
    .from("pilot_staff")
    .select("id")
    .eq("id", user.id)
    .maybeSingle();
  return data?.id as string | undefined;
}
