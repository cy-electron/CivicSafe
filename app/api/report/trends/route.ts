// Legacy endpoint retired. Never expose raw submission data.
export function GET() {
  return Response.json(
    { message: "Use the incident register at /api/report/stats." },
    { status: 410 },
  );
}
