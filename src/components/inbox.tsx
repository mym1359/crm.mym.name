"use client";
import { useEffect, useState } from "react";
import { ArrowLeft, Bot, CircleAlert, Headphones, RotateCw, Search, Send } from "lucide-react";
import { adminGet, adminPost, Busy, Empty, External, Notice, Pill, Sheet, Source, Submit, useData } from "@/components/ui";
import { Pager } from "@/components/leads";
import { showDate,sourceLabels,statuses } from "@/lib/domain";
import type { Citation, Conversation, Message,Role } from "@/lib/domain";

export function Citations({sources}:{sources:Citation[]}) {
  if (!sources.length) return null;
  return <ul className="citations" aria-label="منابع پاسخ">{sources.map((s)=>
    <li key={s.id}>{s.source_url?<External href={s.source_url}>{s.title}</External>:<span>{s.title}</span>}</li>
  )}</ul>;
}

export function InboxView({role,initialId}:{role:Role;initialId?:string}) {
  const [q,setQ]=useState("");
  const [status,setStatus]=useState("");
  const [channel,setChannel]=useState("");
  const [page,setPage]=useState(0);
  const [rev,setRev]=useState(0);
  const [active,setActive]=useState(initialId);
  useEffect(()=>{const timer=setInterval(()=>{if(!document.hidden)setRev((n)=>n+1);},15000);return()=>clearInterval(timer);},[]);
  const state=useData<Conversation[]>("inbox",{q,status,channel,offset:String(page*50)},rev);
  return <>
    <section className="panel list-panel">
      <div className="table-toolbar">
        <form className="search-field" onSubmit={(event)=>{event.preventDefault();setPage(0);setQ(String(new FormData(event.currentTarget).get("q")||"").trim());}}>
          <Search size={18}/><input type="search" name="q" aria-label="جست‌وجوی گفتگو" placeholder="جست‌وجو در پیام‌ها…" maxLength={160} onChange={(event)=>{if(!event.target.value){setQ("");setPage(0);}}}/><button className="text-button">جست‌وجو</button>
        </form>
        <label className="sr-only" htmlFor="inbox-status">وضعیت</label><select id="inbox-status" value={status} onChange={(e)=>{setStatus(e.target.value);setPage(0);}}>
          <option value="">همهٔ وضعیت‌ها</option>{Object.entries(statuses).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select>
        <label className="sr-only" htmlFor="inbox-channel">کانال</label><select id="inbox-channel" value={channel} onChange={(e)=>{setChannel(e.target.value);setPage(0);}}>
          <option value="">همهٔ کانال‌ها</option>{["web","widget","telegram"].map((key)=><option key={key} value={key}>{sourceLabels[key]}</option>)}</select>
        <button className={`button ${status==="needs_human"?"primary":"secondary"}`} onClick={()=>{setStatus(status==="needs_human"?"":"needs_human");setPage(0);}}><CircleAlert size={18}/> صف ارجاع</button>
      </div>
      <Notice error>{state.error}</Notice>
      {!state.data ? !state.error&&<Busy/> : state.data.length ? <div aria-busy={state.loading}>
        <ul className="inbox-list">{state.data.slice(0,50).map((item)=>
          <li key={item.id}><button onClick={()=>setActive(item.id)}>
            <span className="list-icon"><Bot size={19}/></span><span className="inbox-text"><strong>{item.snippet || "گفتگوی تازه"}</strong><time>{showDate(item.updated_at)}</time></span>
            <Source source={item.channel}/><Pill status={item.status}/><ArrowLeft className="inbox-arrow" size={18}/>
          </button></li>
        )}</ul><Pager page={page} hasNext={state.data.length>50} setPage={setPage}/></div> : <Empty>گفتگویی در این فهرست نیست.</Empty>}
    </section>
    {active&&<ConversationSheet key={active} id={active} role={role} rev={rev} close={()=>setActive(undefined)} refresh={()=>setRev((n)=>n+1)}/>}
  </>;
}

function ConversationSheet({id,role,rev,close,refresh}:{id:string;role:Role;rev:number;close:()=>void;refresh:()=>void}) {
  const {data,error,loading}=useData<Conversation>("conversation",{id},rev);
  const [busy,setBusy]=useState(false);
  const [note,setNote]=useState("");
  const [older,setOlder]=useState<Message[]>([]);
  const [hasOlder,setHasOlder]=useState(true);
  const allowed=["owner","admin","operator"].includes(role);
  async function update(action:string,values:object,form?:HTMLFormElement) {
    setBusy(true);setNote("");
    try {
      const result=await adminPost(action,{id,...values});
      setNote(result.warning||"تغییرات ثبت شد.");form?.reset();refresh();
    } catch(e) {setNote((e as Error).message);}
    finally {setBusy(false);}
  }
  async function earlier() {
    const first=older[0] ?? data?.messages?.[0];
    if (!first) return;
    setBusy(true);
    try {
      const previous=await adminGet<Conversation>("conversation",{id,before:String(first.seq)});
      setOlder((old)=>[...(previous.messages||[]),...old]);setHasOlder((previous.messages||[]).length===60);
    } catch(e) {setNote((e as Error).message);}
    finally {setBusy(false);}
  }
  const visible=[...new Map([...older,...data?.messages||[]].map((msg)=>[msg.seq,msg])).values()];
  return <Sheet title="گفتگو و ارجاع" onClose={close}>
    {!data ? error ? <Notice error>{error}</Notice>:<Busy/>:<div className="sheet-body form-stack">
      <div className="detail-heading"><div className="inline-actions"><Source source={data.channel}/><Pill status={data.status}/></div>
        <button className="icon-button" aria-label="تازه‌سازی" onClick={refresh} disabled={loading}><RotateCw size={17}/></button></div>
      {data.summary&&<div className="summary-box"><b>خلاصهٔ گفتگو</b><p>{data.summary}</p></div>}
      {allowed&&<div className="inline-actions">
        {data.status!=="human"&&data.status!=="closed"&&<button className="button primary" disabled={busy} onClick={()=>update("conversation_status",{status:"human"})}><Headphones size={17}/> ورود به گفتگو</button>}
        {data.status!=="open"&&<button className="button secondary" disabled={busy} onClick={()=>update("conversation_status",{status:"open"})}><Bot size={17}/> بازگشت به دستیار</button>}
        {data.status!=="closed"&&<button className="button secondary" disabled={busy} onClick={()=>update("conversation_status",{status:"closed"})}>بستن گفتگو</button>}
      </div>}
      <Notice>{note}</Notice>
      {hasOlder&&(data.messages?.length||0)>=60&&<button className="text-button" disabled={busy} onClick={earlier}>پیام‌های قبلی</button>}
      {visible.length?<div className="thread-list">{visible.map((message)=><article key={message.id} className={`thread-message ${message.role!=="user"?"thread-advisor":""}`}>
        <div><b>{message.role==="user"?"مشتری":message.role==="operator"?"مشاور":"دستیار MYM"}</b><time>{showDate(message.created_at)}</time></div>
        <p dir="auto">{message.content}</p><Citations sources={message.sources||[]}/>{message.model_used&&<small dir="ltr">{message.model_used}</small>}
      </article>)}</div>:<Empty>این گفتگو هنوز پیامی ندارد.</Empty>}
      {allowed&&["human","needs_human"].includes(data.status)&&<form className="form-stack" onSubmit={(event)=>{
        event.preventDefault();void update("operator_reply",{key:crypto.randomUUID(),body:new FormData(event.currentTarget).get("body")},event.currentTarget);
      }}><label>پاسخ مشاور<textarea name="body" maxLength={4000} required rows={3}/></label><Submit busy={busy}><Send size={16}/> ارسال پاسخ</Submit></form>}
    </div>}
  </Sheet>;
}
