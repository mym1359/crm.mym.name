import "server-only";
import { translate } from "@/lib/i18n/messages";
import type { Locale } from "@/lib/i18n/locale";
import { demoMode, engine, Failure } from "@/lib/store";
import { preferredModels } from "@/lib/domain";
import type { ModelConfig } from "@/lib/domain";

export type ModelMessage = { role:"user" | "assistant" | "system"; content:string };
type CatalogModel = { id: string; name: string; pricing: { prompt: string; completion: string; request?: string }; supported_parameters?: string[] };
type Generation = { answer: string; model: string; tokens_in: number; tokens_out: number; cost: number; handoff: boolean; consult: boolean };
const openRouter = "https://openrouter.ai/api/v1";

const sandboxCatalog: CatalogModel[] = Object.entries(preferredModels).flatMap(([provider,models])=>models.map((id)=>({
  id,name:id.split("/")[1],provider,pricing:{prompt:"0",completion:"0"},
})));

let catalogCache: { at:number; data:CatalogModel[] } | null = null;
export async function catalog() {
  if (demoMode) return sandboxCatalog;
  if (catalogCache && Date.now()-catalogCache.at<600_000) return catalogCache.data;
  const response=await fetch(openRouter+"/models",{signal:AbortSignal.timeout(10_000),cache:"no-store"});
  if (!response.ok) throw new Failure(502,"فهرست مدل‌های OpenRouter دریافت نشد.");
  const {data}=await response.json() as {data:CatalogModel[]};
  catalogCache={at:Date.now(),data:data.filter((model)=>model.supported_parameters?.includes("max_tokens"))};
  return catalogCache.data;
}

export function scheduledModel(c: ModelConfig, date = new Date()) {
  const format=new Intl.DateTimeFormat("en-US",{
    timeZone:"Asia/Tehran",weekday:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23",
  });
  const parts=Object.fromEntries(format.formatToParts(date).map(({type,value})=>[type,value]));
  const day=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].indexOf(parts.weekday);
  const localTime=parts.hour+":"+parts.minute;
  for (const rule of c.schedule) {
    if (rule.from<rule.to && rule.days.includes(day) && localTime>=rule.from && localTime<rule.to) return rule.model;
    if (rule.from>rule.to && (
      (rule.days.includes(day) && localTime>=rule.from) || (rule.days.includes((day+6)%7) && localTime<rule.to)
    )) return rule.model;
  }
  return c.model;
}

async function* events(stream: ReadableStream<Uint8Array>) {
  const reader=stream.getReader();
  const decoder=new TextDecoder();
  let remainder="";
  try {
    for (;;) {
      const {value,done}=await reader.read();
      remainder+=decoder.decode(value,{stream:!done});
      const lines=remainder.split("\n");
      remainder=lines.pop() ?? "";
      if (done && remainder) lines.push(remainder);
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const payload=line.slice(5).trim();
        if (payload==="[DONE]") return;
        if (payload) yield JSON.parse(payload);
      }
      if (done) return;
    }
  } finally { await reader.cancel().catch(()=>{}); reader.releaseLock(); }
}

const tools = [
  { type:"function",function:{ name:"request_human",description:"کاربر می‌خواهد با مشاور انسانی صحبت کند یا کمک مناسب از منابع موجود پیدا نمی‌شود.",parameters:{type:"object",properties:{},additionalProperties:false} } },
  { type:"function",function:{ name:"offer_consultation",description:"کاربر می‌خواهد برای مشاوره درخواست ثبت کند. فرم تأییدشدهٔ ثبت را به کاربر نشان بده.",parameters:{type:"object",properties:{},additionalProperties:false} } },
];

type Event = {
  error?: unknown; usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number };
  choices?: { finish_reason?: string; delta?: { content?: string; tool_calls?: { index:number; function?: {name?:string} }[] } }[];
};

