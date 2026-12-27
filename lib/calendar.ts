export function weekOf(date: string) {
  const local = new Date(Date.parse(date) + 330 * 60000);
  local.setUTCDate(local.getUTCDate() - ((local.getUTCDay() + 6) % 7));
  return local.toISOString().slice(0, 10);
}
