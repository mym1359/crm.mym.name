"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CircleCheck, ThumbsDown, ThumbsUp, UserRoundPlus } from "lucide-react";
import { adminPost, Busy, Empty, Notice, Pill, Submit, useData } from "@/components/ui";
import { mutate, useSales } from "@/components/sales/common";
import { salesAuditNames } from "@/lib/sales/audit";
import { dateLabel } from "@/lib/sales/types";
import { Pager } from "@/components/leads";
import { roles,showDate } from "@/lib/domain";
import type { Role } from "@/lib/domain";

type Feedback = {message_id:string;conversation_id:string;answer:string;rating:number;comment:string;created_at:string};
type Gap = {id:string;question:string;conversation_id:string;resolved:boolean;created_at:string};
type Member = {id:string;email:string;role:Role;is_active:boolean;last_login_at:string|null};
type Audit = {id:number;email:string|null;action:string;target:string|null;created_at:string};
const actionNames:Record<string,string>={
  track:"ذخیرهٔ پیگیری",new_lead:"ثبت درخواست",note:"ثبت یادداشت",portal_reply:"پاسخ به مشتری",
  portal_status:"تغییر وضعیت پنل مشتری",operator_reply:"پاسخ مشاور",conversation_status:"تغییر وضعیت گفتگو",
  save_document:"ذخیرهٔ منبع",delete_document:"حذف منبع",index_document:"ایندکس منبع",save_setting:"ذخیرهٔ تنظیمات",
  new_prompt:"نسخهٔ جدید پرسونا",activate_prompt:"فعال‌سازی پرسونا",member:"تغییر دسترسی",playground:"آزمایش مدل",
  ...salesAuditNames,
  telegram_broadcast:"درخواست ارسال همگانی",telegram_webhook:"درخواست اتصال وب‌هوک",resolve_gap:"تغییر وضعیت شکاف دانش",
};

export function FeedbackView({role}:{role:Role}) {
  const [kind,setKind]=useState<"feedback"|"gaps">("feedback");
  const [page,setPage]=useState(0);
  const [rev,setRev]=useState(0);
  const [status,setStatus]=useState("");
  const [working,setWorking]=useState("");
  const items=useData<(Feedback|Gap)[]>(kind,{offset:String(page*50)},rev);
  const canWrite=["owner","admin","operator"].includes(role);
  return <section className="panel list-panel">
    <header className="panel-heading"><div><h2>بازخورد و بهبود</h2><p>پرسش‌های بی‌جواب و رضایت کاربران را مرور کنید.</p></div>
      <div className="tabs"><button aria-pressed={kind==="feedback"} onClick={()=>{setKind("feedback");setPage(0);}}>بازخوردها</button><button aria-pressed={kind==="gaps"} onClick={()=>{setKind("gaps");setPage(0);}}>شکاف‌های دانش</button></div>
    </header>
    <Notice error>{items.error||status}</Notice>
    {!items.data ? !items.error&&<Busy/> : items.data.length?<ul className="review-list">
      {items.data.slice(0,50).map((item)=>
        "answer" in item?<li key={item.message_id}>
          <div className="detail-heading"><Pill stage={item.rating===1?"won":"closed"}>{item.rating===1?<ThumbsUp size={14}/>:<ThumbsDown size={14}/>} {item.rating===1?"مفید":"نامفید"}</Pill><time>{showDate(item.created_at)}</time></div>
          <p className="prewrap">{item.answer}</p>{item.comment&&<p className="muted">{item.comment}</p>}
          <Link className="text-button" href={"/admin?view=inbox&id="+item.conversation_id}>مشاهدهٔ گفتگو <ArrowLeft size={16}/></Link>
        </li>:<li key={item.id}>
          <div className="detail-heading"><Pill stage={item.resolved?"won":"new"}>{item.resolved?"رسیدگی‌شده":"نیازمند بررسی"}</Pill><time>{showDate(item.created_at)}</time></div>
          <p className="prewrap">{item.question}</p>
          <div className="inline-actions">
            <Link className="text-button" href={"/admin?view=inbox&id="+item.conversation_id}>مشاهدهٔ گفتگو <ArrowLeft size={16}/></Link>
            {canWrite&&<button className="button secondary" disabled={Boolean(working)} onClick={async()=>{
              setWorking(item.id);setStatus("");
              try {await adminPost("resolve_gap",{id:item.id,resolved:!item.resolved});setRev((n)=>n+1);}
              catch(e) {setStatus((e as Error).message);}
              finally {setWorking("");}
            }}><CircleCheck size={16}/>{item.resolved?"بازگرداندن به صف":"ثبت رسیدگی"}</button>}
            {!item.resolved&&<Link className="text-button" href="/admin?view=knowledge">افزودن منبع مرتبط <ArrowLeft size={16}/></Link>}
          </div>
        </li>
      )}</ul>:<Empty/>}
    <Pager page={page} hasNext={(items.data?.length||0)>50} setPage={setPage}/>
  </section>;
}

