import "server-only";
import { direction, type Locale } from "@/lib/i18n/locale";
import { translate } from "@/lib/i18n/messages";
import { z } from "zod";
import { demoMode, Failure } from "@/lib/store";
import { delivery } from "./store";

const maxPdfBytes=2_900_000;
const email=z.email().max(254);
type Attachment={filename:string;content:string};
type Message={locale?:Locale;to:string[];subject:string;text:string;url?:string;attachment?:Attachment;bcc?:string[]};
const escape=(text:string)=>text.replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]||char));

export function mailAvailable() {
  return demoMode || Boolean(process.env.RESEND_API_KEY&&process.env.RESEND_FROM);
}
export function notifyEmail() {
  return email.safeParse(process.env.CRM_NOTIFY_EMAIL).data;
}

export async function pdfAttachment(pdf:FormDataEntryValue|null,number:string):Promise<Attachment> {
  if(!(pdf instanceof File)||pdf.size<100||pdf.size>=maxPdfBytes||pdf.type!=="application/pdf")throw new Failure(400,"فایل PDF معتبر با حجم کمتر از ۲٫۹ مگابایت لازم است.");
  const bytes=Buffer.from(await pdf.arrayBuffer());
  if(!bytes.subarray(0,8).toString().startsWith("%PDF-1.")||!bytes.subarray(-128).includes(Buffer.from("%%EOF")))throw new Failure(400,"ساختار فایل PDF معتبر نیست.");
  // The viewer emits image-only pages. Reject interactive objects, embedded
  // files and actions before relaying a public form's attachment.
  const source=bytes.toString("latin1");
  if(/\/(?:JavaScript|JS|Launch|EmbeddedFiles?|RichMedia|OpenAction|AA|AcroForm|XFA|SubmitForm|URI|ObjStm)\b/.test(source.replace(/\/OpenAction\s+\[\s*\d+\s+0\s+R\s+\/FitH\s+(?:null|[\d.]+)\s*\]/g,"")))
    throw new Failure(400,"پیوست باید از نمایشگر سند ساخته شده باشد.");
  return {filename:number.replace(/[^A-Z0-9-]/g,"")+".pdf",content:bytes.toString("base64")};
}

export async function deliver(key:string,message:Message,campaignRevision?:number) {
  if(!mailAvailable())throw new Failure(503,"ارسال ایمیل تنظیم نشده است. کلید Resend و فرستنده را تنظیم کنید یا لینک سند را دستی به اشتراک بگذارید.");
  const locale=message.locale??"fa";
  const to=z.array(email).min(1).max(2).parse(message.to);
  const bcc=message.bcc?.filter(address=>!to.includes(address));
  const claim=await delivery<{lease?:string;sent?:boolean}>("claim",{key,revision:campaignRevision});
  if(claim.sent)return;
  if(!claim.lease)throw new Failure(409,"ارسال این پیام در حال انجام است.");
  const settings={key,lease:claim.lease};
  try {
    if(!demoMode){
      const response=await fetch("https://api.resend.com/emails",{
        method:"POST",cache:"no-store",signal:AbortSignal.timeout(20_000),
        headers:{Authorization:"Bearer "+process.env.RESEND_API_KEY,"Content-Type":"application/json","Idempotency-Key":key},
        body:JSON.stringify({from:process.env.RESEND_FROM,to,bcc,subject:message.subject.replace(/[\r\n]/g," ").slice(0,200),
          text:message.text+(message.url?"\n\n"+message.url:""),
          html:`<!doctype html><html lang="${locale}" dir="${direction(locale)}"><body style="margin:0;background:#f6f9fc;font-family:Tahoma,Arial,sans-serif;color:#10212e"><main style="width:92%;max-width:620px;margin:24px auto;background:#fff;border:1px solid #cedce2"><header style="padding:18px 24px;color:#fff;background:#0f3d63;border-bottom:3px solid #b5853a"><b>MYM</b></header><section style="padding:24px;line-height:1.9"><p>${escape(message.text).replace(/\n/g,"<br>")}</p>${message.url?`<p><a style="color:#0f3d63" href="${escape(message.url)}">${translate(locale,"مشاهدهٔ سند")}</a></p>`:""}</section></main></body></html>`,
          attachments:message.attachment?[message.attachment]:undefined}),
      });
      if(!response.ok)throw new Failure(502,"سرویس ارسال ایمیل پیام را نپذیرفت. تنظیمات فرستنده و وضعیت سرویس را بررسی کنید.");
    }
  } catch(error) {
    await delivery("release",settings).catch(()=>{});
    throw error;
  }
  await delivery("finish",settings);
}
