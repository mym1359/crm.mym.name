"use server";

import { pathFor } from "@/lib/i18n/locale";
import { translate } from "@/lib/i18n/messages";
import { z } from "zod";
import { appOrigin, Failure } from "@/lib/store";
import { publicDocument } from "@/lib/sales/store";
import { deliver, mailAvailable, notifyEmail, pdfAttachment } from "@/lib/sales/mail";
import { result, type Result } from "@/lib/sales/result";
import { kindSchema, respondSchema } from "@/lib/sales/schemas";

const tokenSchema=z.string().regex(/^[a-f0-9]{64}$/);
export async function markDocumentView(kind:unknown,token:unknown):Promise<Result> {
  return result(async()=>{
    await publicDocument(kindSchema.parse(kind),tokenSchema.parse(token),"view");
    return true;
  });
}

export async function respondDocument(kindValue:unknown,tokenValue:unknown,input:unknown):Promise<Result> {
  return result(async()=>{
    const kind=kindSchema.parse(kindValue);
    const token=tokenSchema.parse(tokenValue);
    const response=respondSchema.parse(input);
    const doc=await publicDocument(kind,token,"respond",response);
    const locale=doc.body.locale??"fa";
    let notice:string|undefined;
    if(kind==="proposal"){
      const team=notifyEmail();
      const email=doc.client_email;
      const to=[...new Set([email,team].filter((a):a is string=>Boolean(a)))];
      if(to.length&&mailAvailable()){
        try {
          await deliver(`proposal_reply:${doc.id}:${doc.revision}`,{locale,to:[to[0]],bcc:to.slice(1),subject:translate(locale,"رسید پاسخ به")+" "+doc.number,
            text:translate(locale,"پاسخ {0} برای پیشنهاد {1} ثبت شد.",doc.responder_name??doc.client_name,doc.number),url:appOrigin+pathFor(locale,`/proposal/${token}`)});
        } catch {notice="پاسخ شما ثبت شد. ایمیل رسید ارسال نشد.";}
      }
    }
    return {doc,notice};
  });
}
export async function sendAcceptedCopy(form:FormData):Promise<Result> {
  return result(async()=>{
    const token=tokenSchema.parse(form.get("token"));
    const doc=await publicDocument("contract",token);
    if(doc.status!=="accepted"||!doc.responded_at)throw new Failure(409,"ابتدا قرارداد را تأیید کنید.");
    if(doc.copy_sent)return true;
    const team=notifyEmail();
    const to=[...new Set([doc.client_email,team].filter((a):a is string=>Boolean(a)))];
    if(!to.length)throw new Failure(503,"ایمیل دریافت‌کننده برای این قرارداد تنظیم نشده است. نسخهٔ PDF را دانلود کنید.");
    const attachment=await pdfAttachment(form.get("pdf"),doc.number);
    const locale=doc.body.locale??"fa";
    await deliver(`contract_copy:${doc.id}:${doc.revision}`,{locale,to:[to[0]],bcc:to.slice(1),subject:translate(locale,"نسخهٔ تأییدشدهٔ")+" "+doc.number,
      text:translate(locale,"قرارداد {0} با نام {1} در زمان {2} ثبت شد. PDF در پیوست است.",doc.number,doc.responder_name??doc.client_name,doc.responded_at),url:appOrigin+pathFor(locale,`/contract/${token}`),attachment});
    return true;
  });
}
