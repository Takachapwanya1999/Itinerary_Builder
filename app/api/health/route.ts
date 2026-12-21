import {checkDatabase} from "@/lib/store";
export const dynamic="force-dynamic";
export async function GET(){
  try{
    await checkDatabase();
    return Response.json({status:"ok"},{headers:{"Cache-Control":"no-store"}});
  }catch{
    console.error("Database readiness check failed");
    return Response.json({status:"unavailable"},{status:503});
  }
}