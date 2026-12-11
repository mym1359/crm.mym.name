import { rememberAuthLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n/messages";
import { localeHeader, localeOf } from "@/lib/i18n/locale";
import { salesWrite } from "@/lib/sales/store";
import { z } from "zod";
import { catalog, generate } from "@/lib/models";
import { retrieve, wikiCitation } from "@/lib/knowledge";
import { appOrigin, demoMode, engine, engineSettings, failure, Failure, jsonBody, mayAccess, read, sameOrigin, staff, userClient, write } from "@/lib/store";
import { embeddingSchema, leadSchema, modelSchema, modelSlug, securitySchema, telegramSchema, text, uuid, widgetSchema } from "@/lib/domain";
import { broadcastTelegram, configureTelegram, sendTelegram } from "@/lib/telegram";
import type { Role, Conversation } from "@/lib/domain";

export const maxDuration=60;
const sections=new Set(["dashboard","leads","lead","inbox","conversation","knowledge","document","settings","prompts","feedback","gaps","users","audit"]);
const actionSchemas = {
  new_lead:leadSchema.extend({id:uuid}),
  track:z.object({id:uuid,stage:z.enum(["new","review","proposal","won","closed"]),revision:z.number().int().min(0),next_action:z.string().trim().max(300),follow_up:z.union([z.iso.date(),z.literal("")])}),
  note:z.object({id:uuid,key:uuid,body:text(4000)}),
  portal_reply:z.object({id:uuid,key:uuid,body:text(5000)}),
  portal_status:z.object({id:uuid,status:z.enum(["open","active","closed"])}),
  operator_reply:z.object({id:uuid,key:uuid,body:text(4000)}),
  conversation_status:z.object({id:uuid,status:z.enum(["open","needs_human","human","closed"])}),
  resolve_gap:z.object({id:uuid,resolved:z.boolean()}),
  delete_document:z.object({id:uuid}),
  new_prompt:z.object({content:text(8000,10),persona:text(120,2)}),
  activate_prompt:z.object({id:uuid}),
  member:z.object({email:z.email().max(180),role:z.enum(["admin","editor","operator","viewer","remove"])}),
};

const configByKey = {
  embedding:embeddingSchema,widget:widgetSchema,security:securitySchema,telegram:telegramSchema,
  "model:web":modelSchema,"model:widget":modelSchema,"model:telegram":modelSchema,
};
const toolsRoles:Role[]=["owner","admin","editor"];

function validate<T extends z.ZodType>(schema:T,value: unknown):z.output<T> {
  const checked=schema.safeParse(value);
  if (!checked.success) {
    const issue=checked.error.issues[0];
    throw new Failure(400, issue?.code==="custom" ? issue.message : "مقادیر فرم معتبر نیستند.");
  }
  return checked.data;
}

export async function GET(request: Request) {
  try {
    const query=new URL(request.url).searchParams;
    const section=query.get("section") || "dashboard";
    if (section==="session") return Response.json({ user:await staff(),demo:demoMode });
    await mayAccess();
    if (section==="catalog") return Response.json({data:await catalog()});
    if (section==="integrations") return Response.json({data:{
      demo:demoMode,openRouter:Boolean(process.env.OPENROUTER_API_KEY),telegram:Boolean(process.env.CRM_TELEGRAM_BOT_TOKEN && process.env.CRM_TELEGRAM_WEBHOOK_SECRET),
      embed:{openai:Boolean(process.env.OPENAI_EMBEDDING_API_KEY),cohere:Boolean(process.env.COHERE_API_KEY),google:Boolean(process.env.GOOGLE_EMBEDDING_API_KEY),voyage:Boolean(process.env.VOYAGE_API_KEY)},
    }});
    if (!sections.has(section)) throw new Failure(404,"بخش موردنظر پیدا نشد.");
    const args=Object.fromEntries(["id","q","status","source","stage","offset","channel","before"].flatMap((key)=>{
      const value=query.get(key); return value ? [[key,value.slice(0,160)]] : [];
    }));
    if (args.id) validate(uuid,args.id);
    for (const key of ["offset","before"]) {
      if (args[key] && !/^\d{1,15}$/.test(args[key])) throw new Failure(400,"شمارهٔ صفحه معتبر نیست.");
    }
    const data=await read(section,args);
    if (data===null) throw new Failure(404,"رکورد پیدا نشد.");
    return Response.json({data});
  } catch (error) { return failure(error,localeOf(request.headers.get(localeHeader))); }
}

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const {action,payload}=validate(z.object({action:text(50),payload:z.unknown().optional()}),await jsonBody(request,35_000));
    if (action==="login") {
      if (demoMode) return Response.json({data:true});
      const {email}=validate(z.object({email:z.email().max(180)}),payload);
      const client=await userClient(true);
      await rememberAuthLocale(localeOf(request.headers.get(localeHeader)),appOrigin.startsWith("https:"));
      const {error}=await client.auth.signInWithOtp({email,options:{shouldCreateUser:false,emailRedirectTo:appOrigin+"/auth/callback"}});
      if (error?.status===429) throw new Failure(429,"کمی صبر کنید و دوباره تلاش کنید.");
      return Response.json({data:true});
    }
    if (action==="password_login") {
      if (demoMode) return Response.json({data:true});
      const {email,password}=validate(z.object({email:z.email().max(254),password:z.string().min(1).max(128)}),payload);
      const client=await userClient(true);
      const {error}=await client.auth.signInWithPassword({email,password});
      if(error?.status===429)throw new Failure(429,"کمی صبر کنید و دوباره تلاش کنید.");
      if(error)throw new Failure(401,"ورود با این اطلاعات ممکن نشد.");
      try {
        await mayAccess();
        await salesWrite("staff_login");
      } catch(error) {
        await client.auth.signOut({scope:"local"});
        if(error instanceof Failure&&error.status===401)throw new Failure(401,"ورود با این اطلاعات ممکن نشد.");
        throw error;
      }
      return Response.json({data:true});
    }
    if (action==="password_recovery") {
      if (demoMode) return Response.json({data:true});
      const {email}=validate(z.object({email:z.email().max(254)}),payload);
      const client=await userClient(true);
      await rememberAuthLocale(localeOf(request.headers.get(localeHeader)),appOrigin.startsWith("https:"));
      const {error}=await client.auth.resetPasswordForEmail(email,{redirectTo:appOrigin+"/auth/callback?recovery=1"});
      if(error?.status===429)throw new Failure(429,"کمی صبر کنید و دوباره تلاش کنید.");
      return Response.json({data:true});
    }
    if (action==="password_update") {
      await mayAccess();
      if(demoMode)return Response.json({data:true});
      const {password}=validate(z.object({password:z.string().min(12).max(128)}),payload);
      const client=await userClient(true);
      const {error}=await client.auth.updateUser({password});
      if(error)throw new Failure(400,"رمز تغییر نکرد. دوباره وارد شوید و رمز قوی تازه‌ای انتخاب کنید.");
      await salesWrite("staff_password_update");
      return Response.json({data:true});
    }
    if (action==="logout") {
      if (!demoMode) await (await userClient(true)).auth.signOut({scope:"local"});
      return Response.json({data:true});
    }
    await mayAccess();
    if (action in actionSchemas && Object.hasOwn(actionSchemas,action)) {
      const args=validate(actionSchemas[action as keyof typeof actionSchemas],payload);
      const data=await write(action,args);
      if (action==="operator_reply" && !demoMode) {
        const {id,body}=args as z.infer<typeof actionSchemas.operator_reply>;
        const conversation=await read<Conversation>("conversation",{id});
        if (conversation.channel==="telegram") {
          const chatId=await engine<string|null>("telegram_operator",{id});
          if (chatId) {
            try { await sendTelegram(chatId,body); }
            catch { return Response.json({data,warning:"پاسخ ذخیره شد. تحویل آن در تلگرام تأیید نشد."}); }
          }
        }
      }
      return Response.json({data});
    }
    if (action==="save_setting") {
      const {key,value}=validate(z.object({key:z.enum(["embedding","widget","security","telegram","model:web","model:widget","model:telegram"]),value:z.unknown()}),payload);
      const checked=validate(configByKey[key],value);
      if (key.startsWith("model:")) {
        const config=validate(modelSchema,checked);
        const available=new Set((await catalog()).map(({id})=>id));
        if ([config.model,config.fallback_model,...config.schedule.map(({model})=>model)].filter(Boolean).some((m)=>!available.has(m))) {
          throw new Failure(400,"دست‌کم یک مدل در فهرست فعلی OpenRouter موجود نیست.");
        }
      }
      return Response.json({data:await write(action,{key,value:checked})});
    }
    if (action==="playground" || action==="search_knowledge") {
      await mayAccess(toolsRoles);
      const values=validate(z.object({question:text(3000,2),primary:modelSlug.optional(),secondary:modelSlug.optional(),prompt:z.string().max(8000).optional()}),payload);
      if (action==="playground") await write(action);
      const cfg=await engineSettings();
      const hits=await retrieve(values.question,cfg.embedding);
      if (action==="search_knowledge") return Response.json({data:hits});
      const locale=localeOf(request.headers.get(localeHeader));
      const customPrompt=values.prompt?.trim();
      const language=locale==="en"&&!customPrompt ? "\nReply in English." : "";
      const messages=[
        {role:"system" as const,content:(customPrompt||cfg.prompt.content)+language+"\n\n"+hits.map((h)=>h.content).join("\n\n")},
        {role:"user" as const,content:values.question},
      ];
      const selected=[values.primary ?? cfg["model:web"].model,values.secondary].filter((v):v is string=>Boolean(v));
      const results=await Promise.allSettled(selected.map((model)=>generate(messages,{...cfg["model:web"],fallback_model:""},()=>{},{
        allowTools:false,model,locale,example:demoMode&&locale==="fa"?hits[0]?.content:undefined,signal:request.signal,
      })));
      return Response.json({data:{results:results.map((result,i)=>result.status==="fulfilled"?result.value:
        {model:selected[i],error:translate(locale,result.reason instanceof Failure?result.reason.message:"دریافت پاسخ ممکن نشد.")}),hits,sources:hits.map(wikiCitation)}});
    }
    if (action==="telegram_webhook") {
      await write(action);
      return Response.json({data:await configureTelegram()});
    }
    if (action==="telegram_broadcast") {
      const {message}=validate(z.object({message:text(3500),confirm:z.literal(true)}),payload);
      await write(action);
      return Response.json({data:await broadcastTelegram(message)});
    }
    throw new Failure(404,"عملیات پیدا نشد.");
  } catch (error) { return failure(error,localeOf(request.headers.get(localeHeader))); }
}
