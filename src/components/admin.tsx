"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpLeft, BookOpen, ChevronLeft, CircleUserRound, FlaskConical, Gauge, LayoutDashboard, LogOut, Menu, MessageSquare, Network, Plus, Settings2, ShieldCheck, Sparkles, ThumbsUp, Users, X } from "lucide-react";
import { adminPost, Brand, Busy, External, fetchJson, Notice } from "@/components/ui";
import { Dashboard } from "@/components/dashboard";
import { Leads, LeadSheet, NewLead } from "@/components/leads";
import { InboxView } from "@/components/inbox";
import { Knowledge } from "@/components/knowledge";
import { Channels, Models, Persona, Playground, Security } from "@/components/configuration";
import { Access, FeedbackView } from "@/components/review";
import { roles } from "@/lib/domain";
import type { Role } from "@/lib/domain";

const navigation=[
  {id:"overview",label:"نمای کلی",icon:LayoutDashboard},
  {id:"leads",label:"درخواست‌های مشاوره",icon:Users},
  {id:"inbox",label:"صندوق گفتگو",icon:MessageSquare},
  {id:"knowledge",label:"پایگاه دانش",icon:BookOpen},
  {id:"models",label:"مدل‌ها و بازیابی",icon:Settings2},
  {id:"persona",label:"پرسونای دستیار",icon:Sparkles},
  {id:"feedback",label:"بازخورد و بهبود",icon:ThumbsUp},
  {id:"channels",label:"کانال‌ها",icon:Network},
  {id:"playground",label:"آزمایشگاه",icon:FlaskConical},
  {id:"access",label:"دسترسی کاربران",icon:ShieldCheck},
  {id:"settings",label:"تنظیمات و امنیت",icon:Gauge},
] as const;
const descriptions={
  overview:"درخواست‌های مشاوره، وضعیت پیگیری و عملکرد گفتگوها را یک‌جا ببینید.",
  leads:"درخواست‌های سایت، دستیار و ثبت دستی را تا شروع همکاری دنبال کنید.",
  inbox:"گفتگوهای وب، ویجت و تلگرام را بررسی کنید و در صورت نیاز پاسخ دهید.",
  knowledge:"منابع تأییدشدهٔ MYM را برای پاسخ‌گویی دستیار آماده کنید.",
  models:"مدل پاسخ، بردارسازی و جست‌وجوی معنایی را تنظیم کنید.",
  persona:"لحن، محدوده و رفتار دستیار MYM را مدیریت کنید.",
  feedback:"موارد نیازمند بهبود را برای تکمیل پایگاه دانش پیدا کنید.",
  channels:"نحوهٔ دسترسی مشتریان به دستیار را مدیریت کنید.",
  playground:"قبل از اعمال تنظیمات، پاسخ‌ها و منابع بازیابی‌شده را مقایسه کنید.",
  access:"دسترسی کاربران و تغییرات مدیریتی را بررسی کنید.",
  settings:"مصرف، اتصال‌ها و سیاست نگه‌داری گفتگو را مدیریت کنید.",
};
type User={role:Role;email:string};
type Session={user:User|null;demo:boolean};

