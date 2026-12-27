// A stable unique ordering is required for range requests. Never publish partial totals.
export async function readPages<T>(
  load: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; count: number | null; error: unknown }>,
) {
  const records: T[] = [];
  let expected: number | undefined;
  do {
    const { data, count, error } = await load(
      records.length,
      records.length + 499,
    );
    if (
      error ||
      !data ||
      count === null ||
      (expected !== undefined && count !== expected) ||
      (!data.length && records.length < count)
    )
      return null;
    expected = count;
    records.push(...data);
  } while (records.length < expected);
  return records.length === expected ? records : null;
}
export type CaseEvent = { action: string; created_at: string };
export function handoff(history: CaseEvent[], now = Date.now()) {
  const sent = history.find((e) => e.action === "Forwarded");
  const response =
    sent &&
    history.find(
      (e) =>
        ["Acknowledged", "In progress", "Authority reports resolved"].includes(
          e.action,
        ) && Date.parse(e.created_at) >= Date.parse(sent.created_at),
    );
  return {
    sent,
    response,
    overdue: Boolean(
      sent && !response && now - Date.parse(sent.created_at) >= 7 * 86400000,
    ),
  };
}
