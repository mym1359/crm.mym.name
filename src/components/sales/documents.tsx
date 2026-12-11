"use client";
import { LocaleLink as Link, useCopy } from "@/components/locale";
import { useDeferredValue, useEffect, useRef, useState } from "react";
import { Copy, Download, Plus, Send } from "lucide-react";
import { Empty, Notice, Pill, Sheet } from "@/components/ui";
import { documentLink, loadSales } from "@/app/admin/crm/actions";
import { postProposalComment, sendDocument } from "@/app/admin/crm/mail-actions";
import { runSalesAI } from "@/app/admin/crm/ai-actions";
import { docStatus, tehranDay, type Contact, type ContractBody, type Deal, type DocumentKind, type Option, type ProposalBody, type SalesDocument } from "@/lib/sales/types";
import { contractTemplate, option, proposalTemplate, services } from "@/lib/sales/templates";
import { pathFor, type Locale } from "@/lib/i18n/locale";
import { translate } from "@/lib/i18n/messages";
import type { Role } from "@/lib/domain";
import { canEdit, Feedback, mutate, PageButtons, SalesForm, SearchBox, useSales } from "./common";
import { RecordPicker } from "./workspace";
import { DocumentPreview, downloadDocument, type DocumentPreviewHandle } from "./document-preview";
import { AiButton } from "./intelligence";

const lines=(text:string)=>text.split("\n").map(line=>line.trim()).filter(Boolean);
const titleFor=(kind:DocumentKind)=>kind==="proposal"?"پروپوزال":"قرارداد";
const day=()=>tehranDay(new Date(Date.now()+14*86400000));
function blank(kind:DocumentKind,locale:Locale,contactId?:string,dealId?:string):SalesDocument {
  return {id:"",kind,number:translate(locale,"پیش‌نویس"),title:"",client_name:"",client_company:"",client_email:"",client_phone:"",
    contact_id:contactId,deal_id:dealId,body:kind==="proposal"?proposalTemplate(undefined,locale):contractTemplate(undefined,locale),valid_until:kind==="proposal"?day():null,
    draft_version:0,status:"draft",revision:0,view_count:0,updated_at:""};
}

export function Documents({kind,role,initialId,contactId,dealId}:{kind:DocumentKind;role:Role;initialId?:string;contactId?:string;dealId?:string}) {
  const { t, formatNumber, dateLabel }=useCopy();
  const [offset,setOffset]=useState(0);
  const [q,setQ]=useState("");
  const [filter,setFilter]=useState("");
  const [id,setId]=useState<string|undefined>(initialId||((contactId||dealId)&&canEdit(role)?"new":undefined));
  const [rev,refresh]=useState(0);
  const state=useSales<SalesDocument[]>("documents",{kind,q,state:filter,offset:offset*50},rev);
  const label=t(titleFor(kind));
  return id?<DocumentWorkspace key={id} id={id} kind={kind} role={role} contactId={contactId} dealId={dealId} close={()=>{setId(undefined);refresh(n=>n+1);}} open={setId}/>
    :<section className="panel list-panel">
      <div className="table-toolbar"><SearchBox label={t("جست‌وجوی {0}",label)} onSearch={value=>{setQ(value);setOffset(0);}}/>
        <label>{t("وضعیت")} <select value={filter} onChange={event=>{setFilter(event.target.value);setOffset(0);}}><option value="">{t("همه")}</option><option value="action">{t("نیازمند اقدام")}</option>
          {(kind==="proposal"?["draft","sent","viewed","approved","changes_requested","declined","converted","canceled"]:["draft","sent","viewed","accepted","canceled"]).map(status=><option key={status} value={status}>{t(docStatus[status])}</option>)}
        </select></label>
        {canEdit(role)&&<button className="button primary" onClick={()=>setId("new")}><Plus size={18}/> {t("{0} جدید",label)}</button>}
      </div>
      {state.data?.length?<div className="table-scroll"><table><thead><tr><th>{t("سند")}</th><th>{t("مخاطب")}</th><th>{t("وضعیت")}</th><th>{t("بازدید")}</th><th>{t("آخرین تغییر")}</th></tr></thead>
        <tbody>{state.data.slice(0,50).map(row=><tr key={row.id}><td><button className="row-link" onClick={()=>setId(row.id)}>{row.title}</button><small className="table-company"><bdi>{row.number}</bdi></small></td>
          <td>{row.client_name}</td><td><Pill>{docStatus[row.status]}</Pill></td><td>{formatNumber(row.view_count)}</td><td>{dateLabel(row.updated_at)}</td></tr>)}</tbody></table>
      </div>:<Feedback state={state} empty/>}
      <PageButtons page={offset} next={Boolean(state.data&&state.data.length>50)} setPage={setOffset}/>
    </section>;
}

