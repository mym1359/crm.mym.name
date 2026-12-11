"use client";
import { useState } from "react";
import { ClipboardCopy, Code, FlaskConical, Globe, Plus, Settings2, ShieldCheck, Trash2 } from "lucide-react";
import { adminPost, Busy, External, Notice, Pill, Submit, useData } from "@/components/ui";
import { Matches } from "@/components/knowledge";
import { fa, embeddingModels, preferredModels, showDate, sourceLabels } from "@/lib/domain";
import type { Channel,EmbeddingConfig,ModelConfig,Prompt,Role,Settings,WidgetConfig } from "@/lib/domain";
import type { Match } from "@/lib/knowledge";

const modelOptions=Object.entries(preferredModels);
const week=["یکشنبه","دوشنبه","سه‌شنبه","چهارشنبه","پنجشنبه","جمعه","شنبه"];
const editingRoles:Role[]=["owner","admin","editor"];

function UseSubmit({action,children,onDone,label,locked=false}:{
  action:(form:FormData)=>Promise<unknown>;children:React.ReactNode;onDone?:()=>void;label:string;locked?:boolean;
}) {
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState("");
  const [error,setError]=useState(false);
  return <form className="form-stack" onSubmit={async(event)=>{
    event.preventDefault();setBusy(true);setStatus("");setError(false);
    try {await action(new FormData(event.currentTarget));setStatus("تغییرات ذخیره شد.");onDone?.();}
    catch(e) {setStatus((e as Error).message);setError(true);}
    finally {setBusy(false);}
  }}>
    <fieldset disabled={busy||locked} className="form-stack">{children}</fieldset>
    <Notice error={error}>{status}</Notice>
    {!locked&&<div><Submit busy={busy}>{label}</Submit></div>}
  </form>;
}
const str=(data:FormData,field:string)=>String(data.get(field)||"");
const num=(data:FormData,field:string)=>Number(data.get(field));
const setting=(key:string,value:unknown)=>adminPost("save_setting",{key,value});

export function ModelSelect({name,initial="",optional=false,currentValue,onChange}:{name:string;initial?:string;optional?:boolean;currentValue?:string;onChange?:(value:string)=>void}) {
  const list=useData<{id:string;name:string}[]>("catalog");
  const choice=currentValue??initial;
  const featured=new Set(modelOptions.flatMap(([,models])=>models));
  return <select name={name} defaultValue={currentValue===undefined ? initial : undefined} value={currentValue} dir="ltr" onChange={onChange ? (e)=>onChange(e.target.value) : undefined} required={!optional}>
    {optional&&<option value="">—</option>}
    {choice && !featured.has(choice) && !list.data?.some(({id})=>id===choice)&&<option value={choice}>{choice}</option>}
    {modelOptions.map(([provider,models])=><optgroup key={provider} label={provider}>{models
      .filter((id)=>!list.data||list.data.some((row)=>row.id===id)||id===choice)
      .map((id)=><option key={id} value={id}>{id.split("/").at(-1)}</option>)}</optgroup>)}
    {list.data&&<optgroup label="OpenRouter">{list.data.filter(({id})=>!featured.has(id)).map(({id,name:label})=><option key={id} value={id}>{label}</option>)}</optgroup>}
  </select>;
}

