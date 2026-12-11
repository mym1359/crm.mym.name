"use server";

import { requestLocale } from "@/lib/i18n/server";
import { pathFor } from "@/lib/i18n/locale";
import { translate } from "@/lib/i18n/messages";
import { z } from "zod";
import { appOrigin, Failure, mayAccess } from "@/lib/store";
import { deliver, mailAvailable, pdfAttachment } from "@/lib/sales/mail";
import { docsRead, docsWrite, linkToken } from "@/lib/sales/store";
import { result, type Result } from "@/lib/sales/result";
import { uuid } from "@/lib/sales/schemas";
import type { Campaign, SalesDocument } from "@/lib/sales/types";

function link(doc:SalesDocument) {
  return appOrigin+pathFor(doc.snapshot?.body.locale??doc.body.locale??"fa",`/${doc.kind}/${linkToken(doc.kind,doc.id,doc.revision)}`);
}

export async function sendDocument(form:FormData):Promise<Result> {
  return result(async()=>{
    await mayAccess(["owner","admin","operator"]);
    const id=uuid.parse(form.get("id"));
    const revision=z.coerce.number().int().min(1).parse(form.get("revision"));
    const d=await docsRead<SalesDocument>("document",{id});
    if(!["sent","viewed"].includes(d.status)||d.revision!==revision||!d.snapshot)throw new Failure(409,"نسخهٔ قابل ارسال تغییر کرده است.");
    if(!d.snapshot.client_email)throw new Failure(400,"ایمیل گیرنده در نسخهٔ صادرشده ثبت نشده است.");
    const attachment=await pdfAttachment(form.get("pdf"),d.number);
    const locale=d.snapshot.body.locale??"fa";
    await deliver(`${d.kind}_issue:${d.id}:${revision}`,{locale,to:[d.snapshot.client_email],subject:d.snapshot.title,
      text:translate(locale,"{0} عزیز، سند {1} برای بازبینی شما آماده است. نسخهٔ PDF پیوست شده است.",d.snapshot.client_name,d.number),url:link(d),attachment});
    return true;
  });
}

export async function postProposalComment(input:unknown):Promise<Result> {
  return result(async()=>{
    await mayAccess(["owner","admin","operator"]);
    const {id,body}=z.object({id:uuid,body:z.string().trim().min(1).max(4000)}).parse(input);
    const doc=await docsRead<SalesDocument>("document",{id});
    const note=await docsWrite<string>("document_comment",{id,body});
    if(!doc.snapshot?.client_email||!mailAvailable())return {notice:"پاسخ در رشتهٔ سند ثبت شد. ارسال ایمیل برای این سند در دسترس نیست."};
    const locale=doc.snapshot.body.locale??"fa";
    try {await deliver("proposal_comment:"+note,{locale,to:[doc.snapshot.client_email],subject:translate(locale,"پاسخ دربارهٔ")+" "+doc.number,text:body,url:link(doc)});}
    catch {return {notice:"پاسخ در رشتهٔ سند ثبت شد. ارسال ایمیل انجام نشد."};}
    return true;
  });
}

export async function sendCampaignEmail(input:unknown):Promise<Result> {
  return result(async()=>{
    await mayAccess(["owner","admin"]);
    if(!mailAvailable())throw new Failure(503,"ابتدا کلید و فرستندهٔ Resend را تنظیم کنید.");
    const {id,campaignId}=z.object({id:uuid,campaignId:uuid}).parse(input);
    const campaign=await docsRead<Campaign>("campaign",{id:campaignId});
    const item=campaign.emails?.find(row=>row.id===id);
    if(!item||!["ready","failed"].includes(item.status)||!item.subject||!item.body_text)throw new Failure(409,"این ایمیل هنوز برای ارسال تأیید نشده است.");
    try {await deliver("campaign_email:"+id,{locale:await requestLocale(),to:[item.to_email],subject:item.subject,text:item.body_text},item.revision);}
    catch(error) {
      if(item.status==="ready"&&error instanceof Failure&&error.status===502)
        await docsWrite("campaign_failed",{id,error:error.message});
      throw error;
    }
    await docsWrite("campaign_sent",{id});
    return true;
  });
}
