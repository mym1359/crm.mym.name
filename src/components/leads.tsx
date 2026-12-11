"use client";
import { LocaleLink as Link, useCopy } from "@/components/locale";
import { useState } from "react";
import { Download, Search, CalendarDays, Send, NotebookPen, MessageCircle, Plus, ChevronLeft, ChevronRight } from "lucide-react";
import { adminGet, adminPost, Busy, Empty, Notice, Pill, Sheet, Source, Submit, useData } from "@/components/ui";
import { LeadTools } from "@/components/sales/lead-tools";
import { LeadTable } from "@/components/dashboard";
import { sourceLabels, stages } from "@/lib/domain";
import type { Locale } from "@/lib/i18n/locale";
import { translate } from "@/lib/i18n/messages";
import type { Lead,LeadDetail as LeadData,Role } from "@/lib/domain";

const statusNames={open:"باز",active:"در حال گفتگو",closed:"بسته"};
export function Pager({page,hasNext,setPage}:{page:number;hasNext:boolean;setPage:(page:number)=>void}) {
  const { t, numberFormat }=useCopy();
  if (!page && !hasNext) return null;
  return <nav className="pagination" aria-label={t("صفحه‌بندی")}>
    <button className="icon-button" disabled={!page} aria-label={t("صفحهٔ قبل")} onClick={()=>setPage(page-1)}><ChevronRight size={17}/></button>
    <span>{t("صفحهٔ")} {numberFormat.format(page+1)}</span>
    <button className="icon-button" disabled={!hasNext} aria-label={t("صفحهٔ بعد")} onClick={()=>setPage(page+1)}><ChevronLeft size={17}/></button>
  </nav>;
}

