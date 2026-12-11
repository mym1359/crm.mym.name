import { z } from "zod";
import { chatIdentity, runTurn } from "@/lib/chat";
import { portalURL,leadSchema } from "@/lib/domain";
import { demoMode,engine,engineSettings,Failure,failure,jsonBody } from "@/lib/store";
import { matchesSecret, sendTelegram, telegram } from "@/lib/telegram";

export const maxDuration=60;
const idSchema=z.number().int().positive();
const chat=z.object({id:idSchema,type:z.literal("private")});
const message=z.object({chat,text:z.string().max(4096).optional(),from:z.object({
  first_name:z.string().max(120),username:z.string().max(64).optional(),
}).optional()});
const telegramUpdate=z.object({
  update_id:z.number().int().nonnegative(),
  message:message.optional(),
  callback_query:z.object({id:z.string(),message:message.optional(),data:z.string().max(64).optional()}).optional(),
});

export async function POST(request: Request) {
  try {
    if (demoMode || !matchesSecret(request.headers.get("x-telegram-bot-api-secret-token") || "",process.env.CRM_TELEGRAM_WEBHOOK_SECRET))
      throw new Failure(401,"وب‌هوک تأیید نشد.");
    const incoming=telegramUpdate.safeParse(await jsonBody(request,60_000));
    if (!incoming.success) return Response.json({ok:true});
    const {update_id,message:posted,callback_query:callback}=incoming.data;
    const item=posted ?? callback?.message;
    if (!item) return Response.json({ok:true});
    const claim=await engine<true|"done"|"processing">("telegram_claim",{update_id});
    if (claim==="done") return Response.json({ok:true});
    if (claim!==true) return new Response(null,{status:503});
    const chatId=String(item.chat.id);
    const key={channel:"telegram" as const,identity:chatIdentity(chatId,"telegram")};
    const settings=(await engineSettings()).telegram;
    const quick={reply_markup:{inline_keyboard:settings.questions.map((question,index)=>[{text:question,callback_data:"q:"+index}])}};
    const callbackIndex=callback?.data?.match(/^q:(\d)$/)?.[1];
    if (callback) await telegram("answerCallbackQuery",{callback_query_id:callback.id}).catch(()=>{});
    const raw=callbackIndex!==undefined?settings.questions[Number(callbackIndex)]:(posted?.text?.trim() || "");
    await engine("telegram_subscribe",{...key,chat_id:chatId});
    if (/^\/(?:start|help)(?:\s|$)/.test(raw)) {
      await sendTelegram(chatId,settings.greeting+"\n\n/consult برای ثبت درخواست، /reset برای گفتگوی جدید، /subscribe و /unsubscribe برای اعلان‌ها.",quick);
    } else if (raw==="/reset") {
      await engine("session",key);
      await sendTelegram(chatId,"گفتگوی تازه شروع شد. "+settings.greeting,quick);
    } else if (raw==="/subscribe" || raw==="/unsubscribe") {
      await engine("telegram_subscribe",{...key,chat_id:chatId,opted_in:raw==="/subscribe"});
      await sendTelegram(chatId,raw==="/subscribe"?"عضویت در اطلاع‌رسانی تلگرام فعال شد.":"عضویت در اطلاع‌رسانی تلگرام لغو شد.");
    } else if (raw?.startsWith("/consult")) {
      const [name,subject,body]=raw.slice(8).split("|").map((value)=>value.trim());
      const lead=leadSchema.safeParse({name,subject,body,contact:item.from?.username ? "@"+item.from.username : "تلگرام (گفتگو)"});
      if (lead.success) {
        const id=await engine<string|null>("telegram_current",key);
        await engine("lead",{...key,id,...lead.data});
        await sendTelegram(chatId,"درخواست شما ثبت شد. مشاور از همین گفتگو می‌تواند پیگیری کند.");
      } else {
        await sendTelegram(chatId,"برای ثبت درخواست، با این قالب پیام بدهید. اطلاعات محرمانه وارد نکنید.\n/consult نام | موضوع | توضیح کوتاه\n\nپنل مشتری: "+portalURL);
      }
    } else if (raw) {
      const id=await engine<string|null>("telegram_current",key);
      let reply="";
      let follow=false;
      let sources:string[]=[];
      await runTurn({...key,id,message:raw.slice(0,3000),signal:request.signal},(event)=>{
        if (event.type==="delta") reply+=event.text;
        if (event.type==="error") reply=event.message;
        if (event.type==="done") {
          follow=event.consult;
          if (!reply && event.status!=="open") reply="پیام شما برای پیگیری مشاور ثبت شد.";
          sources=event.sources.map((s)=>s.title+(s.source_url?" · "+s.source_url:""));
        }
      });
      await sendTelegram(chatId,[
        reply||"برای ثبت درخواست می‌توانید از /consult استفاده کنید.",sources.length?"منابع\n"+sources.join("\n"):"",
        follow?"برای ثبت درخواست، /consult یا پنل مشتری را انتخاب کنید.\n"+portalURL:"",
      ].filter(Boolean).join("\n\n"));
    }
    await engine("telegram_done",{update_id});
    return Response.json({ok:true});
  } catch (error) { return failure(error); }
}
