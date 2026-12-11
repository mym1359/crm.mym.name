"use client";
import { useState } from "react";
import Link from "next/link";
import { adminPost, Brand, Notice } from "@/components/ui";
import { SalesForm } from "./common";

export function PasswordChange({email}:{email:string}) {
  const [complete,setComplete]=useState(false);
  return <main className="login-page"><section className="login-card">
    <Brand/><h1>تنظیم رمز حساب</h1><p><bdi>{email}</bdi></p>
    {complete?<Notice>رمز حساب تغییر کرد.</Notice>:<SalesForm onSave={async values=>{
      if(values.password!==values.confirm)throw new Error("تکرار رمز یکسان نیست.");
      await adminPost("password_update",{password:values.password});setComplete(true);
    }} submit="ثبت رمز">
      <label>رمز جدید، حداقل ۱۲ نویسه<input type="password" name="password" autoComplete="new-password" minLength={12} maxLength={128} dir="ltr" required/></label>
      <label>تکرار رمز جدید<input type="password" name="confirm" autoComplete="new-password" minLength={12} maxLength={128} dir="ltr" required/></label>
    </SalesForm>}
    <Link className="text-button" href="/admin">بازگشت به فضای کاری</Link>
  </section></main>;
}
