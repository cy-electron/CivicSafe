type Entry = {
  status: string;
  history: { action: string; created_at: string }[];
};
export function confirmedAt(item: Entry) {
  if (item.status !== "Confirmed resolved") return null;
  let last: string | null = null;
  for (const event of item.history) {
    if (
      event.action !== "Confirmed resolved" ||
      !Number.isFinite(Date.parse(event.created_at))
    )
      continue;
    if (!last || Date.parse(event.created_at) > Date.parse(last))
      last = event.created_at;
  }
  return last;
}
