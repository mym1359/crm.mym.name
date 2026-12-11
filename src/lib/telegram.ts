import "server-only";
import { timingSafeEqual } from "node:crypto";
import { appOrigin, demoMode, engine, Failure } from "@/lib/store";

export function matchesSecret(actual: string, expected: string | undefined) {
  if (!expected) return false;
  const left=Buffer.from(actual);
  const right=Buffer.from(expected);
  return left.length===right.length && timingSafeEqual(left,right);
}

export async function telegram(method: string, body: object) {
  if (demoMode) throw new Failure(503,"اتصال زندهٔ تلگرام در پیش‌نمایش غیرفعال است.");
  const token=process.env.CRM_TELEGRAM_BOT_TOKEN;
  if (!token || !/^\d+:[A-Za-z0-9_-]+$/.test(token)) throw new Failure(503,"توکن بات CRM در محیط اجرا تنظیم نشده است.");
  const response=await fetch(`https://api.telegram.org/bot${token}/${method}`,{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),
    signal:AbortSignal.timeout(9000),cache:"no-store",
  });
  const result=await response.json() as { ok:boolean; result?:unknown };
  if (!response.ok || !result.ok) throw new Failure(502,"تلگرام عملیات را تأیید نکرد.");
  return result.result;
}

export const sendTelegram = (id: string, content: string, extra?: object) =>
  telegram("sendMessage",{chat_id:id,text:content.slice(0,4000),...extra});

export async function configureTelegram() {
  const secret=process.env.CRM_TELEGRAM_WEBHOOK_SECRET;
  if (!secret || !/^[a-zA-Z0-9_-]{20,256}$/.test(secret)) throw new Failure(503,"کلید وب‌هوک تلگرام تنظیم نشده است.");
  return telegram("setWebhook",{url:appOrigin+"/api/telegram/webhook",secret_token:secret,allowed_updates:["message","callback_query"]});
}

export async function broadcastTelegram(message: string) {
  if (demoMode) throw new Failure(503,"اتصال زندهٔ تلگرام در پیش‌نمایش غیرفعال است.");
  const recipients=await engine<string[]>("telegram_recipients");
  let sent=0;
  let failed=0;
  // Batches are limited to keep an administrator request within the function's time budget.
  for (let i=0;i<recipients.length;i+=8) {
    const results=await Promise.allSettled(recipients.slice(i,i+8).map((id)=>sendTelegram(id,message)));
    sent+=results.filter(({status})=>status==="fulfilled").length;
    failed+=results.filter(({status})=>status==="rejected").length;
    if (i+8<recipients.length) await new Promise((resolve)=>setTimeout(resolve,330));
  }
  return { sent,failed };
}