function ModelForm({config,channel,locked,updated}:{config:ModelConfig;channel:Channel;locked:boolean;updated:()=>void}) {
  const [schedule,setSchedule]=useState(config.schedule.map((item)=>({...item,key:crypto.randomUUID()})));
  const update=(key:string,data:Partial<ModelConfig["schedule"][number]>)=>setSchedule((old)=>old.map((row)=>row.key===key?{...row,...data}:row));
  return <UseSubmit action={(form)=>setting("model:"+channel,{
    model:str(form,"model"),fallback_model:str(form,"fallback_model"),temperature:num(form,"temperature"),
    max_tokens:num(form,"max_tokens"),top_p:num(form,"top_p"),schedule:schedule.map(({days,from,to,model})=>({days,from,to,model})),
  })} onDone={updated} label="ذخیرهٔ مدل" locked={locked}>
    <div className="form-grid"><label>مدل اصلی<ModelSelect name="model" initial={config.model}/></label>
      <label>مدل جایگزین<ModelSelect name="fallback_model" initial={config.fallback_model} optional/></label></div>
    <div className="form-grid three">
      <label>دمای پاسخ<input type="number" step="0.05" min="0" max="2" name="temperature" defaultValue={config.temperature} required/></label>
      <label>حداکثر توکن پاسخ<input type="number" min="100" max="3000" name="max_tokens" defaultValue={config.max_tokens} required/></label>
      <label><span dir="ltr">top_p</span><input type="number" step="0.01" min="0.01" max="1" name="top_p" defaultValue={config.top_p} required/></label>
    </div>
    <div className="detail-heading"><h3>زمان‌بندی مدل · ساعت تهران</h3>{!locked&&<button type="button" className="button secondary" onClick={()=>setSchedule((old)=>[...old,{key:crypto.randomUUID(),days:[6],from:"09:00",to:"17:00",model:config.model}])} disabled={schedule.length>=12}><Plus size={16}/> افزودن بازه</button>}</div>
    {schedule.map((row)=><div className="schedule-box form-stack" key={row.key}>
      <div className="inline-form">
        <label>از ساعت<input type="time" value={row.from} onChange={(e)=>update(row.key,{from:e.target.value})} required/></label>
        <label>تا ساعت<input type="time" value={row.to} onChange={(e)=>update(row.key,{to:e.target.value})} required/></label>
        <label className="grow">مدل بازه<ModelSelect name="schedule" currentValue={row.model} onChange={(model)=>update(row.key,{model})}/></label>
        <button type="button" className="icon-button" aria-label="حذف بازه" onClick={()=>setSchedule((old)=>old.filter(({key})=>key!==row.key))}><Trash2 size={18}/></button>
      </div>
      <div className="day-checks">{week.map((label,day)=><label className="check" key={day}><input type="checkbox" checked={row.days.includes(day)} onChange={(e)=>update(row.key,{days:e.target.checked?[...row.days,day]:row.days.filter((d)=>d!==day)})}/>{label}</label>)}</div>
    </div>)}
  </UseSubmit>;
}

