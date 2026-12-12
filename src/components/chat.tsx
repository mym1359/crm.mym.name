"use client";
import { LocaleLink as Link, LanguageSwitch, useCopy } from "@/components/locale";
import { useEffect, useRef, useState } from "react";
import { ArrowDownLeft, ArrowLeft, Clipboard, Headphones, MessageCircle, Plus, Send, Sparkles, Square, ThumbsDown, ThumbsUp } from "lucide-react";
import { Brand, External, fetchJson, Notice, Sheet, Submit } from "@/components/ui";
import type { ApiResult } from "@/components/ui";
import { Citations } from "@/components/inbox";
import { defaultWidget } from "@/lib/domain";
import { clientPortalFor, websiteFor } from "@/lib/i18n/locale";
import type { Citation, ConversationStatus, LeadInput, Message, WidgetConfig } from "@/lib/domain";
import type { ChatEvent } from "@/lib/chat";

type Session={token:string; id?:string};
type Visible={key:string;role:Message["role"];content:string;sources?:Citation[];messageId?:string};
type History={id:string;status:ConversationStatus;messages:Message[]};
const storageKey="mym-crm-chat-v1";

function newSession() {
  return {token:Array.from(crypto.getRandomValues(new Uint8Array(32)),(n)=>n.toString(16).padStart(2,"0")).join("")};
}
function loadSession(channel:string):Session {
  try {
    const saved=JSON.parse(localStorage.getItem(storageKey+channel)||"null") as Session|null;
    if (saved&&/^[a-f0-9]{64}$/.test(saved.token)) return saved;
  } catch { /* Embedded browsers may block storage. */ }
  return newSession();
}
function persist(channel:string,session:Session) {
  try {localStorage.setItem(storageKey+channel,JSON.stringify(session));}
  catch { /* Continue with an in-memory session. */ }
}
const storedMessages=(history:History):Visible[]=>history.messages.map(({id,role,content,sources})=>({key:id,messageId:id,role,content,sources}));

