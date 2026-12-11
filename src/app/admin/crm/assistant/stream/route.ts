import { localeHeader, localeOf } from "@/lib/i18n/locale";
import { translate } from "@/lib/i18n/messages";
import { z } from "zod";
import { generate, planReads, type ModelMessage, type ReadTool } from "@/lib/models";
import { demoMode, failure, Failure, jsonBody, mayAccess, read, sameOrigin } from "@/lib/store";
import { aiConfig, aiInstructions } from "@/lib/sales/ai";
import { salesRead, saveInsight } from "@/lib/sales/store";
import type { Lead } from "@/lib/domain";
import type { Activity, Board, Report } from "@/lib/sales/types";

export const maxDuration=60;
const lookup=z.object({q:z.string().max(120).optional()}).strict();
const states=z.enum(["pending","overdue","done"]);
const kinds=z.enum(["call","meeting","note","task","stage_change"]);
const activities=z.object({state:states.optional(),type:kinds.optional()}).strict();
const tool=(name:string,description:string,properties:object = {}):ReadTool=>({type:"function",function:{name,description,parameters:{type:"object",properties,additionalProperties:false}}});
const tools=[
  tool("query_leads","جست‌وجوی درخواست‌های مشاوره",{q:{type:"string",maxLength:120}}),
  tool("query_deals","جست‌وجوی معاملات و مرحله‌ها",{q:{type:"string",maxLength:120}}),
  tool("query_activities","جست‌وجوی فعالیت‌ها و وظایف",{state:{type:"string",enum:states.options},type:{type:"string",enum:kinds.options}}),
  tool("crm_stats","آمار تجمیعی قیف فروش، منابع و ارزش معاملات"),
];
async function lookupTool(name:string,args:unknown) {
  switch(name) {
    case "query_leads":return (await read<Lead[]>("leads",lookup.parse(args))).slice(0,12).map(l=>({subject:l.subject,source:l.source,stage:l.stage,followUp:l.follow_up}));
    case "query_deals":return (await salesRead<Board>("deals",lookup.parse(args))).rows.slice(0,12).map(d=>({title:d.title,stage:d.stage_key,amount:d.amount_toman,stageSince:d.stage_entered_at}));
    case "query_activities":return (await salesRead<Activity[]>("activities",activities.parse(args))).slice(0,12).map(a=>({type:a.type,title:a.title,due:a.due_at,done:a.done_at}));
    case "crm_stats":z.object({}).strict().parse(args);return salesRead<Report>("report");
    default:throw new Error("UnknownCrmTool");
  }
}

export async function POST(request:Request) {
  const locale=localeOf(request.headers.get(localeHeader));
  const t=(message:string,...values:number[])=>translate(locale,message,...values);
  try {
    sameOrigin(request);
    await mayAccess(["owner","admin"]);
    const parsed=z.object({question:z.string().trim().min(2).max(1600),history:z.array(z.object({role:z.enum(["user","assistant"]),content:z.string().max(2500)})).max(6).optional()}).safeParse(await jsonBody(request,24000));
    if(!parsed.success)throw new Failure(400,"پرسش معتبر نیست.");
    const {question,history}=parsed.data;
    const config=await aiConfig();
    const signal=AbortSignal.any([request.signal,AbortSignal.timeout(53_000)]);
    const messages:ModelMessage[]=[{role:"system",content:t("برای پاسخ به پرسش تازهٔ مدیر CRM فقط ابزارهای خواندنی مرتبط را انتخاب کن. q را کوتاه و بدون نشانی تماس بگذار.")},...(history||[]),{role:"user",content:question}];
    const calls=demoMode?[{function:{name:"crm_stats",arguments:"{}"}}]:await planReads(messages,config,tools.map(tool=>({...tool,function:{...tool.function,description:t(tool.function.description)}})),signal);
    const records=await Promise.all(calls.map(async call=>{
      const name=call.function?.name||"";
      try {return {tool:name,result:await lookupTool(name,JSON.parse(call.function?.arguments||"{}"))};}
      catch {return {tool:name,error:t("پرس‌وجو در دسترس نبود")};}
    }));
    if(!records.some(r=>"result" in r))throw new Failure(502,"دادهٔ معتبری برای پاسخ پیدا نشد.");
    await saveInsight("ai_assistant");
    const encoder=new TextEncoder();
    const body=new ReadableStream<Uint8Array>({async start(controller){
      try {
        const report=records[0].result as Report|undefined;
        await generate(aiInstructions(t("فقط بر اساس نتایج ابزارها به سؤال جواب بده. برای شمارش کلی از گزارش استفاده کن. دادهٔ ناکافی را روشن بیان کن."),{question,records},locale),config,
          part=>controller.enqueue(encoder.encode(JSON.stringify({part})+"\n")),
          {allowTools:false,signal,example:t("در داده‌های آزمایشی {0} درخواست و {1} درخواست تبدیل‌شده ثبت شده است. جزئیات را در بخش گزارش‌ها می‌بینید.",report?.leads||0,report?.converted||0)});
      } catch {
        if(!request.signal.aborted)controller.enqueue(encoder.encode(JSON.stringify({error:t("پاسخ مدل کامل نشد. دوباره تلاش کنید.")})+"\n"));
      } finally {controller.close();}
    }});
    return new Response(body,{headers:{"Content-Type":"application/x-ndjson; charset=utf-8","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
  } catch(error) {return failure(error,locale);}
}
