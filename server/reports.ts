import { fileURLToPath } from "node:url";
import PDFDocument from "pdfkit";
import type { GainsReport } from "../shared/types.js";

const font = fileURLToPath(
  new URL("./assets/NotoSans-Regular.ttf", import.meta.url),
);
const hindiFont = fileURLToPath(
  new URL("./assets/NotoSansDevanagari-Regular.ttf", import.meta.url),
);
const money = (n: number) =>
  `INR ${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function reportPdf(report: GainsReport): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 44,
      bufferPages: true,
      info: {
        Title: `Folio gains ${report.fy}-${report.fy + 1}`,
        Author: "Folio",
      },
    });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.font(font);
    // Metadata can contain Hindi names; choose the matching script for each run.
    const metadata = (value: string) => {
      const runs = value.match(
        /[\u0900-\u097f\u1cd0-\u1cff\ua8e0-\ua8ff]+|[^\u0900-\u097f\u1cd0-\u1cff\ua8e0-\ua8ff]+/g,
      ) || [""];
      runs.forEach((run, i) =>
        doc
          .font(/[\u0900-\u097f]/.test(run) ? hindiFont : font)
          .text(run, { continued: i < runs.length - 1 }),
      );
      doc.font(font);
    };
    const room = (height: number) => {
      if (doc.y + height > 770) doc.addPage();
    };
    const heading = (text: string) => {
      room(45);
      doc.moveDown().fillColor("#24394a").fontSize(15).text(text).moveDown(0.4);
    };
    doc.fillColor("#31572c").fontSize(32).text("folio.");
    doc.fillColor("#24394a").fontSize(22).text("Realized gain / loss report");
    doc
      .fontSize(11)
      .fillColor("#556574")
      .text(`Financial year ${report.fy}-${report.fy + 1} | FIFO | INR`);
    doc
      .text(`${report.start} to ${report.end}`)
      .text(`Generated: ${report.as_of}`)
      .moveDown();
    metadata(`Portfolios: ${report.accounts.map((a) => a.name).join(", ")}`);
    heading("Your year in numbers");
    for (const [label, value] of [
      ["Net sale proceeds", report.proceeds],
      ["FIFO cost basis", report.cost_basis],
      ["Short-term gain / loss", report.short_term],
      ["Long-term gain / loss", report.long_term],
      ["Total realized gain / loss", report.total],
    ] as const) {
      doc
        .fillColor("#24394a")
        .fontSize(12)
        .text(`${label}: ${money(value)}`)
        .moveDown(0.35);
    }
    heading("Accounting assumptions");
    doc.fontSize(10).fillColor("#556574").text(report.disclaimer).moveDown(0.5);
    doc
      .text(
        "FIFO queues are separate for each portfolio and symbol. Same-day trades use original entry order. Fees are allocated proportionally. Each lot is rounded to paise; totals sum displayed lot amounts.",
      )
      .moveDown();
    for (const p of report.policies) {
      room(90);
      doc.fontSize(10);
      metadata(`${p.name} | ${p.id}`);
      doc.text(
        `Effective ${p.effective_from}: LTCG only above ${p.long_term_days} holding days.`,
      );
      metadata(p.notes);
      doc.moveDown();
    }
    heading("Matched purchase lots");
    if (!report.matches.length)
      doc.fontSize(11).text("No sales in this financial year.");
    for (const [index, m] of report.matches.entries()) {
      room(180);
      const account =
        report.accounts.find((a) => a.id === m.portfolio_id)?.name ||
        m.portfolio_id;
      doc
        .fillColor("#24394a")
        .fontSize(12)
        .text(`${index + 1}. ${m.symbol} | ${m.quantity} shares | ${m.term}`);
      doc.fontSize(10).fillColor("#556574");
      metadata(`${account} | Bought ${m.acquired} | Sold ${m.sold}`);
      doc.text(
        `Cost ${money(m.cost_basis)} | Net proceeds ${money(m.proceeds)}`,
      );
      doc
        .fillColor(m.gain >= 0 ? "#356d36" : "#a43a3a")
        .text(`Realized gain / loss: ${money(m.gain)}`);
      doc
        .fillColor("#556574")
        .text(
          `Buy fees ${money(m.buy_fees)} | Sell fees ${money(m.sell_fees)}`,
        );
      doc.text(
        `Held ${m.holding_days} days | Policy ${m.policy_id} (> ${m.policy_days} days)`,
      );
      doc
        .fontSize(8)
        .text(`Purchase lot: ${m.buy_id}`)
        .text(`Sale: ${m.sell_id}`)
        .moveDown(1.2);
    }
    const pages = doc.bufferedPageRange();
    for (let i = pages.start; i < pages.start + pages.count; i++) {
      doc.switchToPage(i);
      doc
        .fontSize(8)
        .fillColor("#75818c")
        .text(
          `Folio | Informational accounting estimate | Page ${i + 1} of ${pages.count}`,
          44,
          794,
          { lineBreak: false },
        );
    }
    doc.end();
  });
}
