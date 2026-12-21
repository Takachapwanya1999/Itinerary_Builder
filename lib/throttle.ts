import {createHash} from "node:crypto";
import {NextRequest, NextResponse} from "next/server";
import {claimRateSlot} from "@/lib/store";

export async function throttle(request:NextRequest,limit:number){
  const address=request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "local";
  const key=createHash("sha256").update(request.nextUrl.pathname+"|"+address).digest("hex");
  if(!await claimRateSlot(key,limit))return NextResponse.json({error:"Too many attempts from this connection. Try again later."},{status:429,headers:{"Retry-After":"3600"}});
}