import { appOrigin,userClient } from "@/lib/store";

export async function GET(request: Request) {
  const code=new URL(request.url).searchParams.get("code");
  if (code && code.length<1024) {
    try {
      const {error}=await (await userClient(true)).auth.exchangeCodeForSession(code);
      if (!error) return Response.redirect(appOrigin+"/admin",303);
    } catch { /* The login screen allows a new link. */ }
  }
  return Response.redirect(appOrigin+"/login?error=1",303);
}
