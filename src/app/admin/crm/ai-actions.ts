"use server";

import { z } from "zod";
import { Failure, mayAccess, read } from "@/lib/store";
import { structured, blogCatalog } from "@/lib/sales/ai";
import { docsRead, salesRead, saveInsight } from "@/lib/sales/store";
import { result, type Result } from "@/lib/sales/result";
import { text, uuid } from "@/lib/sales/schemas";
import type { Campaign, Contact360, Deal, SalesDocument } from "@/lib/sales/types";
import type { LeadDetail } from "@/lib/domain";

const scoreSchema=z.object({score:z.number().int().min(0).max(100),reason:text(600,2)});
const summarySchema=z.object({summary:z.array(text(650,2)).min(3).max(5)});
const quickSchema=z.object({text:text(1200,2)});
const campaignSchema=z.object({subject:text(160,2),body:text(2500,2).refine(body=>body.trim().split(/\s+/u).length<=120)});
const contentSchema=z.object({index:z.number().int().min(0).max(29),message:text(750,2)});
const contractText=z.object({text:text(32000,10)});
const input=z.object({action:z.enum(["ai_score","ai_summary","ai_next_action","ai_content","ai_campaign","ai_contract","ai_followup"]),
  id:uuid, campaignId:uuid.optional(), draft:text(32000).optional()});
export async function runSalesAI(values: unknown): Promise<Result> {
  return result(async ()=>{
    await mayAccess(["owner","admin","operator"]);
    const {action,id,campaignId,draft}=input.parse(values);
    let response: object;
    if(action==="ai_score"||action==="ai_content"){
      const lead=await read<LeadDetail>("lead",{id});
      const context={subject:lead.subject,challenge:lead.body||lead.thread.find(m=>!m.advisor)?.body,stage:lead.stage,source:lead.source,hasCompany:Boolean(lead.company),hasContact:Boolean(lead.contact)};
      if(action==="ai_score")response=await structured("امتیاز آمادگی پیگیری با score عدد صحیح ۰ تا ۱۰۰ و reason دلیل کوتاه فارسی بده. کامل بودن ورودی و وضوح چالش را بسنج.",context,scoreSchema,{score:72,reason:"چالش مشخص است. در تماس بعدی معیار موفقیت و زمان تصمیم‌گیری را روشن کنید."});
      else {
        const posts=blogCatalog();
        if(!posts.length)throw new Failure(503,"برای پیشنهاد محتوا، فهرست مطالب منتشرشدهٔ MYM را در CRM_PUBLISHED_POSTS تنظیم کنید.");
        const chosen=await structured("مطلب مرتبط را با index عددی از فهرست انتخاب کن و message پیام کوتاه پیگیری بنویس. هیچ نشانی در پیام نساز.",{...context,posts:posts.map(({title,summary},index)=>({index,title,summary}))},contentSchema,{index:0,message:"این مطلب را برای مرور پیش از جلسه پیشنهاد می‌کنیم."});
        const post=posts[chosen.index];
        if(!post)throw new Failure(502,"مدل مطلب معتبری انتخاب نکرد.");
        response={text:chosen.message+"\n"+post.title+"\n"+post.url};
      }
    } else if(action==="ai_summary"){
      const contact=await salesRead<Contact360>("contact",{id});
      if(!contact.conversations.length) throw new Failure(422,"برای این مخاطب گفتگوی ثبت‌شده‌ای وجود ندارد.");
      response=await structured("summary آرایهٔ ۳ تا ۵ جملهٔ کوتاه فارسی از نیازها، دغدغه‌ها و نشانه‌های آمادگی تصمیم‌گیری بده.",
        contact.conversations.slice(0,4).map(chat=>chat.messages.slice(-30).map(m=>({role:m.role,content:m.content.slice(0,900)}))),
        summarySchema,{summary:["موضوع گفتگو سامان‌دهی پاسخ‌گویی است.","تیم می‌خواهد با نمونهٔ کوچک شروع کند.","معیار موفقیت در جلسهٔ بعد باید روشن شود."]});
    } else if(action==="ai_next_action"){
      const deal=await salesRead<Deal>("deal",{id});
      response=await structured("با توجه به توقف در مرحله و فعالیت‌ها، یک اقدام مشخص و قابل پیگیری بده. کلید text.",{title:deal.title,stage:deal.stage_key,since:deal.stage_entered_at,amount:deal.amount_toman,recent:deal.recent?.map(a=>({type:a.type,title:a.title,body:a.body.slice(0,350)}))},quickSchema,{text:"برای مرور دامنهٔ همکاری و توافق روی معیار موفقیت، یک جلسهٔ کوتاه هماهنگ کنید."});
    } else if(action==="ai_campaign"){
      if(!campaignId)throw new Failure(400,"کمپین مشخص نشده است.");
      const campaign=await docsRead<Campaign>("campaign",{id:campaignId});
      const email=campaign.emails?.find(e=>e.id===id);
      if(!email||!["pending","drafted","failed"].includes(email.status))throw new Failure(409,"این گیرنده آمادهٔ تولید پیش‌نویس نیست.");
      response=await structured("یک ایمیل فارسی شخصی‌سازی‌شده با subject و body بده. بدنه حداکثر ۱۲۰ کلمه با دعوت مؤدبانه به جلسهٔ رایگان، بدون تبلیغ یا ادعای ساختگی.",{name:email.to_name,goal:campaign.goal,context:email.context},campaignSchema,{subject:"پیگیری گفتگو با MYM",body:`${email.to_name} عزیز، اگر موضوع ${String(email.context.subject||"همکاری")} همچنان در برنامهٔ شماست، می‌توانیم در یک جلسهٔ کوتاه رایگان اولویت‌ها را مرور کنیم. اگر مایلید، زمان مناسب را بفرمایید.`});
    } else {
      const doc=await docsRead<SalesDocument>("document",{id});
      if(doc.kind!=="contract")throw new Failure(400,"این عملیات برای قرارداد است.");
      if(action==="ai_followup"){
        if (!["sent","viewed"].includes(doc.status) || !doc.sent_at) throw new Failure(409,"قرارداد در انتظار تأیید نیست.");
        const days=Math.max(0,Math.floor((Date.now()-Date.parse(doc.sent_at))/86400000));
        response=await structured("یک پیام فارسی کوتاه و مؤدبانه در text برای پیگیری قرارداد بنویس. به مدت انتظار اشاره کن و نشانی نساز.",{title:doc.title,days},quickSchema,{text:`سلام، ${days} روز از ارسال قرارداد گذشته است. اگر دربارهٔ متن پرسشی دارید، خوشحال می‌شویم آن را مرور کنیم.`});
      } else {
        if(doc.status==="accepted")throw new Failure(409,"قرارداد تأییدشده قفل است.");
        const contact=doc.contact_id ? await salesRead<Contact360>("contact",{id:doc.contact_id}) : null;
        response=await structured("مواد Markdown قرارداد را در text برای موضوع همکاری و شناخت مشتری بازنویسی کن. عنوان‌ها و ساختار مواد و مفاد حقوقی را حفظ کن. عدد، زمان یا تعهد تازه نساز.",{title:doc.title,subject:"subject" in doc.body?doc.body.subject:doc.title,clauses:draft,summary:contact?.ai_summary,challenge:contact?.timeline.find(a=>a.title==="چالش اولیهٔ درخواست")?.body?.slice(0,1200)},contractText,{text:draft||"## موضوع همکاری\nجزئیات توافق در دامنهٔ خدمات ثبت می‌شود."});
      }
    }
    await saveInsight(action,{id,...response});
    return response;
  });
}
