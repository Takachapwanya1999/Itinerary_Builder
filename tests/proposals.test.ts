import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { middleware } from "../middleware";
import {
  publicView,
  canRespond,
  quoteSchema,
  addPayment,
  toggleDays,
  canEdit,
  canPublish,
} from "../lib/proposals";
import { travelPdf } from "../lib/pdf";
import type { Proposal } from "../lib/types";
const d = {
  id: "cape",
  name: "Cape",
  country: "South Africa",
  heroImage: "/great-zimbabwe.png",
  highlights: [],
  visaNotes: "",
  accommodations: [],
  defaultItinerary: [{ day: 1, title: "Arrival", description: "Transfer" }],
};
const p: Proposal = {
  id: "test",
  createdAt: "2026-02-01",
  destinations: [d],
  clientName: "Guest",
  clientEmail: "guest@example.org",
  clientPhone: "private",
  budget: 500,
  supplierCost: 50,
  startDate: "2027-01-01",
  endDate: "2027-01-03",
  passengers: 2,
  currency: "ZAR",
  pricingItems: [
    { name: "Tour", amount: 10.1 },
    { name: "Meal", amount: 10.2 },
  ],
  totalPrice: 20.3,
  customAgenda: toggleDays([], d, false),
  status: "Approved",
  consultantNotes: "Welcome",
  booking: { createdAt: "2026-02-01", payments: [] },
};
test("guest links and staff routes", async () => {
  for (const [url, status] of Object.entries({
    "/itinerary/test": 200,
    "/api/proposals/test/pdf": 200,
    "/api/proposals/test/manage": 401,
    "/api/agency": 401,
    "/builder": 307,
    "/destinations": 200,
  })) {
    assert.equal(
      (await middleware(new NextRequest("https://example.org" + url))).status,
      status,
    );
  }
});
test("client payload excludes staff and payment details", () => {
  for (const key of [
    "supplierCost",
    "clientPhone",
    "clientEmail",
    "budget",
    "booking",
  ])
    assert.ok(!(key in publicView(p)));
});
test("server calculates the price and always creates drafts", () => {
  const q = quoteSchema.parse({ ...p, totalPrice: 900 });
  assert.equal(q.totalPrice, 20.3);
  assert.equal(q.status, "Draft");
  assert.ok(!("booking" in q));
});
test("reject invalid dates, prices, passengers and email", () => {
  for (const data of [
    { startDate: "2028-01-01" },
    { endDate: "2027-02-30" },
    { clientEmail: "wrong" },
    { passengers: 0 },
    { pricingItems: [{ name: "Fee", amount: -1 }] },
  ])
    assert.equal(quoteSchema.safeParse({ ...p, ...data }).success, false);
});
test("client decisions require a live sent quote", () => {
  assert.ok(!canEdit(p));
  assert.ok(!canPublish(p));
  assert.ok(!canRespond(p));
  assert.ok(!canRespond({ ...p, status: "Draft" }));
  assert.ok(canRespond({ ...p, status: "Sent" }));
  assert.ok(!canRespond({ ...p, status: "Sent", expiresOn: "2001-01-01" }));
});
test("destination changes preserve custom days", () => {
  const custom = [{ ...p.customAgenda[0], title: "Custom" }];
  const other = { ...d, name: "Other" };
  const both = toggleDays(custom, other, false);
  assert.deepEqual(toggleDays(both, other, true), custom);
  assert.equal(toggleDays(both, d, true)[0].day, 1);
});
test("record deposits, reject duplicate references and excess amounts", () => {
  const deposit = { reference: "ABC", amount: 10, date: "2025-01-01" };
  const next = { ...p, booking: addPayment(p, deposit, "staff") };
  assert.equal(next.booking?.payments.length, 1);
  assert.equal(addPayment(next, deposit, "staff"), undefined);
  assert.equal(
    addPayment(next, { ...deposit, reference: "2", amount: 10.31 }, "staff"),
    undefined,
  );
  assert.ok(
    addPayment(next, { ...deposit, reference: "2", amount: 10.3 }, "staff"),
  );
});
test("render branded PDFs including long itineraries", async () => {
  for (const invoice of [false, true]) {
    const pdf = await travelPdf(
      { ...p, customAgenda: Array(45).fill(p.customAgenda[0]) },
      invoice,
    );
    assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
    assert.match(pdf.toString("latin1"), /%%EOF/);
  }
});
