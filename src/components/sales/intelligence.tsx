"use client";
import { useCopy } from "@/components/locale";
import { useState } from "react";
import { Sparkles } from "lucide-react";
import { runSalesAI } from "@/app/admin/crm/ai-actions";
import { Notice, Submit } from "@/components/ui";

export function AiButton({action,id,label,onDone,className="button secondary"}:{action:string;id:string;label:string;onDone?:(result:{text?:string})=>void;className?:string}) {
  const { t }=useCopy();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  return <div><button type="button" className={className} disabled={busy} onClick={async()=>{
    setBusy(true);setError("");
    try {const response=await runSalesAI({action,id});if(response.error) throw new Error(response.error);onDone?.(response.data as {text?:string});}
    catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }}><Sparkles size={16}/> {busy?t("در حال بررسی…"):label}</button><Notice error>{error}</Notice></div>;
}

type Turn={role:"user"|"assistant";content:string};
export function SalesAssistant() {
  const { t, path }=useCopy();
  const [turns,setTurns]=useState<Turn[]>([]);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  return <section className="panel sales-panel form-stack sales-assistant">
    <div className="thread-list" aria-live="polite">
      {!turns.length&&<p className="muted">{t("مثلاً بپرسید «چند درخواست به مخاطب تبدیل شده‌اند؟» یا «کدام فعالیت‌ها عقب افتاده‌اند؟»")}</p>}
      {turns.map((turn,i)=><article key={i} className={"thread-message "+(turn.role==="assistant"?"thread-advisor":"")}><b>{turn.role==="user"?t("شما"):t("دستیار CRM")}</b><p className="prewrap">{turn.content||t("در حال بررسی…")}</p></article>)}
    </div>
    <form className="form-stack" onSubmit={async(e)=>{
      e.preventDefault();const form=e.currentTarget;
      const question=String(new FormData(form).get("question")||"").trim();if(!question)return;
      setBusy(true);setError("");form.reset();
      setTurns(old=>[...old,{role:"user",content:question},{role:"assistant",content:""}]);
      let answer="";
      try {
        const res=await fetch(path("/admin/crm/assistant/stream"),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({question,history:turns.slice(-6).map(t=>({...t,content:t.content.slice(0,2500)}))})});
        if(!res.ok||!res.body)throw new Error((await res.json().catch(()=>({}))).error||t("پاسخ در دسترس نیست."));
        const stream=res.body.pipeThrough(new TextDecoderStream()).getReader();
        let pending="";
        try{
          for(;;){
            const chunk=await stream.read();if(chunk.done)break;
            pending+=chunk.value;const lines=pending.split("\n");pending=lines.pop()||"";
            for(const line of lines)if(line){const next=JSON.parse(line);if(next.error)throw new Error(next.error);
              answer+=next.part||"";setTurns(old=>[...old.slice(0,-1),{role:"assistant",content:answer}]);}
          }
        }finally{await stream.cancel().catch(()=>{});stream.releaseLock();}
      }catch(e){if(!answer)setTurns(old=>old.slice(0,-1));setError((e as Error).message);}finally{setBusy(false);}
    }}>
      <label>{t("پرسش از CRM")}<textarea name="question" required minLength={2} maxLength={1600} rows={3}/></label>
      <Notice error>{error}</Notice><Submit busy={busy}>{t("ارسال پرسش")}</Submit>
    </form>
  </section>;
}
