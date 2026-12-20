import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { getProposals, saveProposal } from "@/lib/store";
import { quoteSchema } from "@/lib/proposals";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const auth = await requireStaff(request);
  if ("response" in auth) return auth.response;
  return NextResponse.json(await getProposals());
}

export async function POST(request: NextRequest) {
  const auth = await requireStaff(request);
  if ("response" in auth) return auth.response;
  const parsed = quoteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json(
      {
        error: parsed.error.issues
          .map((i) => i.path.join(" ") + " " + i.message)
          .join(". "),
      },
      { status: 400 },
    );
  const proposal = await saveProposal({
    ...parsed.data,
    consultantEmail: auth.user.email,
  });
  return NextResponse.json(proposal, { status: 201 });
}