export function Access({role}:{role:Role}) {
  const [rev,setRev]=useState(0);
  const [page,setPage]=useState(0);
  const [busy,setBusy]=useState(false);
  const [note,setNote]=useState("");
  const [bad,setBad]=useState(false);
  const members=useSales<Member[]>("staff",{},rev);
  const logs=useSales<Audit[]>("staff_audit",{offset:page*50},rev);
  return <div className="view-stack">
    <section className="panel form-panel">
      <header className="panel-heading"><div><h2>دسترسی کاربران</h2><p>نقش را به ایمیلی اختصاص دهید که قبلاً در پنل سایت تأیید شده است.</p></div><UserRoundPlus size={22} className="subtle-icon"/></header>
      <form className="inline-form" onSubmit={async(event)=>{
        event.preventDefault();const form=event.currentTarget;const data=Object.fromEntries(new FormData(form));
        if (data.role==="remove"&&!window.confirm("دسترسی این حساب به CRM حذف شود؟")) return;
        setBusy(true);setNote("");setBad(false);
        try {await adminPost("member",data);setRev((n)=>n+1);setNote("دسترسی به‌روز شد.");form.reset();}
        catch(e) {setBad(true);setNote((e as Error).message);}
        finally {setBusy(false);}
      }}>
        <label className="grow">ایمیل تأییدشده<input name="email" type="email" dir="ltr" required/></label>
        <label>نقش<select name="role" defaultValue="operator">{Object.entries(roles).filter(([id])=>id!=="owner"&&(id!=="admin"||role==="owner")).map(([id,label])=><option key={id} value={id}>{label}</option>)}<option value="remove">حذف دسترسی</option></select></label>
        <Submit busy={busy}>ثبت دسترسی</Submit>
      </form>
      <Notice error={bad}>{note}</Notice><Notice error>{members.error}</Notice>
      <Link href="/admin/account" className="text-button">تنظیم رمز حساب خودم</Link>
      {members.data?<div className="table-scroll"><table><thead><tr><th>حساب</th><th>نقش</th><th>وضعیت</th><th>آخرین ورود</th><th>عملیات</th></tr></thead>
        <tbody>{members.data.map(item=><tr key={item.id}><td><bdi>{item.email}</bdi></td><td>{roles[item.role]}</td>
          <td><Pill stage={item.is_active?"won":"closed"}>{item.is_active?"فعال":"غیرفعال"}</Pill></td><td>{dateLabel(item.last_login_at,true)}</td>
          <td className="sales-inline">{item.role!=="owner"&&(role==="owner"||item.role!=="admin")&&<button className="text-button" disabled={busy} onClick={async()=>{
            if(item.is_active&&!window.confirm("دسترسی این حساب غیرفعال شود؟"))return;
            setBusy(true);setNote("");setBad(false);try{await mutate("staff_active",{id:item.id,active:!item.is_active});setRev(n=>n+1);}
            catch(e){setBad(true);setNote((e as Error).message);}finally{setBusy(false);}
          }}>{item.is_active?"غیرفعال کردن":"فعال کردن"}</button>}
          {item.is_active&&(role==="owner"||!["owner","admin"].includes(item.role))&&<button className="text-button" disabled={busy} onClick={async()=>{
            if(!window.confirm("راهنمای بازیابی رمز برای صاحب این حساب ایمیل شود؟"))return;
            setBusy(true);setNote("");setBad(false);try{await mutate("staff_reset_password",{id:item.id});setNote("راهنمای بازیابی رمز ارسال شد.");setRev(n=>n+1);}
            catch(e){setBad(true);setNote((e as Error).message);}finally{setBusy(false);}
          }}>راهنمای بازیابی رمز</button>}</td></tr>)}</tbody>
      </table></div>:!members.error&&<Busy/>}
    </section>
    <section className="panel list-panel">
      <header className="panel-heading"><div><h2>تاریخچهٔ تغییرات</h2><p>اقدام‌های ثبت‌شدهٔ کاربران پنل</p></div></header>
      <Notice error>{logs.error}</Notice>
      {logs.data?.length?<div className="table-scroll"><table><thead><tr><th>اقدام</th><th>کاربر</th><th>مرجع</th><th>زمان</th></tr></thead>
        <tbody>{logs.data.slice(0,50).map((item)=><tr key={item.id}><td>{actionNames[item.action]||item.action}</td><td><bdi>{item.email||"—"}</bdi></td><td><bdi>{item.target?.slice(0,16)||"—"}</bdi></td><td>{showDate(item.created_at)}</td></tr>)}</tbody>
      </table></div>:logs.loading?<Busy/>:<Empty>تغییری ثبت نشده است.</Empty>}
      <Pager page={page} hasNext={(logs.data?.length||0)>50} setPage={setPage}/>
    </section>
  </div>;
}