function EmbeddingForm({config,locked,updated}:{config:EmbeddingConfig;locked:boolean;updated:()=>void}) {
  const [provider,setProvider]=useState(config.provider);
  const [model,setModel]=useState(config.model);
  const [dimensions,setDimensions]=useState(config.dimensions);
  const options=Object.entries(embeddingModels[provider]);
  const change=(name:EmbeddingConfig["provider"],value:string,dim:number)=>{setProvider(name);setModel(value);setDimensions(dim);};
  return <UseSubmit action={(form)=>setting("embedding",{
    provider,model,dimensions,chunk_size:num(form,"chunk_size"),chunk_overlap:num(form,"chunk_overlap"),strategy:str(form,"strategy"),
    top_k:num(form,"top_k"),similarity_threshold:num(form,"similarity_threshold"),reranker_enabled:form.get("reranker_enabled")==="on",
    reranker_model:str(form,"reranker_model"),
  })} onDone={updated} label="ذخیرهٔ تنظیمات بردارسازی" locked={locked}>
    <div className="form-grid three">
      <label>ارائه‌دهنده<select value={provider} onChange={(e)=>{const value=e.target.value as EmbeddingConfig["provider"];const [next,dim]=Object.entries(embeddingModels[value])[0];change(value,next,dim);}}>
        {Object.keys(embeddingModels).map((name)=><option key={name}>{name}</option>)}</select></label>
      <label>مدل بردارسازی<select value={model} dir="ltr" onChange={(e)=>change(provider,e.target.value,options.find(([value])=>value===e.target.value)![1])}>{options.map(([value])=><option key={value}>{value}</option>)}</select></label>
      <label>ابعاد بردار<input type="number" min="64" max="3072" value={dimensions} onChange={(e)=>setDimensions(Number(e.target.value))} required/></label>
    </div>
    <Notice>تغییر مدل، ابعاد یا قطعه‌بندی به ایندکس‌کردن دوبارهٔ منابع نیاز دارد.</Notice>
    <div className="form-grid three">
      <label>روش قطعه‌بندی<select name="strategy" defaultValue={config.strategy}><option value="paragraph">مرز پاراگراف</option><option value="tokens">تعداد توکن</option></select></label>
      <label>اندازهٔ قطعه، توکن<input name="chunk_size" type="number" min="80" max="1000" defaultValue={config.chunk_size} required/></label>
      <label>هم‌پوشانی، توکن<input name="chunk_overlap" type="number" min="0" max="200" defaultValue={config.chunk_overlap} required/></label>
    </div>
    <div className="form-grid">
      <label>سقف نتیجهٔ جست‌وجو<input name="top_k" type="number" min="1" max="12" defaultValue={config.top_k} required/></label>
      <label>آستانهٔ شباهت<input name="similarity_threshold" type="number" step="0.01" min="0" max="1" defaultValue={config.similarity_threshold} required/></label>
    </div>
    <div className="form-grid">
      <label className="check"><input name="reranker_enabled" type="checkbox" defaultChecked={config.reranker_enabled}/> بازرتبه‌بندی با Cohere</label>
      <label>مدل بازرتبه‌بندی<select name="reranker_model" dir="ltr" defaultValue={config.reranker_model}><option>rerank-v3.5</option><option>rerank-v4.0-fast</option><option>rerank-v4.0-pro</option></select></label>
    </div>
  </UseSubmit>;
}

export function Models({role}:{role:Role}) {
  const [channel,setChannel]=useState<Channel>("web");
  const [rev,setRev]=useState(0);
  const loaded=useData<Settings>("settings",{},rev);
  const locked=!editingRoles.includes(role);
  const updated=()=>setRev((n)=>n+1);
  if (!loaded.data) return loaded.error?<Notice error>{loaded.error}</Notice>:<Busy/>;
  return <div className="view-stack">
    <section className="panel form-panel">
      <header className="panel-heading"><div><h2>مدل پاسخ‌گویی</h2><p>مدل اصلی، مسیر جایگزین و پارامترها برای هر کانال</p></div><Settings2 size={21} className="subtle-icon"/></header>
      <div className="tabs" aria-label="کانال پاسخ‌گویی">{(["web","widget","telegram"] as const).map((key)=><button type="button" key={key} aria-pressed={key===channel} onClick={()=>setChannel(key)}>{sourceLabels[key]}</button>)}</div>
      <ModelForm key={channel} config={loaded.data[`model:${channel}`]} channel={channel} locked={locked} updated={updated}/>
    </section>
    <section className="panel form-panel">
      <header className="panel-heading"><div><h2>بردارسازی و بازیابی</h2><p>تنظیم جست‌وجوی معنایی در منابع فارسی</p></div></header>
      <EmbeddingForm config={loaded.data.embedding} locked={locked} updated={updated}/>
    </section>
  </div>;
}