export function Admin({view,initialId}:{view?:string;initialId?:string}) {
  const item=navigation.find(({id})=>id===view)??navigation[0];
  const section=item.id;
  const [session,setSession]=useState<Session>();
  const [sessionError,setSessionError]=useState("");
  const [rev,setRev]=useState(0);
  const [menu,setMenu]=useState(false);
  const [newLead,setNewLead]=useState(false);
  const [lead,setLead]=useState(section==="leads"?initialId:undefined);
  const router=useRouter();
  useEffect(()=>{
    const abort=new AbortController();
    fetchJson<Session>("/api/admin?section=session",{signal:abort.signal}).then((session)=>{
      if (!session.user) router.replace("/login");
      setSession(session);
    }).catch((e)=>{if(!abort.signal.aborted)setSessionError(e.message);});
    return ()=>abort.abort();
  },[router]);
  useEffect(()=>{setMenu(false);setLead(section==="leads"?initialId:undefined);},[section,initialId]);

  const role=session?.user?.role;
  const visible=(id:typeof section)=>id==="access" ? role==="owner"||role==="admin":
    id==="playground"?Boolean(role&&["owner","admin","editor"].includes(role)):true;
  const canAdd=Boolean(role&&["owner","admin","operator"].includes(role));
  const refresh=()=>setRev((n)=>n+1);
  const {weekday,day,month,year}=Object.fromEntries(new Intl.DateTimeFormat("fa-IR",{timeZone:"Asia/Tehran",weekday:"long",day:"numeric",month:"long",year:"numeric"}).formatToParts(new Date()).map(({type,value})=>[type,value]));
  const today=`${weekday}، ${day} ${month} ${year}`;
  let content:React.ReactNode=<Busy/>;
  if (sessionError) content=<Notice error>{sessionError}</Notice>;
  if (role) {
    if (!visible(section)) content=<Notice error>به این بخش دسترسی ندارید.</Notice>;
    else switch(section) {
      case "overview": content=<Dashboard rev={rev} open={setLead}/>;break;
      case "leads": content=<Leads rev={rev} open={setLead}/>;break;
      case "inbox": content=<InboxView key={initialId||"inbox"} initialId={initialId} role={role}/>;break;
      case "knowledge": content=<Knowledge role={role}/>;break;
      case "models": content=<Models role={role}/>;break;
      case "persona": content=<Persona role={role}/>;break;
      case "feedback": content=<FeedbackView role={role}/>;break;
      case "channels": content=<Channels role={role}/>;break;
      case "playground": content=<Playground/>;break;
      case "access": content=<Access role={role}/>;break;
      case "settings": content=<Security role={role}/>;break;
    }
  }
  return <div className="app-shell">
    <a className="skip" href="#workspace">رفتن به محتوای اصلی</a>
    {menu&&<button className="menu-overlay" aria-label="بستن فهرست" onClick={()=>setMenu(false)}/>}
    <aside className={`sidebar ${menu?"menu-open":""}`} aria-label="فضای کاری MYM">
      <div className="sidebar-brand">
        <Link href="/admin" aria-label="MYM · نمای کلی"><Brand/></Link>
        <button className="icon-button mobile-close" aria-label="بستن فهرست" onClick={()=>setMenu(false)}><X size={20}/></button>
        <p>مدیریت مشتریان</p>
      </div>
      <nav className="side-nav" aria-label="بخش‌های مدیریت">
        {navigation.filter((entry)=>visible(entry.id)).map(({id,label,icon:Icon})=><Link className={id===section?"side-active":""}
          href={id==="overview"?"/admin":"/admin?view="+id} key={id} aria-current={id===section?"page":undefined} onClick={()=>setMenu(false)}>
          <Icon size={18}/><span>{label}</span>{id===section&&<i aria-hidden="true"/>}
        </Link>)}
      </nav>
      <div className="sidebar-end">
        <Link href="/consultant"><Sparkles size={18}/><span>باز کردن دستیار</span><ArrowUpLeft size={15}/></Link>
        {session?.user&&<div className="sidebar-account"><span className="account-avatar"><CircleUserRound size={20}/></span><div><strong>{session.demo?"محمد مقدم":roles[session.user.role]}</strong>
          <small>{session.demo?"حساب آزمایشی مالک":session.user.email}</small></div>
          {!session.demo&&<button className="logout" aria-label="خروج" onClick={async()=>{
            try {await adminPost("logout");router.replace("/login");}
            catch(e) {setSessionError((e as Error).message);}
          }}><LogOut size={17}/></button>}
        </div>}
      </div>
    </aside>
    <div className="app-content">
      <header className="topbar">
        <div className="breadcrumbs">
          <button className="icon-button mobile-menu" type="button" aria-label="باز کردن فهرست" aria-expanded={menu} onClick={()=>setMenu(true)}><Menu size={23}/></button>
          <Link href="/admin">فضای کاری</Link><ChevronLeft size={14}/><strong>{item.label}</strong>
        </div>
        <div className="top-actions">
          {session?.demo&&<span className="demo-badge"><i/> پیش‌نمایش آزمایشی</span>}
          <External className="top-site" href="https://www.mym.name/fa/">وب‌سایت MYM</External>
        </div>
      </header>
      <main className="workspace" id="workspace">
        <header className="workspace-header">
          <div><p className="workspace-date">{today}</p><h1>{item.label}</h1><p>{descriptions[section]}</p></div>
          {canAdd&&["overview","leads"].includes(section)&&<button className="button primary action-new" onClick={()=>setNewLead(true)}><Plus size={20}/> ثبت درخواست</button>}
        </header>
        {content}
      </main>
    </div>
    {newLead&&<NewLead close={()=>setNewLead(false)} done={(id)=>{setNewLead(false);setLead(id);refresh();}}/>}
    {lead&&role&&<LeadSheet key={lead} id={lead} role={role} close={()=>setLead(undefined)} changed={refresh}/>}
  </div>;
}
