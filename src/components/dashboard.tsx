"use client";
import { LocaleLink as Link, useCopy } from "@/components/locale";
import { useState } from "react";
import { Activity, ArrowLeft, ChevronLeft, CircleCheck, FolderOpen, Inbox, MessageCircle, Sparkles } from "lucide-react";
import { Busy, Empty, Notice, Pill, Source, useData } from "@/components/ui";
import { AiButton } from "@/components/sales/intelligence";
import { canEdit, useSales } from "@/components/sales/common";
import { type LeadMeta } from "@/lib/sales/types";
import { stages } from "@/lib/domain";
import type { Dashboard as Data, Lead, Role } from "@/lib/domain";

const kpis=[
  {key:"total", label:"کل درخواست‌ها", note:"همهٔ مسیرهای ثبت", icon:Inbox, tone:"blue"},
  {key:"new", label:"درخواست‌های جدید", note:"آمادهٔ بررسی اولیه", icon:MessageCircle, tone:"amber"},
  {key:"active", label:"در حال پیگیری", note:"بررسی و پیشنهاد همکاری", icon:Activity, tone:"teal"},
  {key:"won", label:"شروع همکاری", note:"درخواست‌های تبدیل‌شده", icon:CircleCheck, tone:"green"},
] as const;
const topicLabels:Record<string,string>={workflow:"فرایند کاری",assistant:"دستیار هوشمند",analytics:"تحلیل داده",other:"سایر"};

export function LeadTable({items,open,revision=0,role}:{items:Lead[];open:(id:string)=>void;revision?:number;role?:Role}) {
  const { t, formatNumber, showDate }=useCopy();
  const [scores,refreshScores]=useState(0);
  const {data:meta}=useSales<Record<string,LeadMeta>>("lead_meta_list",{ids:items.map(item=>item.id)},revision+scores,Boolean(items.length));
  if (!items.length) return <Empty>{t("درخواستی در این فهرست نیست.")}</Empty>;
  return <div className="table-scroll"><table>
    <thead><tr><th>{t("موضوع درخواست")}</th><th>{t("درخواست‌کننده")}</th><th>{t("منبع")}</th><th>{t("مرحله")}</th><th>{t("آخرین تغییر")}</th><th><span className="sr-only">{t("باز کردن")}</span></th></tr></thead>
    <tbody>{items.map((item)=>(
      <tr key={item.id}>
        <td><button className="row-link" onClick={()=>open(item.id)}>{item.subject}</button></td>
        <td><bdi>{item.name}</bdi>{item.company && <small className="table-company">{item.company}</small>}</td>
        <td><Source source={item.source}/></td>
        <td><div className="sales-inline"><Pill stage={item.stage}/>{meta?.[item.id]?.contact_id&&<Pill stage="won">{t("تبدیل‌شده")}</Pill>}{meta?.[item.id]?.ai_score!=null&&<Pill stage={meta[item.id].ai_score!>=70?"won":"review"}>{formatNumber(meta[item.id].ai_score!)} {t("از ۱۰۰")}</Pill>}
          {role&&canEdit(role)&&<AiButton action="ai_score" id={item.id} label={t("امتیازدهی")} className="text-button" onDone={()=>refreshScores(n=>n+1)}/>}</div></td>
        <td className="table-date">{showDate(item.updated_at,true)}</td>
        <td><button className="row-arrow" aria-label={t("باز کردن {0}", item.subject)} onClick={()=>open(item.id)}><ChevronLeft size={17}/></button></td>
      </tr>
    ))}</tbody>
  </table></div>;
}