export function Persona({role}:{role:Role}) {
  const [rev,setRev]=useState(0);
  const [chosen,setChosen]=useState<Prompt>();
  const [note,setNote]=useState("");
  const [busy,setBusy]=useState(false);
  const permissions=editingRoles.includes(role);
  const {data,error}=useData<Prompt[]>("prompts",{},rev);
  if(!data) return error?<Notice error>{error}</Notice>:<Busy/>;
  const active=data.find((i)=>i.is_active);
  const prompt=chosen||active;
  return <div className="view-stack">
    <section className="panel form-panel">
      <header className="panel-heading"><div><h2>پرسونا و دستور راهنما</h2><p>ذخیره، یک نسخهٔ جدید می‌سازد. برای انتشار آن را فعال کنید.</p></div></header>
      <UseSubmit key={prompt?.id} action={async(form)=>{
        await adminPost("new_prompt",{persona:str(form,"persona"),content:str(form,"content")});setRev((n)=>n+1);
      }} label="ذخیرهٔ نسخهٔ جدید" locked={!permissions}>
        <label>نام پرسونا<input name="persona" required minLength={2} maxLength={120} defaultValue={prompt?.persona}/></label>
        <label>دستور راهنما<textarea name="content" rows={10} required minLength={10} maxLength={8000} defaultValue={prompt?.content}/></label>
      </UseSubmit>
    </section>
    <section className="panel list-panel">
      <header className="panel-heading"><div><h2>تاریخچهٔ نسخه‌ها</h2><p>نسخهٔ فعال را تغییر دهید یا به نسخهٔ قبلی بازگردید.</p></div></header>
      <Notice>{note}</Notice>
      <ul className="entries">{data.map((item)=><li key={item.id}>
        <button className="row-link" onClick={()=>setChosen(item)}>{item.persona} · {showDate(item.created_at)}</button>
        {item.is_active?<Pill stage="won">فعال</Pill>:permissions&&<button className="button secondary" disabled={busy} onClick={async()=>{
          setBusy(true);setNote("");
          try {await adminPost("activate_prompt",{id:item.id});setRev((n)=>n+1);setNote("نسخهٔ فعال تغییر کرد.");}
          catch(e) {setNote((e as Error).message);}
          finally {setBusy(false);}
        }}>فعال‌سازی</button>}
      </li>)}</ul>
    </section>
  </div>;
}

export function Playground() {
  const {data}=useData<Settings>("settings");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [result,setResult]=useState<{results:{model:string;answer?:string;error?:string;cost?:number}[];hits:Match[]}>();
  return <div className="view-stack">
    <section className="panel form-panel">
      <header className="panel-heading"><div><h2>مقایسهٔ پاسخ مدل‌ها</h2><p>پرسش یکسان را با منابع یکسان برای دو مدل بفرستید.</p></div><FlaskConical className="subtle-icon" size={23}/></header>
      {!data?<Busy/>:<form className="form-stack" onSubmit={async(event)=>{
        event.preventDefault();const f=new FormData(event.currentTarget);setError("");setBusy(true);setResult(undefined);
        try {
          const {data}=await adminPost<NonNullable<typeof result>>("playground",{question:str(f,"question"),primary:str(f,"primary"),secondary:str(f,"secondary")||undefined,prompt:str(f,"prompt")||undefined});
          setResult(data);
        } catch(e) {setError((e as Error).message);}
        finally {setBusy(false);}
      }}>
        <div className="form-grid"><label>مدل اول<ModelSelect name="primary" initial={data["model:web"].model}/></label><label>مدل دوم (اختیاری)<ModelSelect name="secondary" optional/></label></div>
        <label>پرسش تست<textarea required minLength={2} maxLength={3000} rows={3} name="question"/></label>
        <details><summary>آزمایش با دستور راهنمای پیشنهادی</summary><label className="sr-only" htmlFor="test-prompt">دستور راهنمای پیشنهادی</label><textarea id="test-prompt" rows={4} maxLength={8000} name="prompt"/></details>
        <Notice error>{error}</Notice><div><Submit busy={busy}><FlaskConical size={17}/> اجرای آزمایش</Submit></div>
      </form>}
    </section>
    {result&&<><div className="detail-grid">{result.results.map((item,i)=><section className="panel form-panel" key={item.model+i}><h3 dir="ltr">{item.model}</h3>
      <Notice error>{item.error}</Notice>{item.answer&&<p className="prewrap" dir="auto">{item.answer}</p>}{item.cost!==undefined&&<p className="muted">{fa.format(item.cost)} دلار</p>}</section>)}</div>
      <section className="panel form-panel"><h3>قطعه‌های بازیابی‌شده</h3><Matches hits={result.hits}/></section></>}
  </div>;
}