export function Chat({config,channel,demo}:{config:WidgetConfig;channel:"web"|"widget";demo:boolean}) {
  const { t, path, locale }=useCopy();
  const session=useRef<Session|null>(null);
  const request=useRef<AbortController|null>(null);
  const log=useRef<HTMLDivElement>(null);
  const [messages,setMessages]=useState<Visible[]>([]);
  const [status,setStatus]=useState<ConversationStatus>("open");
  const [text,setText]=useState("");
  const [busy,setBusy]=useState(false);
  const [ready,setReady]=useState(false);
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const [offer,setOffer]=useState(false);
  const [lead,setLead]=useState(false);
  const [ratings,setRatings]=useState<Record<string,1|-1>>({});
  const [feedback,setFeedback]=useState<Visible>();
  const widget=channel==="widget";
  const url=demo?"/admin":clientPortalFor(locale);
  const english=locale==="en";
  const greeting=english?(config.greeting_en??t(defaultWidget.greeting)):config.greeting;
  const questions=english?(config.questions_en??defaultWidget.questions.map(q=>t(q))):config.questions;

  function commit(value:Session) {session.current=value;persist(channel,value);}
  function post<T>(action:string,value:object={},signal?:AbortSignal) {
    return fetchJson<ApiResult<T>>("/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({action,...session.current,channel,...value}),signal}).then(({data})=>data);
  }

  useEffect(()=>{
    const current=loadSession(channel);
    session.current=current;
    persist(channel,current);
    const abort=new AbortController();
    if (current.id) post<History>("history",{},abort.signal).then((history)=>{
      setMessages(storedMessages(history));setStatus(history.status);
    }).catch(()=>{}).finally(()=>{if(!abort.signal.aborted)setReady(true);});
    else setReady(true);
    return ()=>{abort.abort();request.current?.abort();};
  },[channel]);

  useEffect(()=>{
    if (log.current) log.current.scrollTop=log.current.scrollHeight;
  },[messages,offer]);

  useEffect(()=>{
    const timer=setInterval(()=>{
      if (!session.current?.id || request.current || document.hidden) return;
      const snapshot=session.current;
      post<History>("history").then((value)=>{
        if(session.current===snapshot && !request.current){setStatus(value.status);setMessages(storedMessages(value));}
      }).catch(()=>{});
    },8000);
    return ()=>clearInterval(timer);
  },[channel]);

  function reset() {
    request.current?.abort();request.current=null;
    commit(newSession());setMessages([]);setError("");setNotice("");setText("");setBusy(false);setOffer(false);setStatus("open");setRatings({});
  }

  async function ensureSession() {
    if (!session.current) commit(loadSession(channel));
    if (!session.current?.id) {
      const current=session.current!;
      const {id}=await post<{id:string}>("session");
      if (session.current!==current) throw new Error(t("گفتگو تغییر کرد. دوباره تلاش کنید."));
      commit({...current,id});
    }
  }

  async function ask(question:string) {
    if (!question.trim()||busy||!ready||status==="closed") return;
    const controller=new AbortController();
    request.current=controller;
    setText("");setError("");setNotice("");setBusy(true);
    const userKey=crypto.randomUUID();
    const botKey=crypto.randomUUID();
    setMessages((old)=>[...old,{key:userKey,role:"user",content:question.trim()},
      {key:botKey,role:"assistant",content:""}]);
    let remainder="";
    let gotDone=false;
    const apply=(event:ChatEvent)=>{
      if (request.current!==controller) return;
      switch(event.type) {
        case "session":
          commit({...session.current!,id:event.id});setStatus(event.status);break;
        case "delta":
          setMessages((old)=>old.map((m)=>m.key===botKey?{...m,content:m.content+event.text}:m));break;
        case "done":
          gotDone=true;setStatus(event.status);setOffer(event.consult);
          setMessages((old)=>event.messageId ? old.map((m)=>m.key===botKey?{...m,messageId:event.messageId!,sources:event.sources}:m)
            :old.filter((m)=>m.key!==botKey||m.content));
          if(event.status==="human"||event.status==="needs_human")setNotice(t("پیام در گفتگو ثبت شد. پاسخ مشاور از همین‌جا قابل پیگیری است."));
          break;
        case "error":
          gotDone=true;setError(event.message);setText(question);
          setMessages((old)=>old.filter((m)=>m.key!==botKey||m.content));
          break;
      }
    };
    try {
      const response=await fetch(path("/api/chat"),{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action:"turn",...session.current,channel,message:question}),signal:controller.signal});
      if(!response.ok||!response.body) {
        const payload=await response.json().catch(()=>({}));
        throw new Error(payload.error||t("ارسال پیام ممکن نشد."));
      }
      const reader=response.body.getReader();
      const decode=new TextDecoder();
      try {
        for (;;) {
          const {value,done}=await reader.read();
          remainder+=decode.decode(value,{stream:!done});
          const lines=remainder.split("\n");remainder=lines.pop()||"";
          if(done&&remainder)lines.push(remainder);
          for(const line of lines) if(line) apply(JSON.parse(line) as ChatEvent);
          if(done)break;
        }
      } finally {reader.releaseLock();}
      if(!gotDone&&!controller.signal.aborted)throw new Error(t("پاسخ کامل دریافت نشد."));
    } catch(e) {
      if(request.current===controller&&!controller.signal.aborted) {setError((e as Error).message);setText(question);}
    } finally {
      if(request.current===controller){
        setMessages((old)=>old.filter((m)=>m.key!==botKey || m.content));
        setBusy(false);request.current=null;
      }
    }
  }

  async function vote(msg:Visible,value:1|-1,comment="") {
    if (!msg.messageId) return;
    try {
      await post("feedback",{messageId:msg.messageId,rating:value,comment});
      setRatings((old)=>({...old,[msg.messageId!]:value}));setFeedback(undefined);setNotice(t("بازخورد شما ثبت شد."));
    } catch(e) {setError((e as Error).message);throw e;}
  }
  async function handoff() {
    setError("");setNotice("");
    try {
      await ensureSession();await post("handoff");setStatus("needs_human");setNotice(t("گفتگو به صف بررسی مشاور منتقل شد."));
    } catch(e) {setError((e as Error).message);}
  }
  async function submitLead(lead:LeadInput) {
    await ensureSession();
    await post("lead",{lead,consent:true});
    setStatus("needs_human");setLead(false);setOffer(false);
    setNotice(demo?t("درخواست آزمایشی ثبت شد. آن را در داشبورد می‌بینید."):t("درخواست شما ثبت شد. نتیجهٔ پیگیری را از مسیر تماس واردشده دریافت می‌کنید."));
  }

  return <div className={`chat-layout ${widget?"widget-layout":""}`}>
    {!widget&&<header className="chat-top"><div><a href={websiteFor(locale)} aria-label={t("وب‌سایت MYM")}><Brand/></a>
      <span className="chat-top-label">{t("مشاورهٔ هوش مصنوعی")}</span></div>
      <div className="chat-top-actions"><LanguageSwitch/><Link href={url} className="button secondary">{demo?t("داشبورد آزمایشی"):t("پنل مشتری")}<ArrowDownLeft size={17}/></Link></div>
    </header>}
    <main className="chat-main">
      {!widget&&<aside className="chat-sidebar">
        <span className="chat-side-icon"><Sparkles size={25}/></span>
        <h1>{t("دستیار مشاورهٔ MYM")}</h1>
        <p>{t("با یک مسئلهٔ واقعی شروع کنید. دربارهٔ خدمات و مسیر همکاری سؤال بپرسید.")}</p>
        <button className="button primary" onClick={()=>setLead(true)} disabled={!ready||busy}>{t("درخواست مشاوره")} <ArrowLeft size={17}/></button>
        <External href={clientPortalFor(locale)} className="chat-side-link">{t("پنل پیگیری درخواست‌ها")}</External>
      </aside>}
      <section className="chat-panel" aria-label={t("گفتگو")}>
        <header className="chat-panel-head"><div className="inline-actions"><span className="chat-icon"><Sparkles size={19}/></span>
          <div><h2>{status==="human"?t("گفتگو با مشاور"):t("دستیار MYM")}</h2><p>{demo?t("پیش‌نمایش آزمایشی"):status==="needs_human"?t("در صف پیگیری مشاور"):t("گفتگوی مشاوره")}</p></div></div>
          <button type="button" className="button secondary chat-new" onClick={reset}><Plus size={17}/><span>{t("گفتگوی جدید")}</span></button>
        </header>
        <div className="chat-log" ref={log} role="log" aria-live={busy?"off":"polite"}>
          {!messages.length&&<div className="chat-welcome">
            <span className="welcome-icon"><MessageCircle size={28}/></span><h2>{greeting}</h2>
            <div className="suggestions">{questions.map((question)=><button type="button" key={question} onClick={()=>ask(question)} disabled={!ready||busy}>{question}<ArrowLeft size={15}/></button>)}</div>
          </div>}
          {messages.map((message)=>message.content ? <article className={`bubble bubble-${message.role}`} key={message.key}>
            <p dir="auto">{message.content}</p>
            <Citations sources={message.sources||[]}/>
            {message.role==="assistant"&&message.messageId&&<div className="feedback-actions">
              <button className="icon-button" aria-label={t("مفید بود")} aria-pressed={ratings[message.messageId]===1} onClick={()=>void vote(message,1).catch(()=>{})}><ThumbsUp size={15}/></button>
              <button className="icon-button" aria-label={t("مفید نبود")} aria-pressed={ratings[message.messageId]===-1} onClick={()=>setFeedback(message)}><ThumbsDown size={15}/></button>
              <button className="icon-button" aria-label={t("کپی پاسخ")} onClick={async()=>{
                try {await navigator.clipboard.writeText(message.content);setNotice(t("پاسخ کپی شد."));}
                catch {setError(t("پاسخ را انتخاب و کپی کنید."));}
              }}><Clipboard size={15}/></button>
            </div>}
          </article> : busy ? <p className="typing" key={message.key} role="status"><i/><i/><i/><span className="sr-only">{t("در حال آماده‌سازی پاسخ")}</span></p> : null)}
          {offer&&<button className="button primary" onClick={()=>setLead(true)}>{t("ثبت درخواست مشاوره")} <ArrowLeft size={16}/></button>}
        </div>
        <div className="chat-compose">
          <Notice error>{error}</Notice><Notice>{notice}</Notice>
          {status==="closed"?<Notice>{t("این گفتگو بسته شده است. می‌توانید گفتگوی تازه شروع کنید.")}</Notice>:
            <form onSubmit={(event)=>{event.preventDefault();void ask(text);}}>
              <label className="sr-only" htmlFor="question">{t("سؤال شما · بدون اطلاعات محرمانه")}</label>
              <textarea name="question" id="question" dir="auto" placeholder={t("سؤال شما · بدون اطلاعات محرمانه")} rows={2} maxLength={3000} required
                value={text} onChange={(event)=>setText(event.target.value)} onKeyDown={(event)=>{
                  if(event.key==="Enter"&&!event.shiftKey&&!event.nativeEvent.isComposing){event.preventDefault();void ask(text);}
                }}/>
              {busy?<button type="button" className="button secondary" onClick={()=>request.current?.abort()}><Square size={16}/> {t("توقف")}</button>:
                <button className="button primary" disabled={!ready||!text.trim()}><Send size={17}/> {t("ارسال سؤال")}</button>}
            </form>}
          <div className="chat-utility">
            {["needs_human","human","closed"].includes(status)?null:<button className="text-button" onClick={handoff} disabled={!ready||busy}><Headphones size={16}/> {t("ارتباط با مشاور")}</button>}
            <button className="text-button utility-consult" onClick={()=>setLead(true)} disabled={!ready||busy}>{t("درخواست مشاوره")} <ArrowLeft size={15}/></button>
          </div>
        </div>
      </section>
    </main>
    {lead&&<Intake close={()=>setLead(false)} submit={submitLead} demo={demo}/>}
    {feedback&&<Sheet title={t("بازخورد دربارهٔ پاسخ")} onClose={()=>setFeedback(undefined)}>
      <form className="sheet-body form-stack" onSubmit={(event)=>{
        event.preventDefault();void vote(feedback,-1,String(new FormData(event.currentTarget).get("comment")||"")).catch(()=>{});
      }}>
        <label>{t("چه چیزی می‌توانست بهتر باشد؟")}<textarea name="comment" rows={4} maxLength={600}/></label>
        <Notice error>{error}</Notice><Submit busy={false}>{t("ثبت بازخورد")}</Submit>
      </form>
    </Sheet>}
  </div>;
}

