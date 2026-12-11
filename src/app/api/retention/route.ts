import { engine, demoMode } from "@/lib/store";
import { matchesSecret } from "@/lib/telegram";

export async function GET(request: Request) {
  if (demoMode || !matchesSecret(request.headers.get("authorization")?.replace(/^Bearer /,"") || "",process.env.CRON_SECRET)) {
    return new Response(null,{status:401});
  }
  await engine("retention");
  return Response.json({ok:true});
}
