import {
  caseWard,
  shortId,
  previousMonth,
  type MonthlyReport,
} from "./community";
const date = (s: string) =>
  new Date(Date.parse(s) + 330 * 60000).toISOString().slice(0, 10);
export async function exportReport(r: MonthlyReport, kind: "PDF" | "Excel") {
  const generated = date(new Date().toISOString());
  const scope = r.ward || "All available wards";
  const mark = r.sample ? "DEMO DATA INCLUDED" : "Published cases";
  const header = [
    "Ward",
    "Previous",
    "Verified",
    "Solved",
    "Open",
    "No reply",
    "Repeats",
    "Solved %",
  ];
  const totals = [
    scope,
    r.prior,
    r.totals.total,
    r.totals.solved,
    r.totals.open,
    r.totals.late,
    r.totals.repeat,
    r.totals.rate ?? "-",
  ];
  const details = r.wards.map((w) => [
    w.name,
    w.prior,
    w.total,
    w.solved,
    w.open,
    w.late,
    w.repeat,
    w.rate ?? "-",
  ]);
  const definitions = [
    "Current outcomes of cases verified in " +
      r.month +
      " (Mumbai time). Previous = verified in " +
      previousMonth(r.month) +
      ".",
    "Only confirmed cleanups count as solved. No reply = forwarded with no recorded reply after 7 days.",
    "Repeat = same category within 30 m and 90 days after a confirmed cleanup. Review before acting.",
    "Small samples may be misleading. No private submissions or reporter details are included.",
  ];
  if (kind === "Excel") {
    const { default: write } = await import(
      "write-excel-file/universal-single-thread"
    );
    const sheet = (
      sheet: string,
      head: string[],
      values: (string | number)[][],
      widths: number[],
    ) => ({
      sheet,
      columns: widths.map((width) => ({ width })),
      stickyRowsCount: 1,
      data: [
        head.map((value) => ({
          value,
          fontWeight: "bold" as const,
          color: "#FFFFFF",
          backgroundColor: "#123456",
        })),
        ...values.map((row) => row.map((value) => ({ value }))),
      ],
    });
    const file = write([
      sheet(
        "Summary",
        ["CivicSafe", mark],
        [
          ["Month", r.month],
          ["Scope", scope],
          ["Prepared (IST)", generated],
          ...header.slice(1).map((key, i) => [key, totals[i + 1]]),
          ...definitions.map((line) => ["Method", line]),
        ],
        [26, 110],
      ),
      sheet(
        "Ward scorecards",
        header,
        details,
        [24, 15, 15, 15, 15, 15, 15, 15],
      ),
      sheet(
        "Verified cases",
        [
          "Case ID",
          "Ward",
          "Category",
          "Verified IST",
          "Current status",
          "Latitude",
          "Longitude",
          "Prior case ID",
          "Metres",
          "Days elapsed",
          "Source",
        ],
        r.cases.map((c) => [
          c.id,
          caseWard(c),
          c.category,
          date(c.created_at),
          c.status,
          c.latitude ?? "",
          c.longitude ?? "",
          c.repeat?.previous.id ?? "",
          c.repeat?.distance ?? "",
          c.repeat?.days ?? "",
          c.sample ? "Demo" : "Submitted",
        ]),
        [42, 16, 28, 18, 32, 18, 18, 42, 12, 16, 16],
      ),
    ]);
    return new Blob([await file.toArrayBuffer()], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
  }
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create(),
    normal = await doc.embedFont(StandardFonts.Helvetica),
    bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const navy = rgb(0.06, 0.17, 0.31),
    green = rgb(0, 0.42, 0.34),
    white = rgb(1, 1, 1);
  let page = doc.addPage([595, 842]),
    y = 0;
  function text(
    s: string,
    x: number,
    line: number,
    size = 10,
    heavy = false,
    color = navy,
  ) {
    page.drawText(s.replace(/[^ -~]/g, "?"), {
      x,
      y: line,
      size,
      font: heavy ? bold : normal,
      color,
    });
  }
  function heading() {
    page.drawRectangle({ x: 0, y: 735, width: 595, height: 107, color: navy });
    text(
      "CivicSafe    /    GREATER MUMBAI                                      " +
        mark,
      32,
      807,
      11,
      true,
      white,
    );
    text("Ward scorecard    " + r.month, 32, 770, 23, true, white);
    text(
      scope + "    |    Prepared " + generated + " IST",
      32,
      748,
      10,
      false,
      white,
    );
    text(
      "CivicSafe   /   Monthly report                                    " +
        mark +
        "     /     " +
        doc.getPageCount(),
      32,
      22,
      9,
    );
    y = 708;
  }
  heading();
  ["Verified", "Solved", "Open", "Possible repeats"].forEach((k, i) => {
    const x = 32 + i * 134;
    text(k, x, y, 10, true);
    text(
      String(
        [r.totals.total, r.totals.solved, r.totals.open, r.totals.repeat][i],
      ),
      x,
      y - 26,
      22,
      true,
      green,
    );
  });
  y -= 52;
  for (const line of definitions) {
    text(line, 32, y, 9);
    y -= 15;
  }
  function table(
    title: string,
    labels: string[],
    values: (string | number)[][],
    xs: number[],
  ) {
    function start() {
      if (y < 114) {
        page = doc.addPage([595, 842]);
        heading();
      }
      y -= 14;
      text(title, 32, y, 14, true);
      y -= 25;
      labels.forEach((v, i) => text(v, xs[i], y, 9, true, green));
      y -= 20;
    }
    start();
    for (const row of values) {
      if (y < 54) {
        page = doc.addPage([595, 842]);
        heading();
        start();
      }
      row.forEach((v, i) => text(String(v), xs[i], y, 9));
      page.drawLine({
        start: { x: 32, y: y - 6 },
        end: { x: 562, y: y - 6 },
        color: rgb(0.87, 0.91, 0.95),
        thickness: 0.6,
      });
      y -= 19;
    }
  }
  table(
    "Ward outcomes",
    header,
    details,
    [32, 126, 189, 249, 305, 356, 426, 495],
  );
  const matches = r.cases.filter((c) => c.repeat);
  if (matches.length)
    table(
      "Possible repeat locations",
      ["New case", "Previous", "Ward", "Category", "Metres", "Days"],
      matches.map((c) => [
        shortId(c.id),
        shortId(c.repeat!.previous.id),
        caseWard(c),
        c.category,
        c.repeat!.distance,
        c.repeat!.days,
      ]),
      [32, 126, 222, 308, 466, 527],
    );
  return new Blob([new Uint8Array(await doc.save())], {
    type: "application/pdf",
  });
}
