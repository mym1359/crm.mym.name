"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Building2, CircleCheck, Clock3, Plus } from "lucide-react";
import { Empty, Notice, Pill, Sheet } from "@/components/ui";
import { Feedback, mutate, PageButtons, SalesForm, SearchBox, useSales, canEdit } from "./common";
import { activityLabel, dateLabel, faNumber, money, sourceLabel, tehranDay } from "@/lib/sales/types";
import type { Activity, Board, Company, Contact, Contact360, Deal, Report, Stage } from "@/lib/sales/types";
import type { Role } from "@/lib/domain";
import { AiButton } from "./intelligence";

function Fields({items,record}:{items:[name:string,label:string,type?:string,required?:boolean][];record?:object|null}) {
  const values=record as Record<string,unknown>|null;
  return <div className="form-grid">{items.map(([name,label,type,required])=><label key={name}>{label}{type==="textarea"
    ? <textarea name={name} defaultValue={String(values?.[name]??"")} rows={3} maxLength={5000}/>
    : <input name={name} type={type||"text"} defaultValue={String(values?.[name]??"")} required={required} minLength={required && !type ? 2 : undefined} min={type==="number"?0:undefined} max={type==="number"?999999999999999:undefined} maxLength={type==="url"?300:160} dir={type==="email"||type==="url"||type==="date"?"ltr":undefined}/>}</label>)}</div>;
}

export function RecordPicker({section,name,value:initial="",label,required,onPick}:{section:"contacts"|"companies"|"deals";name:string;value?:string|null;label:string;required?:boolean;onPick?:(record:Contact|Company|Deal|undefined)=>void}) {
  const [query,setQuery]=useState("");
  const [value,setValue]=useState(initial||"");
  const [selected,setSelected]=useState<Contact|Company|Deal>();
  const items=useSales<(Company|Contact)[]|Board>(section,{q:query.trim()});
  const rows=Array.isArray(items.data)?items.data:items.data?.rows;
  const options=rows?.slice(0,51)||[];
  const optionLabel=(item:Company|Contact|Deal)=>"full_name" in item?item.full_name:"title" in item?item.title:item.name;
  return <div className="record-picker"><label>{label}<input type="search" value={query} onChange={(e)=>setQuery(e.target.value)} aria-label={"جست‌وجوی "+label} placeholder={"جست‌وجوی "+label} maxLength={160}/></label>
    <label className="sr-only" htmlFor={name+"-picker"}>{label}</label><select name={name} id={name+"-picker"} value={value} required={required} onChange={(event)=>{
      const next=event.target.value;const item=options.find(row=>row.id===next);
      setValue(next);setSelected(item);onPick?.(item);
    }}><option value="">{items.loading?"در حال بارگذاری…":"انتخاب کنید"}</option>
      {value && !options.some(o=>o.id===value) && <option value={value}>{selected?optionLabel(selected):"پیوند فعلی"}</option>}
      {options.map(item=><option key={item.id} value={item.id}>{optionLabel(item)}</option>)}</select>
    <Notice error>{items.error}</Notice>
  </div>;
}