function ProposalEditor({value,update}:{value:ProposalBody;update:(body:ProposalBody)=>void}) {
  const { t, formatNumber }=useCopy();
  const documentLocale=value.locale??"fa";
  const set=(key:keyof ProposalBody,val:string)=>update({...value,[key]:val});
  const updateOption=(i:number,patch:Partial<Option>)=>update({...value,options:value.options.map((o,pos)=>pos===i?{...o,...patch}:o)});
  return <div className="form-stack">
    <label>{t("قالب خدمت")}<select defaultValue="" onChange={event=>{
      if(!event.target.value)return;
      if(window.confirm(t("بخش‌های فرم با محتوای قالب انتخابی جایگزین شوند؟")))update(proposalTemplate(event.target.value==="blank"?undefined:event.target.value,documentLocale));
      event.currentTarget.value="";
    }}><option value="">{t("انتخاب قالب")}</option><option value="blank">{t("قالب خالی")}</option>{Object.entries(services).map(([id,service])=><option key={id} value={id}>{t(service.label)}</option>)}</select></label>
    <label>{t("خدمت")}<input maxLength={100} value={value.service} onChange={e=>set("service",e.target.value)}/></label>
    {([["intro",t("خلاصه")],["situation",t("وضعیت مشتری")],["goals",t("اهداف")],["methodology",t("روش چهار رکن")],["strategy",t("مسیر اجرا")],["nextSteps",t("گام‌های بعدی")],["assumptions",t("پیش‌فرض‌ها")],["exclusions",t("موارد خارج از دامنه")],["whyMym",t("چرا MYM")],["terms",t("شرایط همکاری")],["notes",t("نکات تکمیلی")]] as const).map(([key,label])=><label key={key}>{label}<textarea value={value[key]||""} rows={3} maxLength={4000} onChange={e=>set(key,e.target.value)}/></label>)}
    <div className="detail-heading"><h3>{t("مراحل و زمان‌بندی")}</h3>{(value.phases?.length||0)<12&&<button type="button" className="text-button" onClick={()=>update({...value,phases:[...(value.phases||[]),{title:"",description:"",duration:""}]})}>{t("افزودن مرحله")}</button>}</div>
    {value.phases?.map((phase,i)=><fieldset key={i} className="sales-fieldset form-stack"><legend>{t("مرحلهٔ")} {formatNumber(i+1)}</legend>
      {(["title","duration","description"] as const).map(field=><label key={field}>{field==="title"?t("عنوان"):field==="duration"?t("مدت"):t("شرح")}
        <input required value={phase[field]} maxLength={field==="description"?900:120} onChange={event=>update({...value,phases:value.phases?.map((r,index)=>index===i?{...r,[field]:event.target.value}:r)})}/></label>)}
      <button type="button" className="text-button" onClick={()=>update({...value,phases:value.phases?.filter((_,index)=>index!==i)})}>{t("حذف مرحله")}</button>
    </fieldset>)}
    <LooseLines label={t("خروجی‌ها، هر مورد یک خط")} value={value.deliverables} update={deliverables=>update({...value,deliverables})}/>
    <div className="detail-heading"><h3>{t("بسته‌های پیشنهادی")}</h3>{value.options.length<3&&<button type="button" className="button secondary" onClick={()=>update({...value,options:[...value.options,{...option(2,documentLocale),id:crypto.randomUUID()}]})}>{t("افزودن بستهٔ سوم")}</button>}</div>
    {value.options.map((o,i)=><fieldset className="sales-fieldset form-stack" key={o.id}><legend>{t("بستهٔ")} {formatNumber(i+1)}</legend>
      <label>{t("نام بسته")}<input value={o.name} maxLength={90} required onChange={e=>updateOption(i,{name:e.target.value})}/></label>
      <label>{t("مبلغ به تومان")}<input type="number" value={o.price} min={0} max={999999999999999} required onChange={e=>updateOption(i,{price:Number(e.target.value)})}/></label>
      <label>{t("مدت")}<input value={o.durationNote} maxLength={160} required onChange={e=>updateOption(i,{durationNote:e.target.value})}/></label>
      <label>{t("شرایط پرداخت")}<input value={o.paymentNote} maxLength={450} required onChange={e=>updateOption(i,{paymentNote:e.target.value})}/></label>
      <LooseLines label={t("اجزای بسته، هر مورد یک خط")} value={o.features} update={features=>updateOption(i,{features})}/>
      {value.options.length>2&&<button type="button" className="text-button" onClick={()=>update({...value,options:value.options.filter(p=>p.id!==o.id),recommendation:value.recommendation===o.id?"":value.recommendation})}>{t("حذف بسته")}</button>}
    </fieldset>)}
    <label>{t("پیشنهاد MYM")}<select value={value.recommendation} onChange={e=>set("recommendation",e.target.value)}><option value="">{t("بدون برچسب پیشنهاد")}</option>{value.options.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
  </div>;
}

function LooseLines({label,value,update}:{label:string;value:string[];update:(lines:string[])=>void}) {
  const [raw,setRaw]=useState(value.join("\n"));
  useEffect(()=>{setRaw(old=>JSON.stringify(lines(old))===JSON.stringify(value)?old:value.join("\n"));},[value]);
  return <label>{label}<textarea value={raw} maxLength={10000} rows={3} onChange={event=>{setRaw(event.target.value);update(lines(event.target.value));}}/></label>;
}
function ContractEditor({value,update}:{value:ContractBody;update:(body:ContractBody)=>void}) {
  const { t }=useCopy();
  return <div className="form-stack">
    <label>{t("موضوع قرارداد")}<input value={value.subject} maxLength={4000} required onChange={e=>update({...value,subject:e.target.value})}/></label>
    <div className="form-grid"><label>{t("مبلغ به تومان")}<input type="number" min={0} max={999999999999999} required value={value.amount_toman} onChange={e=>update({...value,amount_toman:Number(e.target.value)})}/></label>
      <label>{t("مدت همکاری")}<input value={value.duration_label} maxLength={160} required onChange={e=>update({...value,duration_label:e.target.value})}/></label>
      <label>{t("تاریخ شروع")}<input type="date" dir="ltr" value={value.start_date||""} onChange={e=>update({...value,start_date:e.target.value})}/></label>
      <label>{t("شهر")}<input value={value.signing_city} maxLength={120} onChange={e=>update({...value,signing_city:e.target.value})}/></label></div>
    <label>{t("شرایط پرداخت")}<textarea value={value.payment_terms} maxLength={1500} required onChange={e=>update({...value,payment_terms:e.target.value})}/></label>
    <label>{t("مواد قرارداد")} <span className="muted">(Markdown)</span><textarea rows={18} value={value.clauses} maxLength={32000} required onChange={e=>update({...value,clauses:e.target.value})}/></label>
  </div>;
}

function DocumentWorkspace({id,kind,role,contactId,dealId,close,open}:{id:string;kind:DocumentKind;role:Role;contactId?:string;dealId?:string;close:()=>void;open:(id:string)=>void}) {
  const { t, formatNumber, dateLabel, locale, path }=useCopy();
  const [doc,setDoc]=useState<SalesDocument>(()=>blank(kind,locale,contactId,dealId));
  const [saved,setSaved]=useState<SalesDocument>();
  const [revision,refresh]=useState(0);
  const [working,setWorking]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const [share,setShare]=useState("");
  const [fixed,setFixed]=useState<SalesDocument>();
  const [confirm,setConfirm]=useState<"document_cancel"|"document_reopen"|"document_delete">();
  const deferred=useDeferredValue(doc);
  const preview=useRef<DocumentPreviewHandle>(null);
  const initial=useSales<SalesDocument>("document",{id},revision,id!=="new");
  const defaultContact=useSales<Contact>("contact",{id:contactId},0,Boolean(contactId&&id==="new"));
  const label=t(titleFor(kind));
  const proposal=kind==="proposal";
  const writable=canEdit(role);
  const value=initial.data;
  useEffect(()=>{
    if(!value||value.kind!==kind)return;
    const generatedEnglishTitle=value.kind==="contract"&&value.status==="draft"&&value.draft_version===1
      &&value.proposal_id&&value.body.locale==="en"&&value.title.startsWith("قرارداد ");
    setDoc(generatedEnglishTitle?{...value,title:("Contract: "+value.title.slice("قرارداد ".length)).slice(0,160)}:value);
    setSaved(value);
  },[value,kind]);
  useEffect(()=>{
    const c=defaultContact.data;
    if(c)setDoc(d=>({...d,contact_id:c.id,client_name:c.full_name,client_company:c.company||"",client_email:c.email||"",client_phone:c.phone}));
  },[defaultContact.data]);
  const locked=["accepted","approved","converted","canceled"].includes(doc.status);
  const editable=writable&&!locked;
  const dirty=!saved||doc!==saved;
  const active=doc.id&&doc.revision>0&&!["draft","canceled"].includes(doc.status);
  const patch=(values:Partial<SalesDocument>)=>setDoc(old=>({...old,...values}));
  function assignContact(c:Contact|undefined) {
    patch(c?{contact_id:c.id,client_name:c.full_name,client_company:c.company||"",client_email:c.email||"",client_phone:c.phone}:{contact_id:null});
  }
  async function run(task:()=>Promise<void>) {
    setWorking(true);setError("");setMessage("");
    try{await task();}catch(e){setError((e as Error).message);}finally{setWorking(false);setFixed(undefined);}
  }
  async function save(){
    const saved=await mutate<SalesDocument>("document_save",{...doc,id:doc.id||undefined,draft_version:doc.draft_version||undefined});
    setDoc(saved);setSaved(saved);return saved;
  }
  async function copyLink(target:SalesDocument) {
    const response=await documentLink({id:target.id});
    if(response.error)throw new Error(response.error);
    const url=new URL(pathFor(target.snapshot?.body.locale??target.body.locale??"fa",String(response.data)),window.location.origin).href;
    setShare(url);
    try {await navigator.clipboard.writeText(url);setMessage(t("پیوند سند کپی شد."));}
    catch {setMessage(t("پیوند سند آماده است."));}
    return url;
  }
  async function issue(email:boolean) {
    const target=dirty ? await save() : doc;
    let pdf:Blob|undefined;
    if(email){
      if(!target.client_email)throw new Error(t("برای ارسال ایمیل، نشانی گیرنده را وارد کنید."));
      if(!preview.current)throw new Error(t("نمایشگر سند آماده نیست."));
      setFixed(target);
      pdf=await preview.current.pdf(target);
    }
    const issued=await mutate<SalesDocument>("document_issue",{id:target.id,draft_version:target.draft_version,revision:target.revision});
    setDoc(issued);setSaved(issued);
    if(pdf){
      const form=new FormData();form.set("id",issued.id);form.set("revision",String(issued.revision));form.set("pdf",pdf,issued.number+".pdf");
      const response=await sendDocument(form);
      if(response.error){await copyLink(issued);throw new Error(response.error);}
      setMessage(t("سند صادر و ایمیل شد."));
    } else await copyLink(issued);
  }
  const retriable=Boolean(active&&saved&&["sent","viewed"].includes(doc.status)&&!dirty&&doc.released_version===doc.draft_version);
  async function retryEmail() {
    // Reload the issued snapshot and pin the viewer to it during capture.
    const response=await loadSales("document",{id:doc.id});
    if(response.error)throw new Error(response.error);
    const persisted=response.data as SalesDocument;
    if(!persisted.snapshot||!preview.current)throw new Error(t("نسخهٔ صادرشده در دسترس نیست."));
    const pinned={...persisted,...persisted.snapshot};
    setFixed(pinned);
    const pdf=await preview.current.pdf(pinned);
    const form=new FormData();form.set("id",doc.id);form.set("revision",String(persisted.revision));form.set("pdf",pdf,persisted.number+".pdf");
    const result=await sendDocument(form);if(result.error)throw new Error(result.error);
    setMessage(t("ارسال ایمیل این نسخه ثبت شد."));
  }

  if(id!=="new"&&!saved)return <div className="panel sales-panel"><button className="text-button" onClick={close}>{t("بازگشت به فهرست")}</button>{value?.kind!==kind&&value?<Notice error>{t("نوع سند با این بخش سازگار نیست.")}</Notice>:<Feedback state={initial}/>}</div>;
  const issuedDoc=locked&&doc.snapshot?{...doc,...doc.snapshot}:doc;
  const previewDoc=fixed||(locked?issuedDoc:deferred);
  const commentState=initial.data?.id===doc.id?initial.data:undefined;
  const metadata=commentState?.revision===doc.revision?commentState:doc;
  return <div className="form-stack">
    <div className="panel table-toolbar"><button className="text-button" onClick={close}>{t("بازگشت به فهرست")}</button><Pill>{docStatus[doc.status]}</Pill><bdi>{doc.number}</bdi>
      {doc.revision>0&&<span>{t("نسخهٔ")} {formatNumber(doc.revision)} · {formatNumber(metadata.view_count||0)} {t("بازدید")}</span>}
      {metadata.selected_option&&proposal&&<span>{t("بستهٔ انتخابی")} {(doc.body as ProposalBody).options.find(p=>p.id===metadata.selected_option)?.name}</span>}
    </div>
    <Notice error>{error}</Notice><Notice>{message}</Notice>
    {share&&<div className="panel table-toolbar"><input aria-label={t("پیوند سند")} readOnly dir="ltr" value={share} onFocus={e=>e.target.select()}/><a className="button secondary" href={share} target="_blank" rel="noreferrer">{t("باز کردن پیوند")}</a></div>}
    <div className="sales-doc-layout">
      <div className="panel sales-panel form-stack">
        {editable&&<form method="post" className="form-stack" onSubmit={event=>{event.preventDefault();void run(async()=>{await save();setMessage(t("پیش‌نویس ذخیره شد."));});}}>
          <fieldset disabled={working} className="sales-plain-fieldset form-stack">
            <label>{t("عنوان {0}",label)}<input required minLength={3} maxLength={160} value={doc.title} onChange={e=>patch({title:e.target.value})}/></label>
            <div className="form-grid"><RecordPicker section="contacts" name="document-contact" label={t("انتخاب مخاطب CRM")} value={doc.contact_id} onPick={c=>assignContact(c as Contact|undefined)}/>
              <RecordPicker section="deals" name="document-deal" label={t("معاملهٔ مرتبط")} value={doc.deal_id} onPick={d=>patch({deal_id:(d as Deal|undefined)?.id||null})}/></div>
            <div className="form-grid">
              <label>{t("نام مشتری")}<input required minLength={2} maxLength={160} value={doc.client_name} onChange={e=>patch({client_name:e.target.value})}/></label>
              <label>{t("نام شرکت")}<input maxLength={160} value={doc.client_company} onChange={e=>patch({client_company:e.target.value})}/></label>
              <label>{t("ایمیل")}<input type="email" maxLength={254} dir="ltr" value={doc.client_email||""} onChange={e=>patch({client_email:e.target.value})}/></label>
              <label>{t("تلفن")}<input type="tel" maxLength={40} dir="ltr" value={doc.client_phone||""} onChange={e=>patch({client_phone:e.target.value})}/></label>
            </div>
            {proposal?<><label>{t("اعتبار پیشنهاد")}<input type="date" dir="ltr" required value={doc.valid_until||""} onChange={e=>patch({valid_until:e.target.value})}/></label>
              <ProposalEditor value={doc.body as ProposalBody} update={body=>patch({body})}/></>:<ContractEditor value={doc.body as ContractBody} update={body=>patch({body})}/>}
            <button type="submit" className="button primary">{working?t("در حال ذخیره…"):t("ذخیرهٔ پیش‌نویس")}</button>
          </fieldset>
        </form>}
        {metadata.responded_at&&<p>{t("پاسخ")} {metadata.responder_name} · {dateLabel(metadata.responded_at,true)} {metadata.responder_ip&&<bdi>{metadata.responder_ip}</bdi>}</p>}
        {doc.id&&<div className="sales-inline">
          <button type="button" className="button secondary" disabled={working||dirty} onClick={()=>void run(()=>downloadDocument(preview.current,previewDoc))}><Download size={17}/> {t("دانلود PDF")}</button>
          {active&&<button className="button secondary" disabled={working} onClick={()=>void run(async()=>{await copyLink(doc);})}><Copy size={17}/> {t("کپی پیوند فعلی")}</button>}
          {editable&&(!dirty||proposal)&&<><button className="button secondary" disabled={working||(!proposal&&dirty)} onClick={()=>void run(()=>issue(false))}>{t("صدور و کپی پیوند")}{active?(" "+t("نسخهٔ جدید")):""}</button>
            <button className="button primary" disabled={working||(!proposal&&dirty)} onClick={()=>void run(()=>issue(true))}><Send size={16}/> {dirty?t("ذخیره و ارسال با ایمیل"):t("صدور و ارسال با ایمیل")}</button></>}
          {retriable&&writable&&<button className="text-button" disabled={working} onClick={()=>void run(retryEmail)}>{t("ارسال ایمیل نسخهٔ فعلی")}</button>}
        </div>}
        {!doc.id&&proposal&&writable&&<button className="button secondary" disabled={working} onClick={()=>void run(()=>issue(true))}><Send size={16}/> {t("ذخیره و ارسال با ایمیل")}</button>}
        {doc.id&&writable&&<div className="sales-inline">
          {["draft","canceled"].includes(doc.status)&&<button className="button danger" onClick={()=>setConfirm("document_delete")} disabled={working}>{t("حذف")}</button>}
          {["canceled","declined","changes_requested"].includes(doc.status)&&<button className="button secondary" onClick={()=>setConfirm("document_reopen")} disabled={working}>{t("بازکردن پیش‌نویس")}</button>}
          {!locked&&<button className="button danger" onClick={()=>setConfirm("document_cancel")} disabled={working}>{t("لغو سند")}</button>}
          {proposal&&doc.status==="approved"&&<button className="button primary" disabled={working} onClick={()=>void run(async()=>{
            const id=await mutate<string>("document_convert",{id:doc.id});
            window.location.assign(path("/admin/crm/contracts?id="+id));
          })}>{t("تبدیل به قرارداد")}</button>}
          {proposal&&metadata.contract_id&&<Link className="button secondary" href={"/admin/crm/contracts?id="+metadata.contract_id}>{t("باز کردن قرارداد")}</Link>}
        </div>}
        {!proposal&&editable&&doc.id&&<button className="button secondary" disabled={working} onClick={()=>void run(async()=>{
          const response=await runSalesAI({action:"ai_contract",id:doc.id,draft:(doc.body as ContractBody).clauses});
          if(response.error)throw new Error(response.error);
          patch({body:{...doc.body as ContractBody,clauses:(response.data as {text:string}).text}});
          setMessage(t("بازنویسی در فرم آمادهٔ بازبینی است."));
        })}>{t("بازنویسی مواد با هوش مصنوعی")}</button>}
        {!proposal&&writable&&["sent","viewed"].includes(doc.status)&&<AiButton action="ai_followup" id={doc.id} label={t("پیشنهاد پیام پیگیری")} onDone={out=>void run(async()=>{
          const response=await documentLink({id:doc.id});if(response.error)throw new Error(response.error);
          const text=(out.text||"")+"\n"+new URL(pathFor(doc.snapshot?.body.locale??doc.body.locale??"fa",String(response.data)),window.location.origin).href;
          setMessage(text);try{await navigator.clipboard.writeText(text);}catch{}
        })}/>}
        {proposal&&active&&<section className="detail-section form-stack"><h3>{t("گفتگو دربارهٔ پیشنهاد")}</h3>
          {metadata.comments?.length?<ol className="sales-timeline">{metadata.comments.map(c=><li key={c.id}><b>{c.author==="admin"?"MYM":t("مشتری")}</b> · <time>{dateLabel(c.created_at,true)}</time><p className="prewrap">{c.body}</p></li>)}</ol>:<Empty/>}
          {writable&&<SalesForm submit={t("ثبت و ایمیل پاسخ")} onSave={async values=>{
            if(dirty)throw new Error(t("ابتدا تغییرات پیش‌نویس را ذخیره کنید."));
            const response=await postProposalComment({id:doc.id,body:values.body});if(response.error)throw new Error(response.error);
            setMessage((response.data as {notice?:string})?.notice||t("پاسخ ثبت شد."));
            if(id==="new")open(doc.id);else refresh(n=>n+1);
          }}><label>{t("پاسخ")}<textarea name="body" rows={3} maxLength={4000} required/></label></SalesForm>}
        </section>}
      </div>
      <div className="sales-preview"><DocumentPreview doc={previewDoc} ref={preview}/></div>
    </div>
    {confirm&&<Sheet title={t("تأیید تغییر وضعیت سند")} onClose={()=>setConfirm(undefined)}><div className="sheet-body">
      <SalesForm submit={t("تأیید")} onSave={async()=>{
        await mutate(confirm,{id:doc.id});setConfirm(undefined);
        if(confirm==="document_delete")close();else if(id==="new")open(doc.id);else refresh(n=>n+1);
      }}><p>{confirm==="document_delete"?t("این پیش‌نویس حذف می‌شود."):confirm==="document_cancel"?t("پس از لغو، پیوند فعلی سند در دسترس نخواهد بود."):t("سند برای ویرایش باز می‌شود و پیوند فعلی غیرفعال خواهد شد.")}</p></SalesForm>
    </div></Sheet>}
  </div>;
}
