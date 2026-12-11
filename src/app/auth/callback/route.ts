import { consumeAuthLocale } from "@/lib/i18n/server";
import { pathFor } from "@/lib/i18n/locale";
import { appOrigin, staff, userClient } from "@/lib/store";
import { salesWrite } from "@/lib/sales/store";

export async function GET(request: Request) {
  const locale=await consumeAuthLocale();
  const params=new URL(request.url).searchParams;
  const code=params.get("code");
  if (code && code.length<1024) {
    try {
      const client=await userClient(true);
      const {error}=await client.auth.exchangeCodeForSession(code);
      if (!error) {
        const member=await staff();
        if(member) {
          try {await salesWrite("staff_login");} catch(error) {
            // Existing sessions continue during the additive schema rollout.
            if(!(error && typeof error==="object" && "code" in error && error.code==="PGRST202"))throw error;
          }
          return Response.redirect(appOrigin+pathFor(locale,params.get("recovery")==="1"?"/admin/account":"/admin"),303);
        }
        await client.auth.signOut({scope:"local"});
      }
    } catch { /* The login screen allows a new link. */ }
  }
  return Response.redirect(appOrigin+pathFor(locale,"/login?error=1"),303);
}
