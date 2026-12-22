import { NextRequest, NextResponse } from "next/server";
import { getProposal } from "@/lib/store";
import { requireStaff } from "@/lib/auth";
import { travelPdf } from "@/lib/pdf";
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const invoice = request.nextUrl.searchParams.has("invoice");
  const p = await getProposal(id);
  if (
    !p ||
    (invoice && !p.booking) ||
    ((invoice || p.status === "Draft") &&
      "response" in (await requireStaff(request)))
  )
    return new NextResponse(null, { status: 404 });
  return new NextResponse(new Uint8Array(await travelPdf(p, invoice)), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition":
        'attachment; filename="ChapTech-' +
        (invoice ? "invoice" : "proposal") +
        '.pdf"',
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
