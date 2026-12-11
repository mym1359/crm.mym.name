"use client";
import { LanguageSwitch, useCopy } from "@/components/locale";
import { useEffect, useRef, useState } from "react";
import { Download, FileCheck2 } from "lucide-react";
import { Brand, Notice, Pill } from "@/components/ui";
import { markDocumentView, respondDocument, sendAcceptedCopy } from "@/app/proposal/actions";
import { docStatus, type ProposalBody, type PublicDocument } from "@/lib/sales/types";
import { DocumentPreview, downloadDocument, type DocumentPreviewHandle } from "./document-preview";
import { SalesForm } from "./common";

export function PublicDocumentPage({initial,token}:{initial:PublicDocument;token:string}) {
  const { t, dateLabel, money }=useCopy();
  const [doc,setDoc]=useState(initial);
  const [choice,setChoice]=useState("");
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [copied,setCopied]=useState(initial.copy_sent);
  const viewed=useRef(false);
  const preview=useRef<DocumentPreviewHandle>(null);
  const proposal=doc.kind==="proposal";
  const canRespond=["sent","viewed"].includes(doc.status)&&!doc.expired;
  const options=proposal?(doc.body as ProposalBody).options:[];
  useEffect(()=>{
    // Count once per mounted page. Server rendering and link previews do not
    // change the document's status.
    if(viewed.current)return;
    viewed.current=true;
    void markDocumentView(initial.kind,token).catch(()=>{});
  },[initial.kind,token]);

  async function emailCopy(accepted:PublicDocument) {
    if(!preview.current)throw new Error(t("نمایشگر سند هنوز آماده نیست."));
    const blob=await preview.current.pdf(accepted);
    const form=new FormData();form.set("token",token);form.set("pdf",blob,accepted.number+".pdf");
    const result=await sendAcceptedCopy(form);
    if(result.error)throw new Error(result.error);
    setCopied(true);setMessage(t("نسخهٔ تأییدشده برای نشانی‌های ثبت‌شده ارسال شد."));
  }
  return <main className="public-sales-document">
    <header className="public-doc-header"><Brand/><div className="sales-inline"><LanguageSwitch/><Pill>{docStatus[doc.status]||doc.status}</Pill></div></header>
    <div className="panel sales-panel form-stack"><div className="detail-heading"><div><p className="muted">{proposal?t("پیشنهاد همکاری"):t("قرارداد خدمات مشاوره")} <bdi>{doc.number}</bdi></p><h1>{doc.title}</h1></div>
      <button className="button secondary" disabled={busy} onClick={async()=>{
        setBusy(true);setError("");try {await downloadDocument(preview.current,doc);}catch(e){setError((e as Error).message);}finally{setBusy(false);}
      }}><Download size={17}/> {busy?t("در حال آماده‌سازی…"):t("دانلود PDF")}</button></div>
      <Notice error>{error}</Notice><Notice>{message}</Notice>
      {doc.expired&&canRespond===false&&["sent","viewed"].includes(doc.status)&&<Notice>{t("مهلت پاسخ این پیشنهاد به پایان رسیده است.")}</Notice>}
      {doc.responded_at&&<p><FileCheck2 size={17}/> {doc.responder_name} · {dateLabel(doc.responded_at,true)}{doc.selected_option&&<> · {options.find(p=>p.id===doc.selected_option)?.name}</>}</p>}
      <DocumentPreview doc={doc} ref={preview} variant="page"/>
    </div>
    {canRespond&&<section className="panel sales-panel form-stack"><h2>{proposal?t("پاسخ به پیشنهاد"):t("تأیید قرارداد")}</h2>
      <SalesForm submit={proposal?t("ثبت پاسخ"):t("ثبت تأیید قرارداد")} onSave={async values=>{
        setError("");setMessage("");
        const response=await respondDocument(doc.kind,token,{name:values.name,status:proposal?values.status:"accepted",option:values.option,comment:values.comment,agreed:values.agreed==="on"});
        if(response.error)throw new Error(response.error);
        const {doc:updated,notice}=response.data as {doc:PublicDocument;notice?:string};
        setDoc(updated);setMessage(notice||(proposal?t("پاسخ شما ثبت شد."):t("تأیید شما ثبت شد.")));
        if(!proposal){
          setBusy(true);
          try {await emailCopy(updated);}catch(e){setError((e as Error).message);}finally{setBusy(false);}
        }
      }}>
        <label>{t("نام و نام خانوادگی")}<input name="name" autoComplete="name" minLength={2} maxLength={160} required/></label>
        {proposal?<><label>{t("پاسخ شما")}<select name="status" value={choice} onChange={event=>setChoice(event.target.value)} required><option value="">{t("انتخاب کنید")}</option><option value="approved">{t("تأیید و انتخاب بسته")}</option><option value="changes_requested">{t("درخواست تغییر")}</option><option value="declined">{t("رد پیشنهاد")}</option></select></label>
          {choice==="approved"&&<label>{t("بستهٔ انتخابی")}<select name="option" required><option value="">{t("انتخاب کنید")}</option>{options.map(p=><option key={p.id} value={p.id}>{p.name} · {money(p.price)}</option>)}</select></label>}
          <label>{choice==="changes_requested"?t("توضیح تغییر موردنیاز"):t("یادداشت (اختیاری)")}<textarea name="comment" rows={3} maxLength={4000} required={choice==="changes_requested"}/></label>
        </>:<><label className="sales-check"><input name="agreed" type="checkbox" required/> {t("متن این نسخه را خوانده‌ام و آن را تأیید می‌کنم.")}</label><small>{t("نام، زمان تأیید و نشانی شبکهٔ ثبت‌شده در رسید قرارداد درج می‌شوند. پیوند سند را خصوصی نگه دارید.")}</small></>}
      </SalesForm>
    </section>}
    {!proposal&&doc.status==="accepted"&&!copied&&<section className="panel sales-panel"><button className="button secondary" disabled={busy} onClick={async()=>{
      setBusy(true);setError("");try{await emailCopy(doc);}catch(e){setError((e as Error).message);}finally{setBusy(false);}
    }}>{t("ارسال نسخهٔ تأییدشده با ایمیل")}</button></section>}
    {proposal&&Boolean(doc.comments?.length)&&<section className="panel sales-panel"><h2>{t("گفتگو دربارهٔ پیشنهاد")}</h2><ol className="sales-timeline">{doc.comments?.map(comment=><li key={comment.id}><b>{comment.author==="client"?t("مشتری"):"MYM"}</b> <time>{dateLabel(comment.created_at,true)}</time><p className="prewrap">{comment.body}</p></li>)}</ol></section>}
  </main>;
}
