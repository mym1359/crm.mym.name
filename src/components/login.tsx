"use client";
import { LanguageSwitch, useCopy } from "@/components/locale";
import { websiteFor } from "@/lib/i18n/locale";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Mail, ShieldCheck } from "lucide-react";
import { adminPost, Brand, External, Notice, Submit } from "@/components/ui";

export function Login({invalid,recovery=false}:{invalid:boolean;recovery?:boolean}) {
  const { t, path, locale }=useCopy();
  const router=useRouter();
  const [mode,setMode]=useState<"mail"|"password"|"reset">(recovery?"reset":"mail");
  const [busy,setBusy]=useState(false);
  const [ready,setReady]=useState(false);
  useEffect(()=>setReady(true),[]);
  const [message,setMessage]=useState(invalid?t("لینک ورود معتبر نیست یا منقضی شده است. لینک تازه بگیرید."):"");
  const [error,setError]=useState(invalid);
  return <main className="login-page">
    <section className="login-card">
      <div className="locale-heading"><Brand/><LanguageSwitch/></div>
      <div className="login-icon"><ShieldCheck size={23}/></div>
      <h1>{t("ورود به مدیریت مشتریان")}</h1>
      <p className="muted">{t("با ایمیل حساب مجاز خود وارد فضای کاری MYM شوید.")}</p>
      <form method="post" className="form-stack" onSubmit={async(event)=>{
        event.preventDefault();setBusy(true);setError(false);setMessage("");
        const fields=new FormData(event.currentTarget);
        const field=fields.get("email");
        try {
          if(mode==="password"){
            await adminPost("password_login",{email:field,password:fields.get("password")});
            router.replace(path("/admin"));
          } else {
            await adminPost(mode==="reset"?"password_recovery":"login",{email:field});
            setMessage(t("اگر این ایمیل به حساب مجاز تعلق دارد، پیوند دریافتی را در همین مرورگر باز کنید."));
          }
        } catch (e) {setError(true);setMessage((e as Error).message);}
        finally {setBusy(false);}
      }}>
        <fieldset className="form-stack" disabled={!ready||busy}>
        <label>{t("ایمیل حساب")}<input name="email" type="email" dir="ltr" autoComplete="email" required placeholder="you@example.com"/></label>
        {mode==="password"&&<label>{t("رمز عبور")}<input name="password" dir="ltr" type="password" autoComplete="current-password" maxLength={128} required/></label>}
        <Submit busy={busy}><Mail size={17}/> {mode==="password"?t("ورود با رمز"):mode==="reset"?t("ارسال لینک بازیابی"):t("ارسال لینک ورود به ایمیل")}</Submit>
        </fieldset>
      </form>
      <div className="sales-inline">
        {mode!=="mail"&&<button className="text-button" onClick={()=>{setMode("mail");setMessage("");}}>{t("ورود با لینک")}</button>}
        {mode!=="password"&&<button className="text-button" onClick={()=>{setMode("password");setMessage("");}}>{t("ورود با رمز")}</button>}
        {mode!=="reset"&&<button className="text-button" onClick={()=>{setMode("reset");setMessage("");}}>{t("بازیابی رمز")}</button>}
      </div>
      <Notice error={error}>{message}</Notice>
      <External href={websiteFor(locale)}>{t("وب‌سایت MYM")}</External>
    </section>
  </main>;
}
