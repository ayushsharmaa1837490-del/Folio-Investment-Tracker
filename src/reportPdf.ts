import PDFDocument from "pdfkit";
import type { CardData } from "./screens/ReportCard";
import regular from "../server/assets/NotoSans-Regular.ttf?url";
import devanagari from "../server/assets/NotoSansDevanagari-Regular.ttf?url";

const ink = "#132c42",
  green = "#156a52",
  sub = "#486176",
  paper = "#edf4f6",
  lime = "#b1ed85";
const cash = (n: number | null | undefined) =>
  n == null
    ? "Unavailable"
    : "INR " +
      n.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

export async function makeCard(data: CardData) {
  const fonts = await Promise.all(
    [regular, devanagari].map(async (url) => {
      const response = await fetch(url);
      if (!response.ok)
        throw Error("Report font unavailable. Reopen online and retry.");
      return response.arrayBuffer();
    }),
  );
  const { p, score, best, worst, sectors, goals, totals } = data;
  return new Promise<Blob>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 0,
      font: "",
      info: { Title: "Folio portfolio report card", Author: "Folio" },
    });
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    doc.on("error", reject);
    doc.on("data", (chunk: Uint8Array) => chunks.push(Uint8Array.from(chunk)));
    doc.on("end", () => resolve(new Blob(chunks, { type: "application/pdf" })));
    doc.registerFont("body", fonts[0]).registerFont("hi", fonts[1]);
    function line(
      text: string,
      x: number,
      y: number,
      max: number,
      size = 11,
      color = ink,
    ) {
      let left = x;
      for (const run of text
        .replace(/[\r\n]/g, " ")
        .match(/[\u0900-\u097f]+|[^\u0900-\u097f]+/g) || []) {
        doc
          .font(/[\u0900-\u097f]/.test(run) ? "hi" : "body")
          .fontSize(size)
          .fillColor(color);
        let part = run;
        while (part && doc.widthOfString(part) > x + max - left)
          part = part.slice(0, -1);
        if (!part) return;
        doc.text(part, left, y, { lineBreak: false });
        left += doc.widthOfString(part);
        if (part !== run) return;
      }
    }
    const box = (x: number, y: number, w: number, h: number, c = paper) =>
      doc.roundedRect(x, y, w, h, 6).fill(c);
    const section = (s: string, y: number) => line(s, 36, y, 516, 13, green);
    let page = 0;
    function header() {
      if (page++) doc.addPage();
      doc.rect(0, 0, 596, 113).fill(ink);
      line("folio.", 36, 19, 120, 24, lime);
      line("PORTFOLIO REPORT CARD", 156, 30, 220, 11, "#ffffff");
      line(p.as_of.slice(0, 10), 465, 30, 100, 11, "#ffffff");
      line(data.name, 36, 62, 260, 15, "#ffffff");
      line(data.account, 310, 62, 250, 13, "#ffffff");
      line(
        data.sample
          ? "SAMPLE WORKSPACE   /   Synthetic and manual prices"
          : "PERSONAL WORKSPACE   /   Saved prices",
        36,
        87,
        490,
        9,
        lime,
      );
      line(
        "Educational summary  •  Values in INR  •  Verify saved prices  •  No tax payable calculated",
        36,
        802,
        470,
        9,
        sub,
      );
      line(String(page).padStart(2, "0"), 538, 799, 24, 12, green);
    }
    header();
    section("01    Portfolio snapshot", 133);
    const cells: [string, number | null][] = [
      ["Portfolio value", p.market_value],
      ["Open cost", p.cost_basis],
      ["Unrealized P/L", p.unrealized],
      [
        "Realized · FY " + p.fy + "–" + String(p.fy + 1).slice(2),
        p.realized_fy,
      ],
      ["Dividends · all dates", totals.income],
      ["Net worth · all portfolios", totals.worth],
    ];
    cells.forEach(([title, value], i) => {
      const x = 36 + (i % 3) * 177,
        y = 163 + Math.floor(i / 3) * 68;
      box(x, y, 168, 59);
      line(title, x + 10, y + 8, 150, 9, sub);
      const amount = cash(value);
      line(amount, x + 10, y + 25, 150, Math.min(13, 250 / amount.length));
    });
    section("02    Health and exposure", 314);
    box(36, 344, 523, 85, ink);
    line(score ? score.score + " / 100" : "—", 52, 355, 130, 22, lime);
    line("Educational score", 52, 390, 125, 10, "#ffffff");
    line(
      score
        ? "Largest position   /   " +
            score.largest +
            "   ·   " +
            score.share.toFixed(1) +
            "% of cost"
        : "No open positions",
      204,
      355,
      337,
      11,
      "#ffffff",
    );
    line(
      score
        ? "Spread " +
            score.spread +
            "/40     Sectors " +
            score.balance +
            "/30     Data " +
            score.quality +
            "/30"
        : "Add an open holding to calculate a score.",
      204,
      378,
      337,
      10,
      "#ffffff",
    );
    line(
      score ? score.review + " holding(s) need data review" : "",
      204,
      398,
      337,
      10,
      lime,
    );
    section("03    Priced holdings by open gain or loss", 450);
    [best, worst].forEach((h, i) => {
      line(i ? "Lowest" : "Highest", 36, 482 + i * 23, 90, 10, sub);
      line(h?.symbol || "—", 143, 482 + i * 23, 190);
      line(cash(h?.unrealized), 337, 482 + i * 23, 222);
    });
    section("04    Sector mix by cost and goal progress", 548);
    const bars = [
      ...sectors,
      ...goals.map((g) => ({ ...g, name: "Goal · " + g.name })),
    ];
    let y = 585;
    for (const row of bars) {
      if (y > 756) {
        header();
        section("04    Sector mix and goals · continued", 142);
        y = 184;
      }
      line(row.name, 36, y, 203, 10);
      box(253, y + 4, 220, 7);
      if (row.percent)
        box(253, y + 4, Math.min(220, row.percent * 2.2), 7, green);
      line(
        row.percent == null ? "—" : row.percent.toFixed(1) + "%",
        492,
        y,
        66,
        10,
      );
      y += 25;
    }
    if (!bars.length)
      line("No open sectors or goals in this view.", 36, y, 490, 10, sub);
    doc.end();
  });
}
