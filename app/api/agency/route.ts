import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { record, records } from "@/lib/store";
import { z } from "zod";
const schema = z
  .object({
    kind: z.enum(["Client", "Supplier", "Reminder"]),
    name: z.string().trim().min(1).max(160),
    email: z.union([z.literal(""), z.string().email().max(254)]),
    phone: z.string().max(50),
    message: z.string().max(2000),
    due: z.union([z.literal(""), z.iso.date()]),
  })
  .refine((d) => (d.kind === "Reminder" ? !!d.due : !!d.email));
export async function GET(request: NextRequest) {
  const auth = await requireStaff(request);
  if ("response" in auth) return auth.response;
  return NextResponse.json(
    {
      records: await records(),
      emailReady: Boolean(
        process.env.RESEND_API_KEY &&
        process.env.RESEND_FROM_EMAIL &&
        process.env.NEXT_PUBLIC_SITE_URL,
      ),
      inboxReady: Boolean(
        process.env.CONTACT_EMAIL &&
        process.env.RESEND_API_KEY &&
        process.env.RESEND_FROM_EMAIL,
      ),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
export async function POST(request: NextRequest) {
  const auth = await requireStaff(request);
  if ("response" in auth) return auth.response;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Check name, email or reminder date." },
      { status: 400 },
    );
  const { kind, ...data } = parsed.data;
  await record(kind, data);
  return NextResponse.json({ ok: true }, { status: 201 });
}