export async function generate(messages: ModelMessage[], config: ModelConfig, delta: (value:string)=>void, options: {
  signal?:AbortSignal; allowTools?:boolean; example?:string; model?:string; locale?:Locale;
} = {}): Promise<Generation> {
  const t=(value:string)=>translate(options.locale??"fa",value);
  const main=options.model || scheduledModel(config);
  const output: Generation={answer:"",model:main,tokens_in:0,tokens_out:0,cost:0,handoff:false,consult:false};
  if (demoMode) {
    output.answer=options.example || t("برای شروع، کاری را که وقت زیادی از تیم می‌گیرد مشخص کنید. سپس با هم یک معیار قابل‌اندازه‌گیری انتخاب می‌کنیم و یک طرح آزمایشی کوچک را بررسی می‌کنیم.");
    output.handoff=/مشاور انسانی|با مشاور صحبت|ارتباط با انسان|talk to (?:a|an) (?:human|advisor)|human advisor/i.test(messages.at(-1)?.content ?? "");
    output.consult=/ثبت درخواست|درخواست مشاوره|request a consultation|book a consultation/i.test(messages.at(-1)?.content ?? "");
    for (const part of output.answer.match(/.{1,24}/gu) ?? []) {
      if (options.signal?.aborted) throw options.signal.reason;
      await new Promise((resolve)=>setTimeout(resolve,12));
      delta(part);
    }
    return output;
  }
  const key=process.env.OPENROUTER_API_KEY;
  if (!key) throw new Failure(503,"اتصال مدل زبانی هنوز تنظیم نشده است.");
  const available=await catalog();
  const candidates=[...new Set([main,config.fallback_model].filter(Boolean))];
  for (const model of candidates) {
    if (options.signal?.aborted) throw options.signal.reason;
    const metadata=available.find(({id})=>id===model);
    if (!metadata) continue;
    const inputRate=Number(metadata.pricing.prompt);
    const outputRate=Number(metadata.pricing.completion);
    const requestCost=Number(metadata.pricing.request ?? 0);
    if (![inputRate,outputRate,requestCost].every((n)=>Number.isFinite(n) && n>=0)) continue;
    const upperInput=Buffer.byteLength(JSON.stringify(messages))+1500;
    const amount=inputRate*upperInput+outputRate*config.max_tokens+requestCost;
    const reservation=await engine<string|null>("reserve",{amount});
    if (!reservation) throw new Failure(429,"سقف هزینهٔ امروز تکمیل شده است. می‌توانید درخواست مشاوره ثبت کنید.");
    let settled: number | null=null;
    let accepted=false;
    try {
      const deadline=AbortSignal.timeout(35_000);
      const signal=options.signal ? AbortSignal.any([deadline,options.signal]) : deadline;
      const response=await fetch(openRouter+"/chat/completions",{
        method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json","X-Title":"MYM CRM"},
        cache:"no-store",signal,body:JSON.stringify({
          model,messages,stream:true,stream_options:{include_usage:true},
          temperature:config.temperature,max_tokens:config.max_tokens,top_p:config.top_p,
          ...((options.allowTools ?? true) ? {tools,tool_choice:"auto"} : {}),
        }),
      });
      if (!response.ok || !response.body) continue;
      accepted=true;
      output.model=model;
      const called=new Map<number,string>();
      let completed=false;
      for await (const event of events(response.body) as AsyncGenerator<Event>) {
        if (event.error) throw new Error("OpenRouterStreamError");
        if (event.usage) {
          output.tokens_in=event.usage.prompt_tokens ?? 0;
          output.tokens_out=event.usage.completion_tokens ?? 0;
          output.cost=event.usage.cost ?? (output.tokens_in*inputRate+output.tokens_out*outputRate+requestCost);
          settled=output.cost;
        }
        for (const choice of event.choices ?? []) {
          if (choice.finish_reason && choice.finish_reason!=="error") completed=true;
          for (const call of choice.delta?.tool_calls ?? []) {
            if (call.function?.name) called.set(call.index,(called.get(call.index) ?? "")+call.function.name);
          }
          if (choice.delta?.content) {
            output.answer+=choice.delta.content;
            delta(choice.delta.content);
          }
        }
      }
      output.handoff=[...called.values()].includes("request_human");
      output.consult=[...called.values()].includes("offer_consultation");
      if (!completed && !output.answer) continue;
      if (!output.answer && (output.handoff || output.consult)) {
        output.answer=output.handoff ? t("گفتگو را برای پیگیری به مشاور ارجاع می‌دهم.") : t("برای شروع، فرم درخواست مشاوره را تکمیل کنید.");
        delta(output.answer);
      }
      if (!output.answer) continue;
      return output;
    } catch (error) {
      if (output.answer) return output;
    } finally {
      await engine("settle",{id:reservation,model,tokens_in:output.tokens_in,tokens_out:output.tokens_out,cost:settled ?? (accepted ? amount : 0)});
    }
  }
  throw new Failure(502,"مدل پاسخ نداد. دوباره تلاش کنید یا درخواست مشاوره را ثبت کنید.");
}

export type ReadTool = { type: "function"; function: { name: string; description: string; parameters: object } };
export type ToolCall = { function?: { name?: string; arguments?: string } };

export async function planReads(messages: ModelMessage[], config: ModelConfig, tools: ReadTool[], parent: AbortSignal): Promise<ToolCall[]> {
  const key=process.env.OPENROUTER_API_KEY;
  if (!key) throw new Failure(503,"اتصال مدل زبانی هنوز تنظیم نشده است.");
  const available=await catalog();
  const maxTokens=2200;
  for (const id of new Set([scheduledModel(config),config.fallback_model])) {
    const model=available.find(m=>m.id===id&&m.supported_parameters?.includes("tools"));
    if(!model || parent.aborted) continue;
    const prompt=Number(model.pricing.prompt);
    const completion=Number(model.pricing.completion);
    const requestCost=Number(model.pricing.request??0);
    if (![prompt,completion,requestCost].every(n=>Number.isFinite(n)&&n>=0)) continue;
    const amount=prompt*(Buffer.byteLength(JSON.stringify({messages,tools}))+1500)+completion*maxTokens+requestCost;
    const reservation=await engine<string|null>("reserve",{amount});
    if(!reservation) throw new Failure(429,"سقف هزینهٔ امروز مدل تکمیل شده است.");
    let cost=0, tokens_in=0, tokens_out=0;
    try {
      const response=await fetch(openRouter+"/chat/completions",{method:"POST",cache:"no-store",
        signal:AbortSignal.any([parent,AbortSignal.timeout(17_000)]),
        headers:{Authorization:"Bearer "+key,"Content-Type":"application/json","X-Title":"MYM CRM"},
        body:JSON.stringify({model:id,messages,tools,tool_choice:"required",max_tokens:maxTokens,temperature:0.1,stream:false}),
      });
      if(!response.ok) continue;
      cost=amount;
      const data=await response.json() as {choices?:{message?:{tool_calls?:ToolCall[]}}[];usage?:{prompt_tokens?:number;completion_tokens?:number;cost?:number}};
      tokens_in=data.usage?.prompt_tokens??0;tokens_out=data.usage?.completion_tokens??0;
      cost=data.usage?.cost??amount;
      const calls=data.choices?.[0]?.message?.tool_calls?.slice(0,4);
      if(calls?.length)return calls;
    } catch { if(parent.aborted) throw parent.reason; }
    finally {await engine("settle",{id:reservation,model:id,tokens_in,tokens_out,cost});}
  }
  throw new Failure(502,"مدل فعال به پرس‌وجوی ابزارها پاسخ نداد.");
}
