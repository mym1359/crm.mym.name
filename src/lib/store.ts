import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { type Locale } from "@/lib/i18n/locale";
import { translate } from "@/lib/i18n/messages";
import type { Role, Settings, Prompt } from "@/lib/domain";

export const demoMode = process.env.MYM_CRM_DEMO === "true" && !process.env.VERCEL && process.env.NODE_ENV !== "production";
export const portalOrigin = "https://www.mym.name";
export const appOrigin = process.env.CRM_ORIGIN ?? "https://crm.mym.name";

export class Failure extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function failure(error: unknown,locale:Locale="fa") {
  const reply=(status:number,key:string)=>Response.json({error:translate(locale,key)},{status});
  if (error instanceof Failure) return reply(error.status,error.message);
  const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
  if (code === "42501") return reply(403,"دسترسی لازم را ندارید.");
  if (code === "40001") return reply(409,"این رکورد تغییر کرده است. صفحه را تازه‌سازی کنید.");
  if (code === "P0002") return reply(404,"رکورد یا حساب تأییدشده پیدا نشد.");
  if (code.startsWith("22") || code.startsWith("23")) return reply(400,"مقادیر فرم معتبر نیستند.");
  console.error("MYM CRM request failed", code || (error instanceof Error ? error.name : "UnknownError"));
  return reply(500,"انجام عملیات ممکن نشد. دوباره تلاش کنید.");
}

export async function jsonBody(request: Request, max = 800_000): Promise<unknown> {
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > max) throw new Failure(413, "حجم درخواست بیش از حد مجاز است.");
  if (!request.body) throw new Failure(400, "بدنهٔ درخواست لازم است.");
  const parts: Uint8Array[] = [];
  let size = 0;
  const reader = request.body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        await reader.cancel();
        throw new Failure(413, "حجم درخواست بیش از حد مجاز است.");
      }
      parts.push(value);
    }
    return JSON.parse(Buffer.concat(parts).toString("utf8"));
  } catch (error) {
    if (error instanceof Failure) throw error;
    throw new Failure(400, "درخواست معتبر نیست.");
  } finally { reader.releaseLock(); }
}

export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const incoming = new URL(request.url).origin;
  if (origin && origin !== appOrigin && !(demoMode && (origin === incoming || request.headers.get("sec-fetch-site") === "same-origin"))) {
    throw new Failure(403, "این مبدأ مجاز نیست.");
  }
}

function keys() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Failure(503,"اتصال Supabase تنظیم نشده است.");
  return { url,key };
}

export function anonymousClient() {
  const { url,key } = keys();
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
}

export async function userClient(mutable = false) {
  const jar = await cookies();
  const { url,key } = keys();
  return createServerClient(url,key,{
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (all) => {
        if (mutable) for (const {name,value,options} of all) {
          jar.set(name,value,{...options,httpOnly:true,sameSite:"lax",secure:appOrigin.startsWith("https:")});
        }
      },
    },
  });
}

async function call<T>(rpc: "read" | "write" | "engine", action: string, args: object = {}): Promise<T> {
  if (demoMode) {
    return (await import("@/lib/demo-store")).demoCall<T>(rpc,action,args);
  }
  if (rpc === "engine") {
    const secret = process.env.CRM_ENGINE_SECRET;
    if (!secret) throw new Failure(503,"اتصال داخلی CRM تنظیم نشده است.");
    const client=anonymousClient();
    const {data,error}=await client.rpc("mym_crm_engine_gateway",{p_key:secret,p_action:action,p_args:args});
    if (error) throw error;
    return data as T;
  }
  const client=await userClient(true);
  const {data,error}=await client.rpc("mym_crm_" + rpc, {
    [rpc === "read" ? "p_section" : "p_action"]:action, p_args:args,
  });
  if (error) throw error;
  return data as T;
}

export const read = <T>(section: string, args?: object) => call<T>("read",section,args);
export const write = <T>(action: string, args?: object) => call<T>("write",action,args);
export const engine = <T>(action: string, args?: object) => call<T>("engine",action,args);
export const engineSettings = () => engine<Settings & { prompt: Prompt }>("settings");

export async function staff() {
  if (demoMode) return { role:"owner" as Role, email:"owner@example.test" };
  const client = await userClient(true);
  const { data } = await client.auth.getUser();
  if (!data.user) return null;
  const { role } = await read<{ role: Role | null }>("access");
  return role ? { role, email: data.user.email || "" } : null;
}

export async function mayAccess(roles?: Role[]) {
  const user = await staff();
  if (!user) throw new Failure(401,"با حساب مجاز وارد شوید.");
  if (roles && !roles.includes(user.role)) throw new Failure(403,"دسترسی لازم را ندارید.");
  return user;
}
