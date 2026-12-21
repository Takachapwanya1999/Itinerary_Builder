import { z } from "zod";
import type { Proposal, PublicProposal, Destination } from "./types";

export const currencies = [
  "USD",
  "ZAR",
  "EUR",
  "GBP",
  "BWP",
  "AUD",
  "CAD",
  "AED",
  "KES",
  "NAD",
] as const;
export const fields = [
  "Accommodation & meals",
  "Flights & transfers",
  "Included",
  "Excluded",
  "Cancellation policy",
  "Alternative packages",
] as const;
const money = z.number().min(0).max(999999999).multipleOf(0.01);
const label = z.string().trim().min(1).max(240);
const notes = z.string().trim().max(6000);
const day = z.object({
  day: z.number().int(),
  title: label,
  description: notes,
});
export const destination = z.object({
  id: label,
  name: label,
  country: label,
  heroImage: z.string(),
  gallery: z.array(z.string()).optional(),
  summary: notes.optional(),
  highlights: z.array(notes),
  visaNotes: notes,
  defaultItinerary: z.array(day),
  accommodations: z.array(
    z.object({
      name: label,
      rating: z.number(),
      description: notes,
      image: z.string(),
    }),
  ),
});
export const quoteSchema = z
  .object({
    clientName: label,
    clientEmail: z.string().trim().email().max(254).toLowerCase(),
    clientPhone: z.string().trim().max(50).optional(),
    startDate: z.iso.date(),
    endDate: z.iso.date(),
    passengers: z.number().int().min(1).max(999),
    budget: money.optional(),
    supplierCost: money.optional(),
    currency: z.enum(currencies),
    expiresOn: z.iso.date().optional(),
    destinations: z.array(destination).min(1).max(60),
    customAgenda: z.array(day.extend({ destinationName: label })).max(366),
    pricingItems: z.array(z.object({ name: label, amount: money })).max(200),
    consultantNotes: notes,
    paymentTerms: notes.optional(),
    details: z.partialRecord(z.enum(fields), notes).optional(),
  })
  .superRefine((p, ctx) => {
    if (p.endDate < p.startDate)
      ctx.addIssue({
        code: "custom",
        message: "Return must be on or after departure.",
      });
    if (p.expiresOn && p.expiresOn > p.startDate)
      ctx.addIssue({
        code: "custom",
        message: "Set expiry on or before departure.",
      });
    if (
      p.customAgenda.some(
        (a) => !p.destinations.some((d) => d.name === a.destinationName),
      )
    )
      ctx.addIssue({
        code: "custom",
        message: "Assign every day to a selected destination.",
      });
  })
  .transform((p) => ({
    ...p,
    customAgenda: renumber(p.customAgenda),
    totalPrice: sumMoney(p.pricingItems),
    status: "Draft" as const,
  }));

export function sumMoney(items: { amount: number }[]) {
  return (
    items.reduce((sum, item) => sum + Math.round(item.amount * 100), 0) / 100
  );
}
export function renumber(days: Proposal["customAgenda"]) {
  return days.map((d, i) => ({ ...d, day: i + 1 }));
}
export function toggleDays(
  days: Proposal["customAgenda"],
  destination: Destination,
  remove: boolean,
) {
  return renumber(
    remove
      ? days.filter((d) => d.destinationName !== destination.name)
      : [
          ...days,
          ...destination.defaultItinerary.map((d) => ({
            ...d,
            destinationName: destination.name,
          })),
        ],
  );
}
export function publicView(p: Proposal): PublicProposal {
  const {
    id,
    revision,
    clientName,
    consultantEmail,
    startDate,
    endDate,
    passengers,
    totalPrice,
    currency,
    destinations,
    customAgenda,
    pricingItems,
    consultantNotes,
    paymentTerms,
    status,
    clientFeedback,
    createdAt,
    details,
    expiresOn,
  } = p;
  return {
    id,
    revision: revision ?? 0,
    clientName,
    consultantEmail,
    startDate,
    endDate,
    passengers,
    totalPrice,
    currency,
    destinations,
    customAgenda,
    pricingItems,
    consultantNotes,
    paymentTerms,
    status,
    clientFeedback,
    createdAt,
    details,
    expiresOn,
  };
}
export const expired = (p: Pick<Proposal, "expiresOn">) =>
  !!p.expiresOn && p.expiresOn < new Date().toISOString().slice(0, 10);
export function canRespond(p: PublicProposal) {
  return p.status === "Sent" && !expired(p);
}
export function canEdit(p: Proposal) {
  return ["Draft", "Changes Requested"].includes(p.status);
}
export function canPublish(p: Proposal) {
  return (
    ["Draft", "Sent"].includes(p.status) &&
    !expired(p) &&
    p.totalPrice > 0 &&
    p.customAgenda.length > 0
  );
}
export const paymentSchema = z.object({
  amount: money.positive(),
  reference: label,
  date: z.iso
    .date()
    .refine((date) => date <= new Date().toISOString().slice(0, 10)),
});
export function addPayment(p: Proposal, input: unknown, recordedBy: string) {
  const result = paymentSchema.safeParse(input);
  if (!result.success || !p.booking || p.status !== "Approved") return;
  const entry = { ...result.data, recordedBy };
  if (
    p.booking.payments.some(
      (item) => item.reference.toLowerCase() === entry.reference.toLowerCase(),
    )
  )
    return;
  const payments = [...p.booking.payments, entry];
  if (sumMoney(payments) > p.totalPrice) return;
  return { ...p.booking, payments };
}
