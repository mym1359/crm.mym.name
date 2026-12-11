"use client";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { loadSales, changeSales } from "@/app/admin/crm/actions";
import { Busy, Empty, Notice, Submit } from "@/components/ui";
import type { Role } from "@/lib/domain";
import { faNumber } from "@/lib/sales/types";

export const canEdit = (role: Role) => ["owner","admin","operator"].includes(role);
export function useSales<T>(section:string, args:object={}, revision=0, enabled=true) {
  const values=JSON.stringify(args);
  const [state,setState]=useState<{data?:T; error?:string; loading:boolean}>({loading:true});
  useEffect(()=>{
    if (!enabled) return;
    let active=true;
    setState(old=>({...old,error:undefined,loading:true}));
    loadSales(section,JSON.parse(values)).then(res=>{
      if (active) setState(res.error ? {loading:false,error:res.error} : {data:res.data as T,loading:false});
    }).catch(()=>{if(active)setState({loading:false,error:"ارتباط با سامانه برقرار نشد."});});
    return ()=>{active=false;};
  },[section,values,revision,enabled]);
  return state;
}
export async function mutate<T>(action:string,args:unknown) {
  const res=await changeSales(action,args);
  if (res.error) throw new Error(res.error);
  return res.data as T;
}
export function Feedback({state,empty}:{state:{error?:string;loading:boolean};empty?:boolean}) {
  if (state.error) return <Notice error>{state.error}</Notice>;
  if (state.loading) return <Busy/>;
  return empty ? <Empty/> : null;
}
export function SearchBox({onSearch,label="جست‌وجو"}:{onSearch:(value:string)=>void;label?:string}) {
  return <form className="search-field" onSubmit={(e)=>{e.preventDefault();onSearch(String(new FormData(e.currentTarget).get("q") || "").trim());}}>
    <input type="search" name="q" aria-label={label} placeholder={label} maxLength={160} onChange={(e)=>{if(!e.target.value)onSearch("");}}/><button className="text-button">جست‌وجو</button>
  </form>;
}
export function PageButtons({page,next,setPage}:{page:number;next:boolean;setPage:(page:number)=>void}) {
  return page || next ? <nav className="pagination" aria-label="صفحه‌بندی"><button className="text-button" disabled={!page} onClick={()=>setPage(page-1)}>قبلی</button><span>صفحهٔ {faNumber(page+1)}</span><button className="text-button" disabled={!next} onClick={()=>setPage(page+1)}>بعدی</button></nav> : null;
}
export function SalesForm({children,submit,onSave,initialError}:{children?:ReactNode;submit?:string;onSave:(values:Record<string,string>)=>Promise<unknown>;initialError?:string}) {
  const [busy,setBusy]=useState(false);
  const [ready,setReady]=useState(false);
  const [error,setError]=useState(initialError||"");
  useEffect(()=>setReady(true),[]);
  async function save(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const values=Object.fromEntries(new FormData(e.currentTarget)) as Record<string,string>;
    setBusy(true);setError("");
    try {await onSave(values);} catch(error) {setError((error as Error).message);} finally {setBusy(false);}
  }
  return <form method="post" className="form-stack" onSubmit={save}><fieldset className="form-stack" disabled={!ready||busy}>
    {children}<Notice error>{error}</Notice><Submit busy={busy}>{submit||"ذخیره"}</Submit>
  </fieldset></form>;
}
