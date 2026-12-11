import { localeHeader, localeOf } from "@/lib/i18n/locale";
import { translate } from "@/lib/i18n/messages";
import { z } from "zod";
import { chatIdentity, runTurn } from "@/lib/chat";
import { leadSchema, text, uuid } from "@/lib/domain";
import { engine, failure, Failure, jsonBody, sameOrigin } from "@/lib/store";
import type { ChatEvent } from "@/lib/chat";

export const maxDuration=60;
const actionSchema=z.object({
  action:z.enum(["session","history","turn","lead","handoff","feedback"]),
  id:uuid.nullish(),token:z.string().regex(/^[a-f0-9]{64}$/),channel:z.enum(["web","widget"]),
  message:text(3000).optional(),lead:leadSchema.optional(),consent:z.literal(true).optional(),
  messageId:uuid.optional(),rating:z.union([z.literal(-1),z.literal(1)]).optional(),
  comment:z.string().trim().max(600).optional(),
});
export async function POST(request: Request) {
  const locale=localeOf(request.headers.get(localeHeader));
  try {
    sameOrigin(request);
    const parsed=actionSchema.safeParse(await jsonBody(request,24_000));
    if (!parsed.success) throw new Failure(400,"اطلاعات کامل یا معتبر نیست.");
    const input=parsed.data;
    const ip=request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    const networkKey=chatIdentity("net:"+ip+":"+Math.floor(Date.now()/86400000),input.channel);
    if (input.action!=="history" && !await engine<boolean>("public_quota",{identity:networkKey})) {
      throw new Failure(429,"درخواست‌های زیادی ثبت شده است. کمی صبر کنید.");
    }
    const args={id:input.id,identity:chatIdentity(input.token,input.channel),channel:input.channel};
    if (input.action==="turn") {
      if (!input.message) throw new Failure(400,"سؤال خود را بنویسید.");
      const abort=new AbortController();
      const signal=AbortSignal.any([request.signal,abort.signal,AbortSignal.timeout(53_000)]);
      const encoder=new TextEncoder();
      const message=input.message;
      const stream=new ReadableStream<Uint8Array>({
        async start(controller) {
          const emit=(event:ChatEvent)=>{
            if (!signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(event)+"\n"));
          };
          try { await runTurn({...args,message,signal,locale},emit); }
          catch (error) {
            emit({type:"error",message:translate(locale,error instanceof Failure?error.message:"آماده‌سازی پاسخ ممکن نشد. دوباره تلاش کنید یا درخواست مشاوره ثبت کنید.")});
          } finally {
            if (!abort.signal.aborted) controller.close();
          }
        },
        cancel() { abort.abort(); },
      });
      return new Response(stream,{headers:{
        "Content-Type":"application/x-ndjson; charset=utf-8","Cache-Control":"no-store, no-transform","X-Accel-Buffering":"no",
      }});
    }
    if (input.action==="feedback") {
      if (!input.id || !input.messageId || !input.rating) throw new Failure(400,"پیام یا امتیاز معتبر نیست.");
      return Response.json({data:await engine("feedback",{...args,message_id:input.messageId,rating:input.rating,comment:input.comment})});
    }
    if (input.action==="lead") {
      if (!input.id || !input.lead || !input.consent) throw new Failure(400,"فرم درخواست و رضایت پیگیری را تکمیل کنید.");
      return Response.json({data:await engine("lead",{...args,...input.lead})});
    }
    if (input.action==="history" && !input.id) throw new Failure(400,"گفتگو مشخص نیست.");
    return Response.json({data:await engine(input.action,args)});
  } catch (error) { return failure(error,locale); }
}
