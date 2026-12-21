import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import {
  getProposal,
  saveProposal,
  revise,
  deleteProposal,
  history,
} from "@/lib/store";
import { canEdit, canPublish, quoteSchema, addPayment } from "@/lib/proposals";

type Context = { params: Promise<{ id: string }> };
const fail = (error: string, status = 409) =>
  NextResponse.json({ error }, { status });
async function manage(request: NextRequest, { params }: Context) {
  const auth = await requireStaff(request);
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const p = await getProposal(id);
  if (!p) return fail("Proposal not found.", 404);
  if (request.method === "GET")
    return NextResponse.json(
      request.nextUrl.searchParams.has("history") ? await history(id) : p,
      { headers: { "Cache-Control": "private, no-store" } },
    );
  const body = await request.json().catch(() => null);
  const conflict = "The proposal has changed. Refresh and try again.";
  if (body?.revision !== (p.revision ?? 0)) return fail(conflict);
  if (request.method === "DELETE") {
    return (await deleteProposal(id, body.revision))
      ? new NextResponse(null, { status: 204 })
      : fail("Only current drafts can be deleted.");
  }
  if (request.method === "POST") {
    const {
      id: oldId,
      createdAt,
      booking,
      clientFeedback,
      expiresOn,
      ...copy
    } = p;
    return NextResponse.json(
      await saveProposal({
        ...copy,
        consultantEmail: auth.user.email,
        status: "Draft",
      }),
      { status: 201 },
    );
  }
  async function commit(changes: Partial<NonNullable<typeof p>>) {
    const updated = await revise(p!, changes);
    return updated ? NextResponse.json(updated) : fail(conflict);
  }
  if (request.method === "PUT") {
    if (!canEdit(p))
      return fail("Duplicate this proposal to make a new draft.");
    const parsed = quoteSchema.safeParse(body);
    if (!parsed.success)
      return fail(
        parsed.error.issues
          .map((i) => i.path.join(" ") + " " + i.message)
          .join(". "),
        400,
      );
    if((p.status==="Changes Requested"||p.revision)&&parsed.data.clientEmail!==p.clientEmail.toLowerCase()){
      const versions=await history(id);
      if(p.status!=="Draft" ||versions.some(row=>row.data.status!=="Draft"))return fail("Duplicate a previously shared proposal before changing its recipient.");
    }
    return commit({
      ...parsed.data,
      expiresOn: parsed.data.expiresOn,
      supplierCost: parsed.data.supplierCost,
      budget: parsed.data.budget,
    });
  }
  if (body.action === "publish" && canPublish(p))
    return commit({ status: "Sent", clientFeedback: undefined });
  if (body.action === "withdraw" && p.status === "Sent")
    return commit({ status: "Draft" });
  if (body.action === "book" && p.status === "Approved" && !p.booking)
    return commit({
      booking: { createdAt: new Date().toISOString(), payments: [] },
    });
  if (body.action === "payment") {
    const booking = addPayment(p, body.payment, auth.user.email);
    return booking
      ? commit({ booking })
      : fail(
          "Check the date, unique reference and amount against the outstanding balance.",
          400,
        );
  }
  return fail("Check the proposal status, expiry date, itinerary and price.");
}
export {
  manage as GET,
  manage as PUT,
  manage as DELETE,
  manage as POST,
  manage as PATCH,
};
