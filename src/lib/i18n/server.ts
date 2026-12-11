import "server-only";
import { cookies, headers } from "next/headers";
import { localeHeader, localeOf, type Locale } from "./locale";

export const requestLocale = async () => localeOf((await headers()).get(localeHeader));


// The callback keeps its existing Supabase allowlisted URL. This short-lived
// cookie carries display language only and does not participate in authentication.
const authLocaleCookie = "mym_crm_auth_locale";
export async function rememberAuthLocale(locale:Locale,secure:boolean) {
  (await cookies()).set(authLocaleCookie,locale,{path:"/auth/callback",httpOnly:true,sameSite:"lax",secure,maxAge:3600});
}
export async function consumeAuthLocale() {
  const jar=await cookies();
  const locale=localeOf(jar.get(authLocaleCookie)?.value);
  if(jar.has(authLocaleCookie))jar.set(authLocaleCookie,"",{path:"/auth/callback",maxAge:0});
  return locale;
}