export function Dashboard({rev,open}:{rev:number;open:(id:string)=>void}) {
  const { t, showDate, numberFormat }=useCopy();
  const number=(n:number|undefined)=>numberFormat.format(n ?? 0);
  const {data,error,loading}=useData<Data>("dashboard",{},rev);
  if (!data) return error ? <Notice error>{error}</Notice> : <Busy/>;
  const max=Math.max(4,...data.days.map(({amount})=>amount));
  const conversion=data.total ? Math.round(data.won/data.total*100) : 0;
  const closed=Math.max(0,data.total-data.new-data.active-data.won);
  const split=[{label:stages.new,name:"new",count:data.new},{label:t("در حال پیگیری"),name:"active",count:data.active},
    {label:stages.won,name:"won",count:data.won},{label:stages.closed,name:"closed",count:closed}];
  return <div className="dashboard-body" aria-busy={loading}>
    <Notice error>{error}</Notice>
    <div className="kpi-grid">
      {kpis.map(({key,label,note,icon:Icon,tone})=><section className="panel kpi" key={key}>
        <span className={`kpi-icon kpi-${tone}`}><Icon size={20} strokeWidth={1.85}/></span>
        <div><h2>{t(label)}</h2><strong>{number(data[key])}</strong><p>{t(note)}</p></div>
      </section>)}
    </div>
    <div className="analytics-grid">
      <section className="panel chart-panel">
        <header className="panel-heading"><div><h2>{t("روند ثبت درخواست‌ها")}</h2><p>{t("درخواست‌های دریافتی در ۷ روز گذشته")}</p></div><span className="chart-key"><i/>{t("درخواست جدید")}</span></header>
        <div className="plot" role="img" aria-label={data.days.map(({day,amount})=>t("{0} {1} درخواست", showDate(day,true), number(amount))).join((t("،")+" "))}>
          <div className="plot-axis" aria-hidden="true">{Array.from({length:5},(_,i)=><span key={i}>{number(Math.round(max*(4-i)/4))}</span>)}</div>
          <div className="plot-area" aria-hidden="true">
            <div className="plot-grid">{Array.from({length:5},(_,i)=><i key={i}/>)}</div>
            <div className="plot-bars">
              {data.days.map(({day,amount},i)=><div className={i===data.days.length-1?"plot-slot plot-current":"plot-slot"} key={day}>
                <span title={t("{0} · {1} درخواست", showDate(day,true), number(amount))} style={{height:`${amount ? Math.max(4,amount/max*100) : 2}%`}}/>
                <small>{showDate(day,true)}</small>
              </div>)}
            </div>
          </div>
        </div>
      </section>
      <section className="panel pipeline-panel">
        <header className="panel-heading"><div><h2>{t("وضعیت درخواست‌ها")}</h2><p>{t("پراکندگی در مراحل پیگیری")}</p></div><span className="panel-symbol"><FolderOpen size={19}/></span></header>
        <div className="pipeline-count"><strong>{number(data.total)}</strong><span>{t("درخواست")}</span></div>
        <div className="pipeline-meter" aria-hidden="true">{split.map(({name,count})=>count>0&&<i key={name} className={`bar-${name}`} style={{flex:count}}/>)}</div>
        <ul className="pipeline-list">{split.map(({label,name,count})=><li key={name}><span><i className={`bar-${name}`}/>{t(label)}</span><b>{number(count)}</b></li>)}</ul>
      </section>
    </div>
    <section className="panel recent-panel">
      <header className="panel-heading"><div><h2>{t("درخواست‌های اخیر")}</h2><p>{t("پیگیری از آخرین تغییرات")}</p></div><Link className="text-button" href="/admin?view=leads">{t("مشاهدهٔ همه")} <ArrowLeft size={16}/></Link></header>
      <LeadTable items={data.recent} open={open} revision={rev}/>
    </section>
    <section className="panel analytics-bottom">
      <header className="panel-heading"><div><h2>{t("عملکرد گفتگوها")}</h2><p>{t("گفتگوهای ثبت‌شده در وب، ویجت و تلگرام")}</p></div><Sparkles className="subtle-icon" size={22}/></header>
      <div className="metric-details">
        <div><span>{t("گفتگو و کاربر یکتا")}</span><strong>{number(data.conversations)} / {number(data.people)}</strong></div>
        <div><span>{t("پیام و میانگین طول گفتگو")}</span><strong>{number(data.messages)} / {data.averageMessages===null?"—":number(data.averageMessages)}</strong></div>
        <div><span>{t("زمان گفتگو، دقیقه")}</span><strong>{data.averageMinutes===null?"—":number(data.averageMinutes)}</strong></div>
        <div><span>{t("رضایت و نرخ شروع همکاری")}</span><strong>{data.satisfaction===null?"—":number(data.satisfaction)+t("٪")} / {number(conversion)}{t("٪")}</strong></div>
        <div><span>{t("هزینهٔ امروز / سقف، دلار")}</span><strong dir="ltr">{number(data.todayCost)} / {number(data.todayBudget)}</strong></div>
      </div>
      {data.todayBudget && data.todayCost>=0.8*data.todayBudget ? <Notice error>{t("مصرف امروز به سقف بودجه نزدیک شده است.")}</Notice> : null}
      <div className="detail-grid">
        <div><h3>{t("گفتگو به تفکیک کانال")}</h3>{data.byChannel.length?<ul className="mini-list">{data.byChannel.map((row)=><li key={row.channel}><Source source={row.channel}/><span>{number(row.amount)}</span></li>)}</ul>:<Empty/>}</div>
        <div><h3>{t("موضوع‌های پرتکرار پنل")}</h3>{data.topics.length?<ul className="mini-list">{data.topics.map((row)=><li key={row.name}><span>{t(topicLabels[row.name]||row.name)}</span><span>{number(row.amount)}</span></li>)}</ul>:<Empty/>}</div>
      </div>
      {data.models.length>0&&<div className="table-scroll"><table><thead><tr><th>{t("مدل")}</th><th>{t("توکن ورودی")}</th><th>{t("توکن خروجی")}</th><th>{t("هزینه، دلار")}</th></tr></thead>
        <tbody>{data.models.map((row)=><tr key={row.model}><td><bdi>{row.model}</bdi></td><td>{number(row.tokens_in)}</td><td>{number(row.tokens_out)}</td><td>{numberFormat.format(row.cost)}</td></tr>)}</tbody></table></div>}
    </section>
  </div>;
}
