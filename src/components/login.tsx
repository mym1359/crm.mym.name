"use client";
import { useState } from "react";
import { Mail, ShieldCheck } from "lucide-react";
import { adminPost, Brand, External, Notice, Submit } from "@/components/ui";

export function Login({invalid}:{invalid:boolean}) {
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState(invalid?"لینک ورود معتبر نیست یا منقضی شده است. لینک تازه بگیرید.":"");
  const [error,setError]=useState(invalid);
  return <main className="login-page">
    <section className="login-card">
      <Brand/>
      <div className="login-icon"><ShieldCheck size={23}/></div>
      <h1>ورود به مدیریت مشتریان</h1>
      <p className="muted">با ایمیل حساب مجاز خود وارد فضای کاری MYM شوید.</p>
      <form className="form-stack" onSubmit={async(event)=>{
        event.preventDefault();setBusy(true);setError(false);setMessage("");
        const field=new FormData(event.currentTarget).get("email");
        try {
          await adminPost("login",{email:field});
          setMessage("اگر این ایمیل به حساب مجاز تعلق دارد، لینک ورود را در همین مرورگر باز کنید.");
        } catch (e) {setError(true);setMessage((e as Error).message);}
        finally {setBusy(false);}
      }}>
        <label>ایمیل حساب<input name="email" type="email" dir="ltr" autoComplete="email" required placeholder="you@example.com"/></label>
        <Submit busy={busy}><Mail size={17}/> ارسال لینک ورود به ایمیل</Submit>
      </form>
      <Notice error={error}>{message}</Notice>
      <External href="https://www.mym.name/fa/">وب‌سایت MYM</External>
    </section>
  </main>;
}
