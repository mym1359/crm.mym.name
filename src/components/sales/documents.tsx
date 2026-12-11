"use client";
import { useDeferredValue, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Copy, Download, Plus, Send } from "lucide-react";
import { Empty, Notice, Pill, Sheet } from "@/components/ui";
import { documentLink, loadSales } from "@/app/admin/crm/actions";
import { postProposalComment, sendDocument } from "@/app/admin/crm/mail-actions";
import { runSalesAI } from "@/app/admin/crm/ai-actions";
import { dateLabel, docStatus, faNumber, tehranDay, type Contact, type ContractBody, type Deal, type DocumentKind, type Option, type ProposalBody, type SalesDocument } from "@/lib/sales/types";
import { contractTemplate, option, proposalTemplate, services } from "@/lib/sales/templates";
import type { Role } from "@/lib/domain";
import { canEdit, Feedback, mutate, PageButtons, SalesForm, SearchBox, useSales } from "./common";
import { RecordPicker } from "./workspace";
import { DocumentPreview, downloadDocument, type DocumentPreviewHandle } from "./document-preview";
import { AiButton } from "./intelligence";

const lines=(text:string)=>text.split("\n").map(line=>line.trim()).filter(Boolean);
const titleFor=(kind:DocumentKind)=>kind==="proposal"?"پروپوزال":"قرارداد";
const day=()=>tehranDay(new Date(Date.now()+14*86400000));
function blank(kind:DocumentKind,contactId?:string,dealId?:string):SalesDocument {
  return {id:"",kind,number:"پیش‌نویس",title:"",client_name:"",client_company:"",client_email:"",client_phone:"",
    contact_id:contactId,deal_id:dealId,body:kind==="proposal"?proposalTemplate():contractTemplate(),valid_until:kind==="proposal"?day():null,
    draft_version:0,status:"draft",revision:0,view_count:0,updated_at:""};
}

export function Documents({kind,role,initialId,contactId,dealId}:{kind:DocumentKind;role:Role;initialId?:string;contactId?:string;dealId?:string}) {
  const [offset,setOffset]=useState(0);
  const [q,setQ]=useState("");
  const [filter,setFilter]=useState("");
  const [id,setId]=useState<string|undefined>(initialId||((contactId||dealId)&&canEdit(role)?"new":undefined));
  const [rev,refresh]=useState(0);
  const state=useSales<SalesDocument[]>("documents",{kind,q,state:filter,offset:offset*50},rev);
  const label=titleFor(kind);
  return id?<DocumentWorkspace key={id} id={id} kind={kind} role={role} contactId={contactId} dealId={dealId} close={()=>{setId(undefined);refresh(n=>n+1);}} open={setId}/>
    :<section className="panel list-panel">
      <div className="table-toolbar"><SearchBox label={"جست‌وجوی "+label} onSearch={value=>{setQ(value);setOffset(0);}}/>
        <label>وضعیت <select value={filter} onChange={event=>{setFilter(event.target.value);setOffset(0);}}><option value="">همه</option><option value="action">نیازمند اقدام</option>
          {(kind==="proposal"?["draft","sent","viewed","approved","changes_requested","declined","converted","canceled"]:["draft","sent","viewed","accepted","canceled"]).map(status=><option key={status} value={status}>{docStatus[status]}</option>)}
        </select></label>
        {canEdit(role)&&<button className="button primary" onClick={()=>setId("new")}><Plus size={18}/> {label} جدید</button>}
      </div>
      {state.data?.length?<div className="table-scroll"><table><thead><tr><th>سند</th><th>مخاطب</th><th>وضعیت</th><th>بازدید</th><th>آخرین تغییر</th></tr></thead>
        <tbody>{state.data.slice(0,50).map(row=><tr key={row.id}><td><button className="row-link" onClick={()=>setId(row.id)}>{row.title}</button><small className="table-company"><bdi>{row.number}</bdi></small></td>
          <td>{row.client_name}</td><td><Pill>{docStatus[row.status]}</Pill></td><td>{faNumber(row.view_count)}</td><td>{dateLabel(row.updated_at)}</td></tr>)}</tbody></table>
      </div>:<Feedback state={state} empty/>}
      <PageButtons page={offset} next={Boolean(state.data&&state.data.length>50)} setPage={setOffset}/>
    </section>;
}