function saveCSV(records:Lead[], locale:Locale) {
  const t=(value:string)=>translate(locale,value);
  const csvEscape=(value:string)=>{
    const escaped=/^[\s\uFEFF]*[=+@\-\t\r]/.test(value)?"'"+value:value;
    return '"'+escaped.replaceAll('"','""')+'"';
  };
  const rows=[
    [t("موضوع"),t("نام"),t("تماس"),t("سازمان"),t("منبع"),t("مرحله"),t("اقدام بعدی"),t("تاریخ پیگیری"),t("آخرین تغییر")],
    ...records.map((item)=>[item.subject,item.name,item.contact,item.company,t(sourceLabels[item.source]),t(stages[item.stage]),item.next_action,item.follow_up||"",item.updated_at]),
  ];
  const url=URL.createObjectURL(new Blob(["\uFEFF"+rows.map((row)=>row.map(csvEscape).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
  const link=document.createElement("a");
  link.href=url;link.download="mym-consultations.csv";link.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}

export function Leads({rev,open,role}:{rev:number;open:(id:string)=>void;role:Role}) {
  const { t, locale }=useCopy();
  const [query,setQuery]=useState("");
  const [stage,setStage]=useState("");
  const [source,setSource]=useState("");
  const [page,setPage]=useState(0);
  const [exporting,setExporting]=useState(false);
  const [error,setError]=useState("");
  const filters={q:query,stage,source};
  const items=useData<Lead[]>("leads",{...filters,offset:String(page*50)},rev);
  async function exportLeads() {
    setExporting(true);setError("");
    try {
      const records:Lead[]=[];
      for (let offset=0;;offset+=50) {
        const batch=await adminGet<Lead[]>("leads",{...filters,offset:String(offset)});
        records.push(...batch.slice(0,50));
        if (batch.length<=50 || offset>=100000) break;
      }
      saveCSV(records,locale);
    } catch (e) {setError((e as Error).message);}
    finally {setExporting(false);}
  }
  return <section className="panel list-panel">
    <div className="table-toolbar">
      <form className="search-field" onSubmit={(event)=>{
        event.preventDefault();setPage(0);setQuery(String(new FormData(event.currentTarget).get("q")||"").trim());
      }}>
        <Search size={18}/><input name="q" type="search" aria-label={t("جست‌وجوی درخواست‌ها")} placeholder={t("موضوع، نام یا ایمیل…")} maxLength={160} onChange={(event)=>{if(!event.target.value){setQuery("");setPage(0);}}}/>
        <button className="text-button">{t("جست‌وجو")}</button>
      </form>
      <label className="sr-only" htmlFor="lead-stage">{t("مرحله")}</label>
      <select id="lead-stage" value={stage} onChange={(e)=>{setStage(e.target.value);setPage(0);}}><option value="">{t("همهٔ مراحل")}</option>{Object.entries(stages).map(([k,v])=><option key={k} value={k}>{t(v)}</option>)}</select>
      <label className="sr-only" htmlFor="lead-source">{t("منبع")}</label>
      <select id="lead-source" value={source} onChange={(e)=>{setSource(e.target.value);setPage(0);}}><option value="">{t("همهٔ منابع")}</option>{Object.entries(sourceLabels).map(([k,v])=><option key={k} value={k}>{t(v)}</option>)}</select>
      <button className="button secondary" onClick={exportLeads} disabled={exporting}><Download size={17}/>{exporting?t("در حال آماده‌سازی…"):t("خروجی CSV")}</button>
    </div>
    <Notice error>{error||items.error}</Notice>
    {!items.data ? !items.error&&<Busy/> : <div aria-busy={items.loading}><LeadTable items={items.data.slice(0,50)} open={open} revision={rev} role={role}/>
      <Pager page={page} hasNext={items.data.length>50} setPage={setPage}/></div>}
  </section>;
}

export function NewLead({close,done}:{close:()=>void;done:(id:string)=>void}) {
  const { t }=useCopy();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [key]=useState(()=>crypto.randomUUID());
  return <Sheet title={t("ثبت درخواست جدید")} onClose={close}>
    <form className="form-stack sheet-body" onSubmit={async(event)=>{
      event.preventDefault();
      const values=Object.fromEntries(new FormData(event.currentTarget));
      setBusy(true);setError("");
      try {
        const {data}=await adminPost<string>("new_lead",{id:key,...values});
        done(data);
      } catch (e) {setError((e as Error).message);}
      finally {setBusy(false);}
    }}>
      <p className="muted">{t("برای درخواست‌هایی که خارج از پنل سایت دریافت کرده‌اید.")}</p>
      <div className="form-grid"><label>{t("نام درخواست‌کننده")}<input name="name" required minLength={2} maxLength={120}/></label>
        <label>{t("ایمیل یا تلفن")}<input name="contact" required minLength={4} maxLength={180} dir="auto"/></label></div>
      <label>{t("سازمان")} <span className="muted">{t("(اختیاری)")}</span><input name="company" maxLength={120}/></label>
      <label>{t("موضوع")}<input name="subject" required minLength={3} maxLength={160}/></label>
      <label>{t("شرح درخواست")}<textarea name="body" required rows={5} minLength={2} maxLength={5000}/></label>
      <Notice error>{error}</Notice><Submit busy={busy}><Plus size={18}/> {t("ثبت درخواست")}</Submit>
    </form>
  </Sheet>;
}

function PortalThread({lead,owner,busy,run}:{lead:LeadData;owner:boolean;busy:boolean;run:(action:string,values:object,reset?:HTMLFormElement)=>Promise<void>}) {
  const { t, showDate }=useCopy();
  const [before,setBefore]=useState<string|undefined>();
  const [older,setOlder]=useState<LeadData["thread"]>([]);
  const [paging,setPaging]=useState(false);
  const [loadError,setLoadError]=useState("");
  async function loadOlder() {
    const first=older[0] ?? lead.thread[0];
    if (!first) return;
    setPaging(true);setLoadError("");
    try {
      const data=await adminGet<LeadData>("lead",{id:lead.id,before:String(first.seq)});
      setOlder((old)=>[...data.thread,...old]);
      setBefore(data.thread.length===40?String(data.thread[0].seq):"");
    } catch (e) {setLoadError((e as Error).message);}
    finally {setPaging(false);}
  }
  return <section className="detail-section">
    <div className="detail-heading"><h3><MessageCircle size={18}/> {t("پیام‌های پنل مشتری")}</h3>
      {owner&&<form className="inline-form" onSubmit={(event)=>{
        event.preventDefault();void run("portal_status",{status:new FormData(event.currentTarget).get("status")});
      }}><label><span className="sr-only">{t("وضعیت پنل")}</span><select name="status" key={lead.portal_status} defaultValue={lead.portal_status ?? "open"}>
        {Object.entries(statusNames).map(([key,value])=><option key={key} value={key}>{t(value)}</option>)}
      </select></label><Submit busy={busy} className="button secondary">{t("اعمال")}</Submit></form>}
    </div>
    {lead.thread.length===40&&before!==""&&<button className="text-button" disabled={paging} onClick={loadOlder}>{t("پیام‌های قبلی")}</button>}
    <Notice error>{loadError}</Notice>
    <div className="thread-list">{[...older,...lead.thread].map((message)=><article key={message.seq} className={message.advisor?"thread-message thread-advisor":"thread-message"}>
      <div><b>{message.advisor?t("مشاور"):t("مشتری")}</b><time>{showDate(message.created_at)}</time></div><p dir="auto">{message.body}</p>
    </article>)}</div>
    {owner&&lead.portal_status!=="closed"&&<form className="form-stack" onSubmit={(event)=>{
      event.preventDefault();void run("portal_reply",{key:crypto.randomUUID(),body:new FormData(event.currentTarget).get("body")},event.currentTarget);
    }}>
      <label>{t("پاسخ به مشتری")}<textarea name="body" rows={3} required maxLength={5000}/></label>
      <Submit busy={busy} className="button secondary"><Send size={16}/> {t("ارسال به پنل مشتری")}</Submit>
    </form>}
  </section>;
}

export function LeadSheet({id,role,close,changed}:{id:string;role:Role;close:()=>void;changed:()=>void}) {
  const { t, showDate }=useCopy();
  const [rev,setRev]=useState(0);
  const [busy,setBusy]=useState(false);
  const [note,setNote]=useState("");
  const [error,setError]=useState("");
  const {data,loading,error:loadError}=useData<LeadData>("lead",{id},rev);
  const canWrite=["owner","admin","operator"].includes(role);
  async function run(action:string,values:object,reset?:HTMLFormElement) {
    setBusy(true);setError("");setNote("");
    try {
      const {warning}=await adminPost(action,{id,...values});
      reset?.reset();setRev((n)=>n+1);changed();
      setNote(warning||t("تغییرات ثبت شد."));
    } catch (e) {setError((e as Error).message);}
    finally {setBusy(false);}
  }
  return <Sheet title={t("جزئیات درخواست")} onClose={close}>
    {!data ? loadError ? <Notice error>{loadError}</Notice> : <Busy/> :
      <div className="sheet-body" aria-busy={loading}>
        <div className="record-heading"><Source source={data.source}/><Pill stage={data.stage}/><h3>{data.subject}</h3>
          <p className="muted"><bdi>{data.name}</bdi>{data.contact!==data.name&&<> · <bdi>{data.contact}</bdi></>}{data.company&&<> · {data.company}</>}</p>
          <small className="muted"><CalendarDays size={15}/> {t("ثبت")} {showDate(data.created_at)}</small>
        </div>
        <Notice error>{error}</Notice><Notice>{note}</Notice>
        <LeadTools lead={data} writable={canWrite} changed={changed}/>
        {canWrite&&<form className="detail-section form-stack" key={data.revision} onSubmit={(event)=>{
          event.preventDefault();void run("track",{...Object.fromEntries(new FormData(event.currentTarget)),revision:data.revision});
        }}>
          <h3>{t("پیگیری همکاری")}</h3>
          <div className="form-grid"><label>{t("مرحله")}<select name="stage" aria-label={t("مرحله")} defaultValue={data.stage}>{Object.entries(stages).map(([value,label])=><option key={value} value={value}>{t(label)}</option>)}</select></label>
            <label>{t("تاریخ پیگیری")}<input name="follow_up" type="date" defaultValue={data.follow_up ?? ""} dir="ltr"/></label></div>
          <label>{t("اقدام بعدی")}<input name="next_action" defaultValue={data.next_action} maxLength={300} placeholder={t("مثلاً هماهنگی جلسهٔ بررسی نیاز")}/></label>
          <Submit busy={busy}>{t("ذخیرهٔ پیگیری")}</Submit>
        </form>}
        {data.body&&<section className="detail-section"><h3>{t("شرح درخواست")}</h3><p className="prewrap" dir="auto">{data.body}</p></section>}
        {data.source==="site"&&<PortalThread lead={data} busy={busy} owner={role==="owner"} run={run}/>}
        {data.conversation_id&&<Link className="button secondary" href={"/admin?view=inbox&id="+data.conversation_id} onClick={close}><MessageCircle size={16}/> {t("مشاهدهٔ گفتگوی مرتبط")}</Link>}
        <section className="detail-section form-stack"><h3><NotebookPen size={18}/> {t("یادداشت داخلی")}</h3>
          {data.notes.length?<ul className="note-list">{data.notes.map((item)=><li key={item.id}><time>{showDate(item.created_at)}</time><p dir="auto">{item.content}</p></li>)}</ul>:<Empty>{t("یادداشتی ثبت نشده است.")}</Empty>}
          {canWrite&&<form className="form-stack" onSubmit={(event)=>{
            event.preventDefault();void run("note",{key:crypto.randomUUID(),body:new FormData(event.currentTarget).get("body")},event.currentTarget);
          }}><label>{t("یادداشت جدید")}<textarea name="body" rows={3} required maxLength={4000}/></label><Submit busy={busy} className="button secondary">{t("ثبت یادداشت")}</Submit></form>}
        </section>
      </div>}
  </Sheet>;
}
