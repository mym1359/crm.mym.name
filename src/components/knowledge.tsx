"use client";
import { useCopy } from "@/components/locale";
import { useState } from "react";
import { Database, FileText, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import { adminPost, Busy, Empty, fetchJson, Notice, Pill, Sheet, Submit, useData } from "@/components/ui";
import type { ApiResult } from "@/components/ui";
import { Pager } from "@/components/leads";

import type { DocumentItem,Role } from "@/lib/domain";
import type { Match } from "@/lib/knowledge";

const types={text:"متن",pdf:"PDF",docx:"Word",url:"نشانی وب"};
const statusLabels={indexed:"ایندکس‌شده",pending:"آمادهٔ پردازش",stale:"نیازمند بازسازی",failed:"خطای پردازش"};

export function Knowledge({role}:{role:Role}) {
  const { t, numberFormat, showDate }=useCopy();
  const edit=["owner","admin","editor"].includes(role);
  const [rev,setRev]=useState(0);
  const [page,setPage]=useState(0);
  const [selected,setSelected]=useState<string>();
  const [queryBusy,setQueryBusy]=useState(false);
  const [hits,setHits]=useState<Match[]>();
  const [note,setNote]=useState("");
  const [mark,setMark]=useState("");
  const data=useData<DocumentItem[]>("knowledge",{offset:String(page*50)},rev);
  async function index(id:string) {
    setMark(id);setNote("");
    try {
      const form=new FormData();
      form.set("action","index");form.set("id",id);
      await fetchJson("/api/knowledge",{method:"POST",body:form});
    } catch (e) {setNote((e as Error).message);}
    finally {setRev((n)=>n+1);setMark("");}
  }
  return <div className="view-stack">
    <section className="panel list-panel">
      <header className="panel-heading"><div><h2>{t("منابع دانش")}</h2><p>{t("منابع ایندکس‌شده برای پاسخ‌های مستند دستیار")}</p></div>
        {edit&&<button className="button primary" onClick={()=>setSelected("new")}><Plus size={18}/> {t("افزودن منبع")}</button>}</header>
      <Notice error>{note||data.error}</Notice>
      {!data.data ? !data.error&&<Busy/> : data.data.length ? <div className="table-scroll"><table>
        <thead><tr><th>{t("عنوان")}</th><th>{t("نوع")}</th><th>{t("وضعیت")}</th><th>{t("قطعه‌ها")}</th><th>{t("آخرین تغییر")}</th><th>{t("اقدام")}</th></tr></thead>
        <tbody>{data.data.slice(0,50).map((doc)=><tr key={doc.id}>
          <td><button className="row-link" onClick={()=>setSelected(doc.id)}><FileText size={17}/>{doc.title}</button></td>
          <td>{t(types[doc.source_type])}</td><td><Pill stage={doc.status==="indexed"?"won":doc.status==="stale"?"proposal":doc.status==="failed"?"closed":"new"}>{statusLabels[doc.status]}</Pill></td>
          <td>{numberFormat.format(doc.count)}</td><td>{showDate(doc.updated_at,true)}</td>
          <td>{edit&&<button className="text-button" disabled={Boolean(mark)} onClick={()=>index(doc.id)}><RefreshCw className={mark===doc.id?"spin":""} size={16}/>{mark===doc.id?t("در حال پردازش…"):t("ایندکس")}</button>}</td>
        </tr>)}</tbody>
      </table><Pager page={page} hasNext={data.data.length>50} setPage={setPage}/></div> : <Empty>{t("پایگاه دانش هنوز منبعی ندارد.")}</Empty>}
    </section>
    {edit&&<section className="panel form-panel">
      <header className="panel-heading"><div><h2>{t("جست‌وجوی آزمایشی")}</h2><p>{t("قطعه‌های مرتبط و امتیاز شباهت را بررسی کنید.")}</p></div><Database size={20} className="subtle-icon"/></header>
      <form className="inline-form" onSubmit={async(event)=>{
        event.preventDefault();setQueryBusy(true);setNote("");
        try {
          const {data:result}=await adminPost<Match[]>("search_knowledge",{question:new FormData(event.currentTarget).get("q")});setHits(result);
        } catch(e) {setHits(undefined);setNote((e as Error).message);}
        finally {setQueryBusy(false);}
      }}><label className="grow">{t("سؤال نمونه")}<input name="q" required minLength={2} maxLength={3000} placeholder={t("برای شروع یک طرح آزمایشی چه اطلاعاتی لازم است؟")}/></label>
        <Submit busy={queryBusy}><Search size={17}/> {t("جست‌وجو در منابع")}</Submit></form>
      {hits&&<Matches hits={hits}/>}
    </section>}
    {selected&&<DocumentSheet key={selected} id={selected} edit={edit} close={()=>setSelected(undefined)} changed={()=>setRev((n)=>n+1)}/>}
  </div>;
}

export function Matches({hits}:{hits:Match[]}) {
  const { t, numberFormat }=useCopy();
  if (!hits.length) return <Empty>{t("قطعه‌ای با شباهت کافی پیدا نشد.")}</Empty>;
  return <ol className="matches">{hits.map((hit)=><li key={hit.id}>
    <div><b>{hit.title}</b><span>{numberFormat.format(Math.round(hit.similarity*100))}{t("٪ شباهت")}</span></div><p dir="auto">{hit.content}</p>
  </li>)}</ol>;
}

function DocumentSheet({id,edit,close,changed}:{id:string;edit:boolean;close:()=>void;changed:()=>void}) {
  const { t }=useCopy();
  const existing=id!=="new";
  const document=useData<DocumentItem>("document",{id},0,existing);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  return <Sheet title={existing?t("جزئیات منبع"):t("افزودن منبع دانش")} onClose={close}>
    {existing&&!document.data ? document.error?<Notice error>{document.error}</Notice>:<Busy/>:
      <DocumentForm doc={document.data} edit={edit} busy={busy} error={error} save={async(form)=>{
        setBusy(true);setError("");
        try {
          await fetchJson<ApiResult<string>>("/api/knowledge",{method:"POST",body:form});
          changed();close();
        } catch(e) {setError((e as Error).message);}
        finally {setBusy(false);}
      }} remove={async()=>{
        if (!window.confirm(t("این منبع و قطعه‌های آن حذف شوند؟"))) return;
        setBusy(true);setError("");
        try {await adminPost("delete_document",{id});changed();close();}
        catch(e) {setError((e as Error).message);}
        finally {setBusy(false);}
      }}/>}
  </Sheet>;
}

function DocumentForm({doc,edit,busy,error,save,remove}:{doc?:DocumentItem;edit:boolean;busy:boolean;error:string;save:(form:FormData)=>void;remove:()=>void}) {
  const { t }=useCopy();
  const [type,setType]=useState(doc?.source_type || "text");
  const [replace,setReplace]=useState(false);
  return <form className="sheet-body form-stack" onSubmit={(event)=>{
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    if (doc) {data.set("id",doc.id);data.set("revision",String(doc.revision));}
    save(data);
  }}>
    <label>{t("عنوان")}<input name="title" defaultValue={doc?.title} disabled={!edit} minLength={2} maxLength={160} required/></label>
    <div className="form-grid">
      <label>{t("نوع منبع")}<select name="source_type" value={type} onChange={(e)=>{setType(e.target.value as DocumentItem["source_type"]);setReplace(true);}} disabled={!edit}>{Object.entries(types).map(([v,label])=><option key={v} value={v}>{t(label)}</option>)}</select></label>
      <label>{t("برچسب‌ها")}<input name="tags" defaultValue={doc?.tags.join((t("،")+" "))} disabled={!edit} placeholder={t("خدمات، همکاری")}/></label>
    </div>
    <label>{type==="url"?t("نشانی صفحه"):t("پیوند قابل ارجاع (اختیاری)")}<input name="source_url" type="url" dir="ltr" defaultValue={doc?.source_url||""} required={type==="url"} disabled={!edit} placeholder="https://www.mym.name/fa/"/></label>
    {doc&&type!=="text"&&edit&&<label className="check"><input type="checkbox" checked={replace} onChange={(e)=>setReplace(e.target.checked)}/> {t("دریافت دوبارهٔ محتوا از فایل یا نشانی")}</label>}
    {(type==="text" || (doc&&!replace))&&<label>{t("متن منبع")}<textarea name="content" rows={9} defaultValue={doc?.content} disabled={!edit} required maxLength={500000}/></label>}
    {(type==="pdf"||type==="docx")&&(!doc||replace)&&<label>{t("فایل")} <span className="muted">{t("(تا ۳٫۵ مگابایت)")}</span><input name="file" type="file" accept={type==="pdf"?".pdf":".docx"} required disabled={!edit}/></label>}
    <Notice error>{error}</Notice>
    {edit&&<div className="inline-actions"><Submit busy={busy}>{t("ذخیرهٔ منبع")}</Submit>{doc&&<button className="button danger" disabled={busy} type="button" onClick={remove}><Trash2 size={16}/> {t("حذف منبع")}</button>}</div>}
  </form>;
}