function ProposalEditor({value,update}:{value:ProposalBody;update:(body:ProposalBody)=>void}) {
  const set=(key:keyof ProposalBody,val:string)=>update({...value,[key]:val});
  const updateOption=(i:number,patch:Partial<Option>)=>update({...value,options:value.options.map((o,pos)=>pos===i?{...o,...patch}:o)});
  return <div className="form-stack">
    <label>قالب خدمت<select defaultValue="" onChange={event=>{
      if(!event.target.value)return;
      if(window.confirm("بخش‌های فرم با محتوای قالب انتخابی جایگزین شوند؟"))update(proposalTemplate(event.target.value==="blank"?undefined:event.target.value));
      event.currentTarget.value="";
    }}><option value="">انتخاب قالب</option><option value="blank">قالب خالی</option>{Object.entries(services).map(([id,service])=><option key={id} value={id}>{service.label}</option>)}</select></label>
    <label>خدمت<input maxLength={100} value={value.service} onChange={e=>set("service",e.target.value)}/></label>
    {([["intro","خلاصه"],["situation","وضعیت مشتری"],["goals","اهداف"],["methodology","روش چهار رکن"],["strategy","مسیر اجرا"],["nextSteps","گام‌های بعدی"],["assumptions","پیش‌فرض‌ها"],["exclusions","موارد خارج از دامنه"],["whyMym","چرا MYM"],["terms","شرایط همکاری"],["notes","نکات تکمیلی"]] as const).map(([key,label])=><label key={key}>{label}<textarea value={value[key]||""} rows={3} maxLength={4000} onChange={e=>set(key,e.target.value)}/></label>)}
    <div className="detail-heading"><h3>مراحل و زمان‌بندی</h3>{(value.phases?.length||0)<12&&<button type="button" className="text-button" onClick={()=>update({...value,phases:[...(value.phases||[]),{title:"",description:"",duration:""}]})}>افزودن مرحله</button>}</div>
    {value.phases?.map((phase,i)=><fieldset key={i} className="sales-fieldset form-stack"><legend>مرحلهٔ {faNumber(i+1)}</legend>
      {(["title","duration","description"] as const).map(field=><label key={field}>{field==="title"?"عنوان":field==="duration"?"مدت":"شرح"}
        <input required value={phase[field]} maxLength={field==="description"?900:120} onChange={event=>update({...value,phases:value.phases?.map((r,index)=>index===i?{...r,[field]:event.target.value}:r)})}/></label>)}
      <button type="button" className="text-button" onClick={()=>update({...value,phases:value.phases?.filter((_,index)=>index!==i)})}>حذف مرحله</button>
    </fieldset>)}
    <LooseLines label="خروجی‌ها، هر مورد یک خط" value={value.deliverables} update={deliverables=>update({...value,deliverables})}/>
    <div className="detail-heading"><h3>بسته‌های پیشنهادی</h3>{value.options.length<3&&<button type="button" className="button secondary" onClick={()=>update({...value,options:[...value.options,{...option(2),id:crypto.randomUUID()}]})}>افزودن بستهٔ سوم</button>}</div>
    {value.options.map((o,i)=><fieldset className="sales-fieldset form-stack" key={o.id}><legend>بستهٔ {faNumber(i+1)}</legend>
      <label>نام بسته<input value={o.name} maxLength={90} required onChange={e=>updateOption(i,{name:e.target.value})}/></label>
      <label>مبلغ به تومان<input type="number" value={o.price} min={0} max={999999999999999} required onChange={e=>updateOption(i,{price:Number(e.target.value)})}/></label>
      <label>مدت<input value={o.durationNote} maxLength={160} required onChange={e=>updateOption(i,{durationNote:e.target.value})}/></label>
      <label>شرایط پرداخت<input value={o.paymentNote} maxLength={450} required onChange={e=>updateOption(i,{paymentNote:e.target.value})}/></label>
      <LooseLines label="اجزای بسته، هر مورد یک خط" value={o.features} update={features=>updateOption(i,{features})}/>
      {value.options.length>2&&<button type="button" className="text-button" onClick={()=>update({...value,options:value.options.filter(p=>p.id!==o.id),recommendation:value.recommendation===o.id?"":value.recommendation})}>حذف بسته</button>}
    </fieldset>)}
    <label>پیشنهاد MYM<select value={value.recommendation} onChange={e=>set("recommendation",e.target.value)}><option value="">بدون برچسب پیشنهاد</option>{value.options.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
  </div>;
}

function LooseLines({label,value,update}:{label:string;value:string[];update:(lines:string[])=>void}) {
  const [raw,setRaw]=useState(value.join("\n"));
  useEffect(()=>{setRaw(old=>JSON.stringify(lines(old))===JSON.stringify(value)?old:value.join("\n"));},[value]);
  return <label>{label}<textarea value={raw} maxLength={10000} rows={3} onChange={event=>{setRaw(event.target.value);update(lines(event.target.value));}}/></label>;
}
function ContractEditor({value,update}:{value:ContractBody;update:(body:ContractBody)=>void}) {
  return <div className="form-stack">
    <label>موضوع قرارداد<input value={value.subject} maxLength={4000} required onChange={e=>update({...value,subject:e.target.value})}/></label>
    <div className="form-grid"><label>مبلغ به تومان<input type="number" min={0} max={999999999999999} required value={value.amount_toman} onChange={e=>update({...value,amount_toman:Number(e.target.value)})}/></label>
      <label>مدت همکاری<input value={value.duration_label} maxLength={160} required onChange={e=>update({...value,duration_label:e.target.value})}/></label>
      <label>تاریخ شروع<input type="date" dir="ltr" value={value.start_date||""} onChange={e=>update({...value,start_date:e.target.value})}/></label>
      <label>شهر<input value={value.signing_city} maxLength={120} onChange={e=>update({...value,signing_city:e.target.value})}/></label></div>
    <label>شرایط پرداخت<textarea value={value.payment_terms} maxLength={1500} required onChange={e=>update({...value,payment_terms:e.target.value})}/></label>
    <label>مواد قرارداد <span className="muted">(Markdown)</span><textarea rows={18} value={value.clauses} maxLength={32000} required onChange={e=>update({...value,clauses:e.target.value})}/></label>
  </div>;
}

function DocumentWorkspace({id,kind,role,contactId,dealId,close,open}:{id:string;kind:DocumentKind;role:Role;contactId?:string;dealId?:string;close:()=>void;open:(id:string)=>void}) {
  const [doc,setDoc]=useState<SalesDocument>(()=>blank(kind,contactId,dealId));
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
  const label=titleFor(kind);
  const proposal=kind==="proposal";
  const writable=canEdit(role);
  const value=initial.data;
  useEffect(()=>{
    if(value&&value.kind===kind){setDoc(value);setSaved(value);}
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
    const url=new URL(String(response.data),window.location.origin).href;
    setShare(url);
    try {await navigator.clipboard.writeText(url);setMessage("پیوند سند کپی شد.");}
    catch {setMessage("پیوند سند آماده است.");}
    return url;
  }
  async function issue(email:boolean) {
    const target=dirty ? await save() : doc;
    let pdf:Blob|undefined;
    if(email){
      if(!target.client_email)throw new Error("برای ارسال ایمیل، نشانی گیرنده را وارد کنید.");
      if(!preview.current)throw new Error("نمایشگر سند آماده نیست.");
      setFixed(target);
      pdf=await preview.current.pdf(target);
    }
    const issued=await mutate<SalesDocument>("document_issue",{id:target.id,draft_version:target.draft_version,revision:target.revision});
    setDoc(issued);setSaved(issued);
    if(pdf){
      const form=new FormData();form.set("id",issued.id);form.set("revision",String(issued.revision));form.set("pdf",pdf,issued.number+".pdf");
      const response=await sendDocument(form);
      if(response.error){await copyLink(issued);throw new Error(response.error);}
      setMessage("سند صادر و ایمیل شد.");
    } else await copyLink(issued);
  }
  const retriable=Boolean(active&&saved&&["sent","viewed"].includes(doc.status)&&!dirty&&doc.released_version===doc.draft_version);
  async function retryEmail() {
    // Reload the issued snapshot and pin the viewer to it during capture.
    const response=await loadSales("document",{id:doc.id});
    if(response.error)throw new Error(response.error);
    const persisted=response.data as SalesDocument;
    if(!persisted.snapshot||!preview.current)throw new Error("نسخهٔ صادرشده در دسترس نیست.");
    const pinned={...persisted,...persisted.snapshot};
    setFixed(pinned);
    const pdf=await preview.current.pdf(pinned);
    const form=new FormData();form.set("id",doc.id);form.set("revision",String(persisted.revision));form.set("pdf",pdf,persisted.number+".pdf");
    const result=await sendDocument(form);if(result.error)throw new Error(result.error);
    setMessage("ارسال ایمیل این نسخه ثبت شد.");
  }

  if(id!=="new"&&!saved)return <div className="panel sales-panel"><button className="text-button" onClick={close}>بازگشت به فهرست</button>{value?.kind!==kind&&value?<Notice error>نوع سند با این بخش سازگار نیست.</Notice>:<Feedback state={initial}/>}</div>;
  const issuedDoc=locked&&doc.snapshot?{...doc,...doc.snapshot}:doc;
  const previewDoc=fixed||(locked?issuedDoc:deferred);
  const commentState=initial.data?.id===doc.id?initial.data:undefined;
  const metadata=commentState?.revision===doc.revision?commentState:doc;
  return <div className="form-stack">
    <div className="panel table-toolbar"><button className="text-button" onClick={close}>بازگشت به فهرست</button><Pill>{docStatus[doc.status]}</Pill><bdi>{doc.number}</bdi>
      {doc.revision>0&&<span>نسخهٔ {faNumber(doc.revision)} · {faNumber(metadata.view_count||0)} بازدید</span>}
      {metadata.selected_option&&proposal&&<span>بستهٔ انتخابی {(doc.body as ProposalBody).options.find(p=>p.id===metadata.selected_option)?.name}</span>}
    </div>
    <Notice error>{error}</Notice><Notice>{message}</Notice>
    {share&&<div className="panel table-toolbar"><input aria-label="پیوند سند" readOnly dir="ltr" value={share} onFocus={e=>e.target.select()}/><a className="button secondary" href={share} target="_blank" rel="noreferrer">باز کردن پیوند</a></div>}
    <div className="sales-doc-layout">
      <div className="panel sales-panel form-stack">
        {editable&&<form method="post" className="form-stack" onSubmit={event=>{event.preventDefault();void run(async()=>{await save();setMessage("پیش‌نویس ذخیره شد.");});}}>
          <fieldset disabled={working} className="sales-plain-fieldset form-stack">
            <label>عنوان {label}<input required minLength={3} maxLength={160} value={doc.title} onChange={e=>patch({title:e.target.value})}/></label>
            <div className="form-grid"><RecordPicker section="contacts" name="document-contact" label="انتخاب مخاطب CRM" value={doc.contact_id} onPick={c=>assignContact(c as Contact|undefined)}/>
              <RecordPicker section="deals" name="document-deal" label="معاملهٔ مرتبط" value={doc.deal_id} onPick={d=>patch({deal_id:(d as Deal|undefined)?.id||null})}/></div>
            <div className="form-grid">
              <label>نام مشتری<input required minLength={2} maxLength={160} value={doc.client_name} onChange={e=>patch({client_name:e.target.value})}/></label>
              <label>نام شرکت<input maxLength={160} value={doc.client_company} onChange={e=>patch({client_company:e.target.value})}/></label>
              <label>ایمیل<input type="email" maxLength={254} dir="ltr" value={doc.client_email||""} onChange={e=>patch({client_email:e.target.value})}/></label>
              <label>تلفن<input type="tel" maxLength={40} dir="ltr" value={doc.client_phone||""} onChange={e=>patch({client_phone:e.target.value})}/></label>
            </div>
            {proposal?<><label>اعتبار پیشنهاد<input type="date" dir="ltr" required value={doc.valid_until||""} onChange={e=>patch({valid_until:e.target.value})}/></label>
              <ProposalEditor value={doc.body as ProposalBody} update={body=>patch({body})}/></>:<ContractEditor value={doc.body as ContractBody} update={body=>patch({body})}/>}
            <button type="submit" className="button primary">{working?"در حال ذخیره…":"ذخیرهٔ پیش‌نویس"}</button>
          </fieldset>
        </form>}
        {metadata.responded_at&&<p>پاسخ {metadata.responder_name} · {dateLabel(metadata.responded_at,true)} {metadata.responder_ip&&<bdi>{metadata.responder_ip}</bdi>}</p>}
        {doc.id&&<div className="sales-inline">
          <button type="button" className="button secondary" disabled={working||dirty} onClick={()=>void run(()=>downloadDocument(preview.current,previewDoc))}><Download size={17}/> دانلود PDF</button>
          {active&&<button className="button secondary" disabled={working} onClick={()=>void run(async()=>{await copyLink(doc);})}><Copy size={17}/> کپی پیوند فعلی</button>}
          {editable&&(!dirty||proposal)&&<><button className="button secondary" disabled={working||(!proposal&&dirty)} onClick={()=>void run(()=>issue(false))}>صدور و کپی پیوند{active?" نسخهٔ جدید":""}</button>
            <button className="button primary" disabled={working||(!proposal&&dirty)} onClick={()=>void run(()=>issue(true))}><Send size={16}/> {dirty?"ذخیره و ارسال با ایمیل":"صدور و ارسال با ایمیل"}</button></>}
          {retriable&&writable&&<button className="text-button" disabled={working} onClick={()=>void run(retryEmail)}>ارسال ایمیل نسخهٔ فعلی</button>}
        </div>}
        {!doc.id&&proposal&&writable&&<button className="button secondary" disabled={working} onClick={()=>void run(()=>issue(true))}><Send size={16}/> ذخیره و ارسال با ایمیل</button>}
        {doc.id&&writable&&<div className="sales-inline">
          {["draft","canceled"].includes(doc.status)&&<button className="button danger" onClick={()=>setConfirm("document_delete")} disabled={working}>حذف</button>}
          {["canceled","declined","changes_requested"].includes(doc.status)&&<button className="button secondary" onClick={()=>setConfirm("document_reopen")} disabled={working}>بازکردن پیش‌نویس</button>}
          {!locked&&<button className="button danger" onClick={()=>setConfirm("document_cancel")} disabled={working}>لغو سند</button>}
          {proposal&&doc.status==="approved"&&<button className="button primary" disabled={working} onClick={()=>void run(async()=>{
            const id=await mutate<string>("document_convert",{id:doc.id});
            window.location.assign("/admin/crm/contracts?id="+id);
          })}>تبدیل به قرارداد</button>}
          {proposal&&metadata.contract_id&&<Link className="button secondary" href={"/admin/crm/contracts?id="+metadata.contract_id}>باز کردن قرارداد</Link>}
        </div>}
        {!proposal&&editable&&doc.id&&<button className="button secondary" disabled={working} onClick={()=>void run(async()=>{
          const response=await runSalesAI({action:"ai_contract",id:doc.id,draft:(doc.body as ContractBody).clauses});
          if(response.error)throw new Error(response.error);
          patch({body:{...doc.body as ContractBody,clauses:(response.data as {text:string}).text}});
          setMessage("بازنویسی در فرم آمادهٔ بازبینی است.");
        })}>بازنویسی مواد با هوش مصنوعی</button>}
        {!proposal&&writable&&["sent","viewed"].includes(doc.status)&&<AiButton action="ai_followup" id={doc.id} label="پیشنهاد پیام پیگیری" onDone={out=>void run(async()=>{
          const response=await documentLink({id:doc.id});if(response.error)throw new Error(response.error);
          const text=(out.text||"")+"\n"+new URL(String(response.data),window.location.origin).href;
          setMessage(text);try{await navigator.clipboard.writeText(text);}catch{}
        })}/>}
        {proposal&&active&&<section className="detail-section form-stack"><h3>گفتگو دربارهٔ پیشنهاد</h3>
          {metadata.comments?.length?<ol className="sales-timeline">{metadata.comments.map(c=><li key={c.id}><b>{c.author==="admin"?"MYM":"مشتری"}</b> · <time>{dateLabel(c.created_at,true)}</time><p className="prewrap">{c.body}</p></li>)}</ol>:<Empty/>}
          {writable&&<SalesForm submit="ثبت و ایمیل پاسخ" onSave={async values=>{
            if(dirty)throw new Error("ابتدا تغییرات پیش‌نویس را ذخیره کنید.");
            const response=await postProposalComment({id:doc.id,body:values.body});if(response.error)throw new Error(response.error);
            setMessage((response.data as {notice?:string})?.notice||"پاسخ ثبت شد.");
            if(id==="new")open(doc.id);else refresh(n=>n+1);
          }}><label>پاسخ<textarea name="body" rows={3} maxLength={4000} required/></label></SalesForm>}
        </section>}
      </div>
      <div className="sales-preview"><DocumentPreview doc={previewDoc} ref={preview}/></div>
    </div>
    {confirm&&<Sheet title="تأیید تغییر وضعیت سند" onClose={()=>setConfirm(undefined)}><div className="sheet-body">
      <SalesForm submit="تأیید" onSave={async()=>{
        await mutate(confirm,{id:doc.id});setConfirm(undefined);
        if(confirm==="document_delete")close();else if(id==="new")open(doc.id);else refresh(n=>n+1);
      }}><p>{confirm==="document_delete"?"این پیش‌نویس حذف می‌شود.":confirm==="document_cancel"?"پس از لغو، پیوند فعلی سند در دسترس نخواهد بود.":"سند برای ویرایش باز می‌شود و پیوند فعلی غیرفعال خواهد شد."}</p></SalesForm>
    </div></Sheet>}
  </div>;
}
