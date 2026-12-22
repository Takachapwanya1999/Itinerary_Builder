import { join } from "node:path";
import PDFDocument from "pdfkit";
import type { Proposal } from "./types";
import { sumMoney } from "./proposals";

export async function travelPdf(p: Proposal, invoice = false) {
  const doc = new PDFDocument({
    size: "A4",
    margin: 50,
    info: {
      Title: invoice ? "Travel invoice" : "Journey proposal",
      Author: "ChapTech",
    },
  });
  const result = new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on("data", (b) => chunks.push(b));
    doc.once("end", () => resolve(Buffer.concat(chunks)));
    doc.once("error", reject);
  });
  function brand() {
    doc.rect(0, 0, 596, 87).fill("#081F49");
    doc.image(join(process.cwd(), "public", "brand", "ChapTech-Horizontal-DarkBG.png"), 43, 20, { width: 180 });
    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor("#ffffff")
      .text(invoice ? "TRAVEL INVOICE" : "JOURNEY PROPOSAL", 310, 38, {
        align: "right",
        width: 235,
      });
    doc.x = 50;
    doc.y = 115;
  }
  brand();
  doc.on("pageAdded", brand);
  function block(title: string, text: string) {
    if (!text) return;
    if (doc.y > 705) doc.addPage();
    doc
      .font("Helvetica-Bold")
      .fontSize(12)
      .fillColor("#085AF0")
      .text(title, { lineGap: 2 })
      .moveDown(0.3);
    doc
      .font("Helvetica")
      .fontSize(11)
      .fillColor("#243551")
      .text(text, { lineGap: 4 })
      .moveDown(1);
  }
  const money = (amount: number) => p.currency + " " + amount.toFixed(2);
  const booking = invoice ? p.booking : undefined;
  doc
    .font("Times-Roman")
    .fontSize(27)
    .fillColor("#081F49")
    .text(p.destinations.map((d) => d.name).join(" / "))
    .moveDown(0.4);
  block(
    (booking ? "Invoice " : "Proposal ") + p.id,
    [
      p.clientName,
      p.startDate + " to " + p.endDate,
      p.passengers + " traveller(s)",
      booking
        ? "Issued " + booking.createdAt.slice(0, 10)
        : p.status +
          (p.expiresOn ? " · Valid through " + p.expiresOn + " UTC" : ""),
    ].join("   |   "),
  );
  if (!booking) {
    block("Welcome", p.consultantNotes);
    for (const d of p.customAgenda)
      block(
        "Day " + d.day + "   /   " + d.destinationName,
        d.title + "\n" + d.description,
      );
    for (const [k, v] of Object.entries(p.details ?? {})) block(k, v);
    for (const d of p.destinations)
      block(d.name + " · Entry information", d.visaNotes);
  }
  block(
    "Trip pricing",
    (p.pricingItems ?? [])
      .map((i) => i.name + "   ·   " + money(i.amount))
      .join("\n"),
  );
  block("Total", money(p.totalPrice));
  if (booking) {
    block(
      "Payments received",
      booking.payments
        .map((i) => i.date + "   ·   " + money(i.amount))
        .join("\n"),
    );
    block("Balance due", money(p.totalPrice - sumMoney(booking.payments)));
  }
  block("Terms", p.paymentTerms ?? "");
  block("ChapTech", p.consultantEmail ?? "");
  doc.end();
  return result;
}