type Integrations={demo:boolean;openRouter:boolean;telegram:boolean;embed:Record<string,boolean>};
const lines=(text:string)=>text.split("\n").map((line)=>line.trim()).filter(Boolean);

export function Channels({role}:{role:Role}) {
  const [rev,setRev]=useState(0);
  const {data,error}=useData<Settings>("settings",{},rev);
  const status=useData<Integrations>("integrations");
  const [copy,setCopy]=useState("");
  const [broadcast,setBroadcast]=useState("");
  const admin=["owner","admin"].includes(role);
  const locked=!editingRoles.includes(role);
  const snippet='<script src="https://crm.mym.name/widget.js" defer></script>';
  if (!data) return error?<Notice error>{error}</Notice>:<Busy/>;
  return <div className="view-stack">
    <section className="panel form-panel">
      <header className="panel-heading"><div><h2>ویجت وب</h2><p>پیام آغاز و دامنه‌های مجاز را تنظیم کنید.</p></div><Code size={22} className="subtle-icon"/></header>
      <UseSubmit action={(form)=>setting("widget",{origins:lines(str(form,"origins")),color:str(form,"color"),position:str(form,"position")==="left"?"left":"right",greeting:str(form,"greeting"),questions:lines(str(form,"questions"))} satisfies WidgetConfig)} onDone={()=>setRev((n)=>n+1)} label="ذخیرهٔ تنظیمات ویجت" locked={locked}>
        <label>پیام خوش‌آمد<input name="greeting" maxLength={240} defaultValue={data.widget.greeting} required/></label>
        <div className="form-grid"><label>جای دکمه<select name="position" defaultValue={data.widget.position}><option value="right">راست</option><option value="left">چپ</option></select></label>
          <label>رنگ دکمه<input name="color" type="color" defaultValue={data.widget.color}/></label></div>
        <label>دامنه‌های مجاز، یک دامنه در هر خط<textarea name="origins" rows={3} dir="ltr" defaultValue={data.widget.origins.join("\n")}/></label>
        <label>پرسش‌های پیشنهادی، یک پرسش در هر خط<textarea name="questions" rows={3} defaultValue={data.widget.questions.join("\n")}/></label>
      </UseSubmit>
      <div className="code-block"><code dir="ltr">{snippet}</code><button className="icon-button" aria-label="کپی کد ویجت" onClick={async()=>{
        try {await navigator.clipboard.writeText(snippet);setCopy("کد کپی شد.");}
        catch {setCopy("کد را انتخاب و کپی کنید.");}
      }}><ClipboardCopy size={18}/></button></div><Notice>{copy}</Notice>
      <External href="/widget">باز کردن ویجت برای بازبینی</External>
    </section>
    <section className="panel form-panel">
      <header className="panel-heading"><div><h2>تلگرام</h2><p>بات اختصاصی و اعلان برای کاربران عضو</p></div><Pill stage={status.data?.telegram?"won":"closed"}>{status.data?.telegram?"کلیدها آماده‌اند":"در انتظار تنظیم کلید"}</Pill></header>
      <UseSubmit action={(form)=>setting("telegram",{greeting:str(form,"greeting"),questions:lines(str(form,"questions"))})} label="ذخیرهٔ پیام‌های تلگرام" locked={locked}>
        <label>پیام خوش‌آمد<input name="greeting" maxLength={240} defaultValue={data.telegram.greeting} required/></label>
        <label>پرسش‌های پیشنهادی، یک پرسش در هر خط<textarea name="questions" rows={3} defaultValue={data.telegram.questions.join("\n")}/></label>
      </UseSubmit>
      {admin&&<div className="detail-section">
        {status.data?.telegram&&<UseSubmit action={()=>adminPost("telegram_webhook")} label="اتصال وب‌هوک بات"><p className="muted">وب‌هوک با کلیدهای محیط اجرا به همین پروژه متصل می‌شود.</p></UseSubmit>}
        <UseSubmit action={async(form)=>{
          const {data}=await adminPost<{sent:number;failed:number}>("telegram_broadcast",{message:str(form,"message"),confirm:form.get("confirm")==="on"});
          setBroadcast(`ارسال موفق ${fa.format(data.sent)} · ناموفق ${fa.format(data.failed)}`);
        }} label="ارسال همگانی تلگرام" locked={!status.data?.telegram}>
          <label>پیام همگانی<textarea name="message" rows={4} maxLength={3500} required disabled={!status.data?.telegram}/></label>
          <label className="check"><input name="confirm" type="checkbox" required/> ارسال به مشترکان تلگرام را تأیید می‌کنم.</label>
        </UseSubmit>
        <Notice>{broadcast}</Notice>
      </div>}
    </section>
  </div>;
}

