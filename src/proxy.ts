import { NextResponse, type NextRequest } from "next/server";
import { engineSettings } from "@/lib/store";
import { widgetSchema } from "@/lib/domain";
import { localeHeader } from "@/lib/i18n/locale";

export async function proxy(request: NextRequest) {
  const url=request.nextUrl.clone();
  const english=url.pathname==="/en"||url.pathname.startsWith("/en/");
  const path=english?url.pathname.slice(3)||"/":url.pathname;
  const headers=new Headers(request.headers);
  headers.set(localeHeader,english?"en":"fa");
  url.pathname=path;
  const localized=english&&/^(?:\/$|\/(?:admin|login|consultant|proposal|contract|widget)(?:\/|$)|\/api\/(?:admin|chat|knowledge)$)/.test(path);
  const response=localized?NextResponse.rewrite(url,{request:{headers}}):NextResponse.next({request:{headers}});
  if(path==="/widget"){
    const origins=await engineSettings().then(({widget})=>{
      const parsed=widgetSchema.safeParse(widget);
      return parsed.success?parsed.data.origins:[];
    }).catch(()=>[]);
    response.headers.set("Content-Security-Policy",`frame-ancestors 'self' ${origins.join(" ")}`);
    response.headers.set("Cache-Control","private, no-store");
  }
  return response;
}
export const config={matcher:[
  "/en", "/en/:path*", "/", "/admin/:path*", "/login", "/consultant", "/proposal/:path*", "/contract/:path*", "/widget",
  "/api/:path*", "/auth/:path*",
]};