export function Directory({section,role,initialId}:{section:"companies"|"contacts";role:Role;initialId?:string}) {
  const [query,setQuery]=useState("");
  const [page,setPage]=useState(0);
  const [rev,refresh]=useState(0);
  const [edit,setEdit]=useState<Company|Contact|null>();
  const [active,setActive]=useState(initialId);
  const [confirm,setConfirm]=useState(false);
  const state=useSales<(Company|Contact)[]>(section,{q:query,offset:page*50},rev);
  const company=section==="companies";
  const label=company?"شرکت":"مخاطب";
  const writable=canEdit(role);
  const finish=()=>{setEdit(undefined);setConfirm(false);refresh(n=>n+1);};
  return <section className="panel list-panel">
    <div className="table-toolbar"><SearchBox label={"جست‌وجوی "+label} onSearch={q=>{setQuery(q);setPage(0);}}/>{writable&&<button className="button primary" onClick={()=>setEdit(null)}><Plus size={18}/> ثبت {label}</button>}</div>
    {state.data?.length ? <div className="table-scroll"><table><thead><tr>{(company?["نام","حوزه","شهر","مخاطب‌ها","معاملات"]:["نام","شرکت","راه ارتباطی","منبع"]).map(col=><th key={col}>{col}</th>)}<th>عملیات</th></tr></thead>
      <tbody>{state.data.slice(0,50).map(item=>"full_name" in item?<tr key={item.id}>
        <td><button className="row-link" onClick={()=>setActive(item.id)}>{item.full_name}</button></td><td>{item.company||"—"}</td><td><bdi>{item.email||item.phone||"—"}</bdi></td><td>{sourceLabel[item.source]}</td>
        <td><button className="text-button" onClick={()=>setActive(item.id)}>پرونده</button>{writable&&<button className="text-button" onClick={()=>setEdit(item)}>ویرایش</button>}</td>
      </tr>:<tr key={item.id}>
        <td><button className="row-link" onClick={()=>setEdit(item)}>{item.name}</button></td><td>{item.industry||"—"}</td><td>{item.city||"—"}</td><td>{faNumber(item.contacts)}</td><td>{faNumber(item.deals)}</td>
        <td><button className="text-button" onClick={()=>setEdit(item)}>{writable?"ویرایش":"جزئیات"}</button></td>
      </tr>)}</tbody></table></div>:<Feedback state={state} empty/>}
    <PageButtons page={page} next={Boolean(state.data&&state.data.length>50)} setPage={setPage}/>
    {active&&<ContactSheet key={active} id={active} role={role} close={()=>setActive(undefined)}/>}
    {edit!==undefined&&<Sheet title={(edit?writable?"ویرایش ":"جزئیات ":"ثبت ")+label} onClose={finish}>
      <div className="sheet-body">
        {writable ? <SalesForm onSave={async values=>{await mutate(company?"company_save":"contact_save",{...values,id:edit?.id});finish();}}>
          {company?<Fields record={edit} items={[["name","نام شرکت",undefined,true],["industry","حوزهٔ فعالیت"],["website","وب‌سایت","url"],["city","شهر"],["size_label","اندازهٔ تیم"],["notes","یادداشت","textarea"]]}/>
            :<><Fields record={edit} items={[["full_name","نام کامل",undefined,true],["email","ایمیل","email"],["phone","تلفن","tel"],["position","سمت"],["notes","یادداشت","textarea"]]}/><RecordPicker section="companies" name="company_id" label="شرکت" value={(edit as Contact|null)?.company_id}/></>}
        </SalesForm>:<dl className="sales-details">{edit&&Object.entries({نام:(edit as Company).name,حوزه:(edit as Company).industry,شهر:(edit as Company).city,وب‌سایت:(edit as Company).website,یادداشت:edit.notes}).map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value||"—"}</dd></div>)}</dl>}
        {writable&&edit&&<div className="detail-section">{confirm?<SalesForm submit={"تأیید حذف "+label} onSave={async()=>{await mutate(company?"company_delete":"contact_delete",{id:edit.id});finish();}}><p>این رکورد حذف می‌شود. در صورت وجود وابستگی الزامی، حذف انجام نمی‌شود.</p><button type="button" className="text-button" onClick={()=>setConfirm(false)}>انصراف</button></SalesForm>:<button className="button danger" onClick={()=>setConfirm(true)}>حذف {label}</button>}</div>}
      </div>
    </Sheet>}
  </section>;
}

function Timeline({items,conversations=[],role,changed}:{items:Activity[];conversations?:Contact360["conversations"];role:Role;changed:()=>void}) {
  const [error,setError]=useState("");
  const [busy,setBusy]=useState<string>();
  const day=tehranDay();
  const timeline=[
    ...items.map(item=>({item,at:item.created_at})),
    ...conversations.map(chat=>({chat,at:chat.updated_at})),
  ];
  if(conversations.length)timeline.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
  return <><Notice error>{error}</Notice>{timeline.length?<ol className="sales-timeline">{timeline.map(event=>{
    if("chat" in event){
      const chat=event.chat;
      return <li key={chat.id}><details><summary>گفتگوی {sourceLabel[chat.channel]||chat.channel} · {faNumber(chat.messages.length)} پیام <time>{dateLabel(chat.updated_at,true)}</time></summary>
        <div className="thread-list">{chat.messages.map((m,i)=><article key={i} className={"thread-message "+(m.role==="user"?"":"thread-advisor")}><div><b>{m.role==="user"?"مشتری":m.role==="assistant"?"دستیار":"مشاور"}</b><time>{dateLabel(m.created_at,true)}</time></div><p dir="auto">{m.content}</p></article>)}</div>
        <Link className="text-button" href={"/admin?view=inbox&id="+chat.id}>باز کردن در صندوق گفتگو</Link>
      </details></li>;
    }
    const item=event.item;
    const today=item.due_at&&tehranDay(new Date(item.due_at))===day;
    const overdue=item.due_at && new Date(item.due_at).getTime()<Date.now();
    return <li key={item.id} className={item.done_at?"activity-done":overdue?"activity-overdue":today?"activity-today":""}>
      <div className="sales-inline"><Pill>{activityLabel[item.type]||item.type}</Pill><strong>{item.title}</strong><time>{dateLabel(item.due_at||item.created_at,true)}</time></div>
      {(item.contact||item.deal)&&<small>{[item.contact,item.deal].filter(Boolean).join(" · ")}</small>}
      {item.body&&<p className="prewrap" dir="auto">{item.body}</p>}
      {!["stage_change","lead"].includes(item.type)&&canEdit(role)&&<label className="sales-check"><input type="checkbox" checked={Boolean(item.done_at)} disabled={busy===item.id} onChange={async(event)=>{
        const done=event.target.checked;setError("");setBusy(item.id);
        try {await mutate("activity_done",{id:item.id,done});changed();} catch(err){setError((err as Error).message);} finally{setBusy(undefined);}
      }}/> انجام شد</label>}
    </li>;
  })}</ol>:<Empty>فعالیتی ثبت نشده است.</Empty>}</>;
}