export function Security({role}:{role:Role}) {
  const settings=useData<Settings>("settings");
  const integration=useData<Integrations>("integrations");
  const cfg=settings.data?.security;
  return <div className="view-stack">
    <section className="panel form-panel">
      <header className="panel-heading"><div><h2>بودجه و نگه‌داری داده</h2><p>سقف استفاده از مدل و مدت نگه‌داری گفتگوهای دستیار</p></div><ShieldCheck size={23} className="subtle-icon"/></header>
      <Notice error>{settings.error}</Notice>
      {!cfg?!settings.error&&<Busy/>:<UseSubmit action={(form)=>setting("security",{
        daily_budget:num(form,"daily_budget"),rate_per_minute:num(form,"rate_per_minute"),max_turns:num(form,"max_turns"),retention_days:num(form,"retention_days"),
      })} label="ذخیرهٔ تنظیمات امنیت" locked={!["owner","admin"].includes(role)}>
        <div className="form-grid">
          <label>سقف هزینهٔ روزانه، دلار<input name="daily_budget" type="number" step="0.01" min="0" max="250" required defaultValue={cfg.daily_budget}/></label>
          <label>پیام در دقیقه برای هر نشست<input name="rate_per_minute" type="number" min="1" max="30" required defaultValue={cfg.rate_per_minute}/></label>
          <label>سقف پیام هر گفتگو<input name="max_turns" type="number" min="5" max="100" required defaultValue={cfg.max_turns}/></label>
          <label>مدت نگه‌داری گفتگو، روز<input name="retention_days" type="number" min="7" max="730" required defaultValue={cfg.retention_days}/></label>
        </div>
        <p className="muted">درخواست مشاوره و سوابق پنل مشتری در صف حذف خودکار گفتگو قرار نمی‌گیرند.</p>
      </UseSubmit>}
    </section>
    <section className="panel form-panel">
      <header className="panel-heading"><div><h2>اتصال ارائه‌دهنده‌ها</h2><p>وضعیت کلیدهای ثبت‌شده در محیط اجرا</p></div><Globe size={21} className="subtle-icon"/></header>
      {integration.data?<ul className="mini-list">
        {Object.entries({OpenRouter:integration.data.openRouter,...integration.data.embed,Telegram:integration.data.telegram}).map(([name,value])=>
          <li key={name}><bdi>{name}</bdi><Pill stage={value?"won":"closed"}>{value?"تنظیم شده":"در انتظار کلید"}</Pill></li>)}
      </ul>:integration.error?<Notice error>{integration.error}</Notice>:<Busy/>}
    </section>
  </div>;
}