function Intake({close,submit,demo}:{close:()=>void;submit:(value:LeadInput)=>Promise<void>;demo:boolean}) {
  const { t, locale }=useCopy();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  return <Sheet title={t("ثبت درخواست مشاوره")} onClose={close}>
    <form className="sheet-body form-stack" onSubmit={async(event)=>{
      event.preventDefault();const fields=Object.fromEntries(new FormData(event.currentTarget)) as LeadInput;
      setBusy(true);setError("");
      try {await submit(fields);}
      catch(e) {setError((e as Error).message);}
      finally {setBusy(false);}
    }}>
      {demo&&<Notice>{t("از اطلاعات ساختگی برای آزمایش استفاده کنید.")}</Notice>}
      <label>{t("نام شما")}<input name="name" autoComplete="name" minLength={2} maxLength={120} required/></label>
      <label>{t("ایمیل یا تلفن تماس")}<input name="contact" autoComplete="email" dir="auto" minLength={4} maxLength={180} required/></label>
      <label>{t("نام کسب‌وکار (اختیاری)")}<input name="company" autoComplete="organization" maxLength={120}/></label>
      <label>{t("موضوع مشاوره")}<input name="subject" minLength={3} maxLength={160} required/></label>
      <label>{t("مسئله‌ای که می‌خواهید حل کنید")}<textarea name="body" minLength={2} maxLength={5000} required rows={4}/></label>
      <label className="check"><input type="checkbox" required/> {t("با استفاده از اطلاعات تماس برای پیگیری این درخواست موافقم.")}</label>
      <Notice error>{error}</Notice><Submit busy={busy}>{t("ثبت درخواست مشاوره")}</Submit>
      <External href={clientPortalFor(locale)}>{t("ثبت و پیگیری از پنل مشتری")}</External>
    </form>
  </Sheet>;
}