function ActivityForm({contact,deal,done}:{contact?:string;deal?:string;done:()=>void}) {
  return <SalesForm onSave={async({due_at,...values})=>{
    await mutate("activity_save",{...values,contact_id:contact||values.contact_id,deal_id:deal||values.deal_id,due_at:due_at ? new Date(due_at).toISOString() : null});done();
  }} submit="ثبت فعالیت">
    {!contact&&<RecordPicker name="contact_id" label="مخاطب" section="contacts" required/>}
    {!deal&&<RecordPicker name="deal_id" label="معامله (اختیاری)" section="deals"/>}
    <div className="form-grid"><label>نوع فعالیت<select name="type">{Object.entries(activityLabel).slice(0,4).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
      <label>سررسید به وقت دستگاه<input type="datetime-local" name="due_at" dir="ltr"/></label></div>
    <Fields items={[["title","عنوان",undefined,true],["body","شرح فعالیت","textarea"]]}/>
  </SalesForm>;
}

function ContactSheet({id,role,close}:{id:string;role:Role;close:()=>void}) {
  const [rev,setRev]=useState(0);
  const [form,setForm]=useState(false);
  const state=useSales<Contact360>("contact",{id},rev);
  const data=state.data;
  const stageState=useSales<Board>("deals");
  const changed=()=>setRev(n=>n+1);
  return <Sheet title={data?.full_name||"پروندهٔ مخاطب"} onClose={close} wide><div className="sheet-body form-stack">
    {!data?<Feedback state={state}/>:<>
      <div className="sales-inline"><Pill>{sourceLabel[data.source]}</Pill>{data.company&&<span><Building2 size={16}/> {data.company}</span>}
        {data.email&&<bdi>{data.email}</bdi>}{data.phone&&<bdi>{data.phone}</bdi>}{data.position&&<span>{data.position}</span>}</div>
      {data.notes&&<p className="prewrap">{data.notes}</p>}
      <section className="detail-section form-stack"><h3>خلاصهٔ پرونده</h3>
        {data.ai_summary?.length ? <><ul>{data.ai_summary.map((line,i)=><li key={i}>{line}</li>)}</ul><small>{dateLabel(data.ai_summary_at,true)}</small></>:<Empty>خلاصه‌ای ثبت نشده است.</Empty>}
        {canEdit(role)&&<AiButton action="ai_summary" id={id} label="خلاصه با هوش مصنوعی" onDone={changed}/>}
      </section>
      <section className="detail-section form-stack"><div className="detail-heading"><h3>معاملات</h3>{canEdit(role)&&<Link className="text-button" href={"/admin/crm/deals?contact="+id}>ساخت معامله</Link>}</div>{data.deals.length?<ul className="mini-list">{data.deals.map(d=><li key={d.id}><Link className="text-button" href={"/admin/crm/deals?id="+d.id}>{d.title}</Link><span><Pill>{stageState.data?.stages.find(s=>s.key===d.stage_key)?.label_fa||d.stage_key}</Pill> {money(d.amount_toman)}</span></li>)}</ul>:<Empty/>}</section>
      <section className="detail-section form-stack"><div className="detail-heading"><h3>خط زمانی مخاطب</h3>{canEdit(role)&&<button className="button secondary" onClick={()=>setForm(!form)}>{form?"بستن فرم":"ثبت فعالیت"}</button>}</div>
        {form&&<ActivityForm contact={id} done={()=>{setForm(false);changed();}}/>}
        <Timeline items={data.timeline} conversations={data.conversations} role={role} changed={changed}/>
      </section>
    </>}
  </div></Sheet>;
}

export function Activities({role,initialState=""}:{role:Role;initialState?:string}) {
  const [rev,setRev]=useState(0);
  const [page,setPage]=useState(0);
  const [type,setType]=useState("");
  const [filter,setFilter]=useState(initialState);
  const [add,setAdd]=useState(false);
  const state=useSales<Activity[]>("activities",{type,state:filter,offset:page*50},rev);
  const changed=()=>setRev(n=>n+1);
  return <div className="form-stack">
    <div className="panel table-toolbar"><label>نوع <select value={type} onChange={e=>{setType(e.target.value);setPage(0);}}><option value="">همه</option>{Object.entries(activityLabel).slice(0,5).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
      <label>وضعیت <select value={filter} onChange={e=>{setFilter(e.target.value);setPage(0);}}><option value="">همه</option><option value="pending">در انتظار</option><option value="today">امروز</option><option value="overdue">عقب‌افتاده</option><option value="done">انجام شده</option></select></label>
      {canEdit(role)&&<button className="button primary" onClick={()=>setAdd(true)}><Plus size={18}/> ثبت فعالیت</button>}</div>
    <div className="panel sales-panel">{state.data?<Timeline items={state.data.slice(0,50)} role={role} changed={changed}/>:<Feedback state={state}/>}
      <PageButtons page={page} next={Boolean(state.data&&state.data.length>50)} setPage={setPage}/>
    </div>
    {add&&<Sheet title="ثبت فعالیت" onClose={()=>setAdd(false)}><div className="sheet-body"><ActivityForm done={()=>{setAdd(false);changed();}}/></div></Sheet>}
  </div>;
}

function DealSheet({id,role,close,changed,stages,move,contactId}:{id:string|null;role:Role;close:()=>void;changed:()=>void;stages:Stage[];move:(deal:Deal,stage:string)=>void;contactId?:string}) {
  const [rev,setRev]=useState(0);
  const [activity,setActivity]=useState(false);
  const state=useSales<Deal>("deal",{id},rev,Boolean(id));
  const data=state.data;
  const refresh=()=>{setRev(n=>n+1);changed();};
  return <Sheet title={data?.title||"معاملهٔ جدید"} onClose={close} wide><div className="sheet-body form-stack">
    {id&&!data?<Feedback state={state}/>:<>
      {canEdit(role)&&<SalesForm onSave={async values=>{await mutate("deal_save",{...values,id:id||undefined,contact_id:data?.contact_id||values.contact_id,amount_toman:Number(values.amount_toman)});refresh();if(!id)close();}}>
        {data?<p>مخاطب <Link className="text-button" href={"/admin/crm/contacts?id="+data.contact_id}>{data.contact}</Link></p>:<RecordPicker section="contacts" name="contact_id" label="مخاطب" value={contactId} required/>}
        <Fields record={data} items={[["title","عنوان",undefined,true],["amount_toman","مبلغ به تومان","number",true],["expected_close","تاریخ بستن مورد انتظار","date"]]}/>
      </SalesForm>}
      {data&&<><div className="detail-section form-stack"><div className="sales-inline"><Pill>{stages.find(s=>s.key===data.stage_key)?.label_fa}</Pill><span>{money(data.amount_toman)}</span><time>{dateLabel(data.expected_close)}</time></div>
        {data.lost_reason&&<p className="prewrap">{data.lost_reason}</p>}
        {canEdit(role)&&<label>مرحلهٔ معامله<select value={data.stage_key} onChange={e=>move(data,e.target.value)}>{stages.map(s=><option key={s.key} value={s.key}>{s.label_fa}</option>)}</select></label>}
        {canEdit(role)&&<div className="sales-inline">
          <Link className="text-button" href={`/admin/crm/proposals?contact=${data.contact_id}&deal=${data.id}`}>ساخت پروپوزال</Link>
          <Link className="text-button" href={`/admin/crm/contracts?contact=${data.contact_id}&deal=${data.id}`}>ساخت قرارداد</Link>
        </div>}
        <h3>اقدام بعدی</h3>{data.ai_next_action&&<p>{data.ai_next_action}</p>}{canEdit(role)&&<AiButton id={data.id} action="ai_next_action" label="پیشنهاد اقدام بعدی" onDone={refresh}/>}
      </div>
      <section className="detail-section form-stack"><div className="detail-heading"><h3>فعالیت‌های اخیر</h3>{canEdit(role)&&<button className="button secondary" onClick={()=>setActivity(!activity)}>{activity?"بستن فرم":"ثبت فعالیت"}</button>}</div>
        {activity&&<ActivityForm contact={data.contact_id} deal={data.id} done={()=>{setActivity(false);refresh();}}/>}
        <Timeline items={data.recent||[]} role={role} changed={refresh}/>
      </section></>}
    </>}
  </div></Sheet>;
}

export function Deals({role,initialId,contactId}:{role:Role;initialId?:string;contactId?:string}) {
  const [rev,setRev]=useState(0);
  const [query,setQuery]=useState("");
  const [page,setPage]=useState(0);
  const [active,setActive]=useState<string|null|undefined>(initialId||(contactId&&canEdit(role)?null:undefined));
  const [optimistic,setOptimistic]=useState<Record<string,string>>({});
  const [target,setTarget]=useState<Deal>();
  const [error,setError]=useState("");
  const [dragging,setDragging]=useState("");
  const state=useSales<Board>("deals",{q:query,offset:page*150},rev);
  const board=state.data;
  useEffect(()=>{
    if(!board||state.loading)return;
    setOptimistic(old=>{
      const next=Object.fromEntries(Object.entries(old).filter(([id,stage])=>board.rows.some(deal=>deal.id===id&&deal.stage_key!==stage)));
      return Object.keys(next).length===Object.keys(old).length?old:next;
    });
  },[board,state.loading]);
  const writable=canEdit(role);
  const refresh=()=>setRev(n=>n+1);
  async function move(deal:Deal,next:string,reason="") {
    if (deal.stage_key===next || optimistic[deal.id]) return;
    if (next==="lost"&&!reason) {setTarget(deal);return;}
    setError("");setOptimistic(old=>({...old,[deal.id]:next}));
    try {await mutate("deal_move",{id:deal.id,stage:next,expected:deal.stage_key,reason});refresh();setTarget(undefined);setActive(undefined);}
    catch(err){
      setOptimistic(old=>Object.fromEntries(Object.entries(old).filter(([id])=>id!==deal.id)));
      setError((err as Error).message);if(reason)throw err;
    }
  }
  return <div className="form-stack">
    <div className="panel table-toolbar"><SearchBox label="جست‌وجوی معامله" onSearch={q=>{setQuery(q);setPage(0);}}/>
      {writable&&<button className="button primary" onClick={()=>setActive(null)}><Plus size={18}/> معاملهٔ جدید</button>}</div>
    <Notice error>{error}</Notice>
    {board?<><div className="sales-board" aria-label="کانبان معاملات">{board.stages.map(stage=>{
      const deals=board.rows.slice(0,150).filter(d=>(optimistic[d.id]||d.stage_key)===stage.key);
      return <section className="sales-column" key={stage.key} onDragOver={event=>{if(writable&&dragging)event.preventDefault();}} onDrop={event=>{
        event.preventDefault();const deal=board.rows.find(row=>row.id===event.dataTransfer.getData("text/plain"));if(deal&&writable)void move(deal,stage.key);setDragging("");
      }}>
        <header><h2>{stage.label_fa}</h2><span>{money(board.totals[stage.key]||0)}</span></header>
        {deals.map(deal=><article className="panel deal-card" key={deal.id} draggable={writable&&!optimistic[deal.id]} onDragStart={e=>{e.dataTransfer.setData("text/plain",deal.id);setDragging(deal.id);}} onDragEnd={()=>setDragging("")}>
          <button className="row-link" onClick={()=>setActive(deal.id)}>{deal.title}</button><small>{[deal.contact,deal.company].filter(Boolean).join(" · ")}</small><strong>{money(deal.amount_toman)}</strong>
          <small>{faNumber(Math.max(0,Math.floor((Date.now()-Date.parse(deal.stage_entered_at))/86400000)))} روز در این مرحله</small>
          {deal.expected_close&&<small>تاریخ هدف {dateLabel(deal.expected_close)}</small>}
          {deal.ai_next_action&&<small className="prewrap">{deal.ai_next_action}</small>}
          {writable&&<select aria-label={"مرحلهٔ "+deal.title} value={optimistic[deal.id]||deal.stage_key} disabled={Boolean(optimistic[deal.id])} onChange={e=>void move(deal,e.target.value)}>{board.stages.map(s=><option key={s.key} value={s.key}>{s.label_fa}</option>)}</select>}
        </article>)}{!deals.length&&<p className="muted">معامله‌ای در این ستون نیست.</p>}
      </section>;
    })}</div><PageButtons page={page} next={board.rows.length>150} setPage={setPage}/></>:<Feedback state={state}/>}
    {active!==undefined&&!target&&<DealSheet key={active||"new"} id={active} role={role} stages={board?.stages||[]} move={(deal,stage)=>void move(deal,stage)} changed={refresh} close={()=>setActive(undefined)} contactId={contactId}/>}
    {target&&<Sheet title="علت از دست رفتن معامله" onClose={()=>setTarget(undefined)}><div className="sheet-body">
      <SalesForm submit="ثبت نتیجهٔ معامله" onSave={values=>move(target,"lost",values.reason.trim())}><label>علت<textarea name="reason" required minLength={2} maxLength={1000}/></label></SalesForm>
    </div></Sheet>}
  </div>;
}

const monthFormat=new Intl.DateTimeFormat("fa-IR-u-nu-latn",{year:"numeric",month:"numeric",timeZone:"Asia/Tehran"});
const monthName=new Intl.DateTimeFormat("fa-IR",{year:"2-digit",month:"short",timeZone:"Asia/Tehran"});
function monthKey(date:Date) {
  const parts=monthFormat.formatToParts(date);
  return parts.find(p=>p.type==="year")?.value+"-"+parts.find(p=>p.type==="month")?.value;
}
function revenueMonths(report:Report) {
  const slots=new Map<string,{label:string;amount:number}>();
  const now=new Date();
  for(let i=0;i<380&&slots.size<12;i++){
    const date=new Date(now.getTime()-i*86400000);
    const key=monthKey(date);
    if(!slots.has(key))slots.set(key,{label:monthName.format(date),amount:0});
  }
  for(const row of report.revenue) {
    const month=slots.get(monthKey(new Date(row.day+"T12:00:00Z")));
    if(month)month.amount+=Number(row.amount);
  }
  return [...slots.values()].reverse();
}
function Bars({title,items,toman=false,percent=false}:{title:string;items:{label:string;amount:number}[];toman?:boolean;percent?:boolean}) {
  const max=Math.max(1,...items.map(i=>i.amount));
  return <section className="panel sales-panel sales-report"><h2>{title}</h2>{items.length?<dl>{items.map(row=><div key={row.label}><dt>{row.label}</dt><dd><meter aria-label={row.label} min={0} max={max} value={row.amount}/><span>{toman?money(row.amount):faNumber(row.amount)}{percent&&" · "+faNumber(Math.round(row.amount/max*100))+"٪"}</span></dd></div>)}</dl>:<Empty/>}</section>;
}
export function Reports() {
  const state=useSales<Report>("report");
  const data=state.data;
  if(!data)return <Feedback state={state}/>;
  return <div className="sales-reports">
    <Bars title="قیف فروش" percent items={[{label:"درخواست",amount:data.leads},{label:"تبدیل به مخاطب",amount:data.converted},{label:"معامله",amount:data.withDeal},{label:"جلسه یا مراحل بعد",amount:data.withMeeting},{label:"معاملهٔ موفق",amount:data.withWin}]}/>
    <Bars title="ارزش معامله به تفکیک مرحله" items={data.totals} toman/>
    <Bars title="درخواست به تفکیک منبع" items={data.sources.map(s=>({label:sourceLabel[s.source]||s.source,amount:s.amount}))}/>
    <Bars title="درآمد معاملات موفق در ۱۲ ماه شمسی" items={revenueMonths(data)} toman/>
  </div>;
}
export function Overdue({rev}:{rev:number}) {
  const state=useSales<{count:number}>("overdue",{},rev);
  if(!state.data)return null;
  return <Link className="panel sales-overdue" href="/admin/crm/activities?state=overdue">
    {state.data.count?<Clock3 size={22}/>:<CircleCheck size={22}/>}<span>وظایف عقب‌افتاده</span><strong>{faNumber(state.data.count)}</strong>
  </Link>;
}
