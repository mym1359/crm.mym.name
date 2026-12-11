"use client";
import { useCopy } from "@/components/locale";
import { useState } from "react";
import { Plus, Send, Sparkles } from "lucide-react";
import { Empty, Notice, Pill, Sheet } from "@/components/ui";
import { docStatus, type Campaign, type CampaignEmail } from "@/lib/sales/types";
import { runSalesAI } from "@/app/admin/crm/ai-actions";
import { sendCampaignEmail } from "@/app/admin/crm/mail-actions";
import { segments } from "@/lib/sales/segments";
import type { Role } from "@/lib/domain";
import { canEdit, Feedback, mutate, PageButtons, SalesForm, useSales } from "./common";

export function Campaigns({role}:{role:Role}) {
  const { t, formatNumber }=useCopy();
  const [id,setId]=useState<string>();
  const [add,setAdd]=useState(false);
  const [rev,refresh]=useState(0);
  const [page,setPage]=useState(0);
  const state=useSales<Campaign[]>("campaigns",{offset:page*50},rev);
  if(id)return <CampaignDetail id={id} role={role} close={()=>{setId(undefined);refresh(n=>n+1);}}/>;
  return <section className="panel list-panel">
    <div className="table-toolbar">{canEdit(role)&&<button className="button primary" onClick={()=>setAdd(true)}><Plus size={18}/> {t("کمپین جدید")}</button>}</div>
    {state.data?.length?<div className="table-scroll"><table><thead><tr><th>{t("کمپین")}</th><th>{t("گروه مخاطب")}</th><th>{t("ارسال‌شده")}</th><th>{t("وضعیت")}</th></tr></thead>
      <tbody>{state.data.slice(0,50).map(c=><tr key={c.id}><td><button className="row-link" onClick={()=>setId(c.id)}>{c.name}</button></td><td>{t(segments[c.segment_key as keyof typeof segments]?.label||c.segment_key)}</td><td>{t("{0} از {1}",formatNumber(c.sent||0),formatNumber(c.recipients||0))}</td><td><Pill>{docStatus[c.status]}</Pill></td></tr>)}</tbody>
    </table></div>:<Feedback state={state} empty/>}
    <PageButtons page={page} next={Boolean(state.data&&state.data.length>50)} setPage={setPage}/>
    {add&&<Sheet title={t("کمپین جدید")} onClose={()=>setAdd(false)}><div className="sheet-body">
      <SalesForm submit={t("آماده‌سازی گیرندگان")} onSave={async values=>{const id=await mutate<string>("campaign_create",values);setAdd(false);setId(id);}}>
        <label>{t("نام کمپین")}<input name="name" minLength={2} maxLength={160} required/></label>
        <label>{t("گروه مخاطب")}<select name="segment" required>{Object.entries(segments).map(([id,s])=><option key={id} value={id}>{t(s.label)} · {t(s.detail)}</option>)}</select></label>
        <label>{t("هدف کمپین")}<textarea name="goal" rows={3} minLength={3} maxLength={1000} required/></label>
        <p className="muted">{t("حداکثر ۲۰ گیرندهٔ دارای ایمیل وارد فهرست بازبینی می‌شوند.")}</p>
      </SalesForm>
    </div></Sheet>}
  </section>;
}
function CampaignDetail({id,role,close}:{id:string;role:Role;close:()=>void}) {
  const { t, formatNumber }=useCopy();
  const [rev,refresh]=useState(0);
  const [busy,setBusy]=useState(false);
  const [selected,setSelected]=useState<string>();
  const [progress,setProgress]=useState("");
  const [errors,setErrors]=useState<string[]>([]);
  const state=useSales<Campaign>("campaign",{id},rev);
  const c=state.data;
  const items=c?.emails||[];
  const item=items.find(r=>r.id===selected);
  const writable=canEdit(role);
  const canSend=role==="owner"||role==="admin";
  async function generate(ids:CampaignEmail[]) {
    setBusy(true);setErrors([]);
    for(let i=0;i<ids.length;i++){
      const row=ids[i];
      setProgress(t("در حال تولید {0} از {1}", formatNumber(i+1), formatNumber(ids.length)));
      try {
        const response=await runSalesAI({action:"ai_campaign",id:row.id,campaignId:id});
        if(response.error)throw new Error(response.error);
      }catch(error){setErrors(old=>[...old,row.to_name+" · "+(error as Error).message]);}
    }
    setProgress(t("تولید پیش‌نویس‌ها پایان یافت."));setBusy(false);refresh(n=>n+1);
  }
  async function send(rows:CampaignEmail[]) {
    if(!window.confirm(t("ارسال ایمیل تأییدشده برای {0} گیرنده انجام شود؟", formatNumber(rows.length))))return;
    setBusy(true);setErrors([]);
    for(let i=0;i<rows.length;i++){
      setProgress(t("در حال ارسال {0} از {1}", formatNumber(i+1), formatNumber(rows.length)));
      const row=rows[i];
      try{const response=await sendCampaignEmail({id:row.id,campaignId:id});if(response.error)throw new Error(response.error);}
      catch(error){setErrors(old=>[...old,row.to_name+" · "+(error as Error).message]);}
    }
    setBusy(false);setProgress(t("پردازش ارسال‌ها پایان یافت."));refresh(n=>n+1);
  }
  const pending=items.filter(row=>row.status==="pending");
  const ready=items.filter(row=>row.status==="ready");
  return <section className="panel sales-panel form-stack">
    <div className="detail-heading"><h2>{c?.name||t("کمپین")}</h2><button className="text-button" onClick={close}>{t("بازگشت به فهرست")}</button></div>
    {c&&<><p>{c.goal}</p><div className="sales-inline">
      {writable&&Boolean(pending.length)&&<button className="button secondary" disabled={busy} onClick={()=>void generate(pending)}><Sparkles size={16}/> {t("تولید همهٔ پیش‌نویس‌های باقی‌مانده")}</button>}
      {canSend&&Boolean(ready.length)&&<button className="button primary" disabled={busy} onClick={()=>void send(ready)}><Send size={16}/> {t("ارسال ایمیل‌های تأییدشده")}</button>}
    </div></>}
    <Notice>{progress}</Notice>{errors.map((error,i)=><Notice error key={i}>{error}</Notice>)}
    {!c?<Feedback state={state}/>:items.length?<div className="table-scroll"><table><thead><tr><th>{t("گیرنده")}</th><th>{t("موضوع ایمیل")}</th><th>{t("وضعیت")}</th><th>{t("عملیات")}</th></tr></thead>
      <tbody>{items.map(row=><tr key={row.id}><td>{row.to_name}<small className="table-company"><bdi>{row.to_email}</bdi></small></td><td>{row.subject||"—"}</td><td><Pill>{docStatus[row.status]}</Pill></td><td className="sales-inline">
        <button className="text-button" disabled={busy} onClick={()=>setSelected(row.id)}>{writable?t("بازبینی"):t("مشاهده")}</button>
        {writable&&["pending","drafted","failed"].includes(row.status)&&<button className="text-button" disabled={busy} onClick={()=>void generate([row])}>{t("تولید پیش‌نویس")}</button>}
        {canSend&&["ready","failed"].includes(row.status)&&<button className="text-button" disabled={busy} onClick={()=>void send([row])}>{t("ارسال")}</button>}
      </td></tr>)}</tbody></table></div>:<Empty>{t("گیرنده‌ای با ایمیل معتبر در این گروه پیدا نشد.")}</Empty>}
    {item&&<Sheet title={(t("بازبینی پیام برای")+" ")+item.to_name} onClose={()=>setSelected(undefined)}><div className="sheet-body form-stack">
      <p><bdi>{item.to_email}</bdi></p>
      {writable&&item.status!=="sent"?<>
        <SalesForm submit={t("ذخیرهٔ بازبینی")} onSave={async values=>{
          await mutate("campaign_edit",{id:item.id,subject:values.subject,body:values.body,approve:values.approve==="on"});setSelected(undefined);refresh(n=>n+1);
        }}>
          <label>{t("موضوع")}<input name="subject" required minLength={2} maxLength={160} defaultValue={item.subject||""}/></label>
          <label>{t("متن پیام")}<textarea name="body" required rows={8} maxLength={2500} defaultValue={item.body_text||""}/></label>
          <label className="sales-check"><input name="approve" type="checkbox" defaultChecked={item.status==="ready"}/> {t("این پیام را برای ارسال به همین گیرنده تأیید می‌کنم.")}</label>
        </SalesForm>
        {item.status!=="skipped"&&<SalesForm submit={t("کنار گذاشتن گیرنده")} onSave={async()=>{await mutate("campaign_skip",{id:item.id});setSelected(undefined);refresh(n=>n+1);}}/>}
      </>:<><h3>{item.subject||t("پیش‌نویس موجود نیست")}</h3><p className="prewrap">{item.body_text}</p></>}
    </div></Sheet>}
  </section>;
}
