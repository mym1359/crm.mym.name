"use client";
import { LocaleLink as Link, useCopy } from "@/components/locale";
import { useState } from "react";
import type { LeadDetail } from "@/lib/domain";
import { type LeadMeta } from "@/lib/sales/types";
import { Notice, Pill } from "@/components/ui";
import { mutate, SalesForm, useSales } from "./common";
import { AiButton } from "./intelligence";

export function LeadTools({lead,writable,changed}:{lead:LeadDetail;writable:boolean;changed:()=>void}) {
  const { t, formatNumber, dateLabel }=useCopy();
  const [rev,refresh]=useState(0);
  const [converting,setConverting]=useState(false);
  const [deal,setDeal]=useState(true);
  const [content,setContent]=useState("");
  const [message,setMessage]=useState("");
  const {data,error}=useSales<LeadMeta>("lead_meta",{id:lead.id},rev);
  const update=()=>{refresh(n=>n+1);changed();};
  return <section className="detail-section form-stack">
    <h3>{t("پروندهٔ همکاری")}</h3>
    <Notice error>{error}</Notice><Notice>{message}</Notice>
    {data?.contact_id?<div className="sales-inline"><Pill stage="won">{t("تبدیل‌شده")}</Pill><Link className="button secondary" href={"/admin/crm/contacts?id="+data.contact_id}>{t("باز کردن پروندهٔ مخاطب")}</Link></div>:
      writable&&data&&<button className="button secondary" onClick={()=>setConverting(!converting)}>{converting?t("بستن فرم تبدیل"):t("تبدیل به مخاطب")}</button>}
    {writable&&converting&&!data?.contact_id&&<SalesForm submit={t("تأیید تبدیل درخواست")} onSave={async values=>{
      await mutate("lead_convert",{id:lead.id,name:values.name,company:values.company,email:values.email,create_deal:deal,amount_toman:Number(values.amount_toman||0)});
      setConverting(false);setMessage(t("درخواست به پروندهٔ مخاطب پیوند داده شد."));update();
    }}><div className="form-grid"><label>{t("نام مخاطب")}<input name="name" minLength={2} maxLength={160} required defaultValue={lead.name}/></label>
      <label>{t("شرکت")}<input name="company" maxLength={160} defaultValue={lead.company}/></label><label>{t("ایمیل")}<input type="email" name="email" dir="ltr" maxLength={254} defaultValue={lead.contact.includes("@")?lead.contact:""}/></label></div>
      <label className="sales-check"><input type="checkbox" checked={deal} onChange={e=>setDeal(e.target.checked)}/> {t("برای این درخواست معامله ایجاد شود.")}</label>
      {deal&&<label>{t("برآورد اولیه به تومان")}<input type="number" name="amount_toman" min={0} max={999999999999999} defaultValue={0}/></label>}
    </SalesForm>}
    {data?.ai_score!=null&&<div><Pill stage={data.ai_score>=70?"won":data.ai_score>=40?"review":"closed"}>{formatNumber(data.ai_score)} {t("از ۱۰۰")}</Pill> <small>{dateLabel(data.ai_scored_at,true)}</small><p>{data.ai_score_rationale}</p></div>}
    {writable&&<div className="sales-inline"><AiButton action="ai_score" id={lead.id} label={t("امتیازدهی درخواست")} onDone={update}/>
      <AiButton action="ai_content" id={lead.id} label={t("پیشنهاد محتوا")} onDone={out=>setContent(out.text||"")}/></div>}
    {content&&<div className="form-stack"><p className="prewrap">{content}</p><button className="button secondary" onClick={async()=>{try{await navigator.clipboard.writeText(content);setMessage(t("پیام پیگیری کپی شد."));}catch{setMessage(t("متن پیام برای کپی آماده است."));}}}>{t("کپی پیام")}</button></div>}
  </section>;
}
