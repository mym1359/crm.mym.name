"use client";
import { useCopy } from "@/components/locale";
import { useEffect, useRef, useState } from "react";
import { X, LoaderCircle, Inbox, ArrowUpLeft } from "lucide-react";
import { stages, statuses, sourceLabels } from "@/lib/domain";
import { localeFromPath, pathFor } from "@/lib/i18n/locale";
import { translate } from "@/lib/i18n/messages";
import type { Stage, ConversationStatus } from "@/lib/domain";

export function Brand({small=false}:{small?:boolean}) {
  return <span className={small?"brand brand-small":"brand"} dir="ltr">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src="/mym-logo.jpg" alt="" width={42} height={42}/>
    <span className="wordmark">mym<span>.</span></span>
  </span>;
}

export function Pill({stage,status,children}:{stage?:Stage;status?:ConversationStatus;children?:React.ReactNode}) {
  const {t}=useCopy();
  const text=children ?? (stage ? stages[stage] : status ? statuses[status] : null);
  return <span className={`pill tone-${stage || status || "neutral"}`}><i aria-hidden="true"/>{typeof text==="string"?t(text):text}</span>;
}
export function Source({source}:{source:string}) {
  const {t}=useCopy();
  return <span className="source-tag">{t(sourceLabels[source] || source)}</span>;
}
export function Busy({label="در حال بارگذاری…"}:{label?:string}) {
  const {t}=useCopy();
  return <p className="state-box" role="status"><LoaderCircle className="spin" size={19}/>{t(label)}</p>;
}
export function Empty({children="موردی پیدا نشد."}:{children?:React.ReactNode}) {
  const {t}=useCopy();
  return <p className="state-box"><Inbox size={20}/>{typeof children==="string"?t(children):children}</p>;
}
export function Notice({error=false,children}:{error?:boolean;children?:React.ReactNode}) {
  const {t}=useCopy();
  return children ? <p className={`notice ${error?"notice-error":""}`} role={error?"alert":"status"}>{typeof children==="string"?t(children):children}</p> : null;
}
export function External({href,children,className="text-button"}:{href:string;children:React.ReactNode;className?:string}) {
  const {path}=useCopy();
  return <a className={className} href={path(href)} target="_blank" rel="noopener noreferrer">{children}<ArrowUpLeft size={15}/></a>;
}

export type ApiResult<T>={data:T;warning?:string};
export async function fetchJson<T>(path:string,init?:RequestInit):Promise<T> {
  const locale=typeof window==="undefined"?"fa":localeFromPath(window.location.pathname);
  const t=(value:string)=>translate(locale,value);
  const response=await fetch(pathFor(locale,path),{cache:"no-store",...init});
  const data=await response.json().catch(()=>({error:t("پاسخ سرور خوانده نشد.")}));
  if (!response.ok) throw new Error(t(data.error || "ارتباط با سامانه برقرار نشد."));
  return data as T;
}
export const adminGet = <T,>(section:string,values:Record<string,string>={},signal?:AbortSignal) =>
  fetchJson<ApiResult<T>>("/api/admin?"+new URLSearchParams({section,...values}),{signal}).then((payload)=>payload.data);
export const adminPost = <T,>(action:string,payload:unknown={}) =>
  fetchJson<ApiResult<T>>("/api/admin",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,payload})});

export function useData<T>(section:string,parameters:Record<string,string>={},rev=0,enabled=true) {
  const query=new URLSearchParams(parameters).toString();
  const [state,setState]=useState<{data?:T; error?:string; loading:boolean}>({loading:true});
  useEffect(()=>{
    if (!enabled) return;
    const controller=new AbortController();
    setState((old)=>({...old,error:undefined,loading:true}));
    adminGet<T>(section,Object.fromEntries(new URLSearchParams(query)),controller.signal).then((data)=>{
      if (!controller.signal.aborted) setState({data,loading:false});
    }).catch((error:Error)=>{
      if (!controller.signal.aborted) setState({error:error.message,loading:false});
    });
    return ()=>controller.abort();
  },[section,query,rev,enabled]);
  return state;
}

export function Sheet({title,children,onClose,wide=false}:{title:string;children:React.ReactNode;onClose:()=>void;wide?:boolean}) {
  const { t }=useCopy();
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=ref.current;
    dialog?.showModal();
    return ()=>{if(dialog?.open) dialog.close();};
  },[]);
  return <dialog ref={ref} className={`sheet ${wide?"sheet-wide":""}`} aria-label={title}
    onCancel={(event)=>{event.preventDefault();onClose();}}
    onClick={(event)=>{if(event.target===event.currentTarget) onClose();}}>
    <section className="sheet-content">
      <header className="sheet-head"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label={t("بستن")}><X size={20}/></button></header>
      {children}
    </section>
  </dialog>;
}

export function Submit({busy,children,className="button primary"}:{busy:boolean;children:React.ReactNode;className?:string}) {
  return <button type="submit" className={className} disabled={busy}>{busy && <LoaderCircle className="spin" size={16}/>} {children}</button>;
}
