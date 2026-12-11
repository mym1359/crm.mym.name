"use client";
import { LocaleLink as Link, LanguageSwitch, useCopy } from "@/components/locale";
import { useState } from "react";
import { adminPost, Brand, Notice } from "@/components/ui";
import { SalesForm } from "./common";

export function PasswordChange({email}:{email:string}) {
  const { t }=useCopy();
  const [complete,setComplete]=useState(false);
  return <main className="login-page"><section className="login-card">
    <div className="locale-heading"><Brand/><LanguageSwitch/></div><h1>{t("تنظیم رمز حساب")}</h1><p><bdi>{email}</bdi></p>
    {complete?<Notice>{t("رمز حساب تغییر کرد.")}</Notice>:<SalesForm onSave={async values=>{
      if(values.password!==values.confirm)throw new Error(t("تکرار رمز یکسان نیست."));
      await adminPost("password_update",{password:values.password});setComplete(true);
    }} submit={t("ثبت رمز")}>
      <label>{t("رمز جدید، حداقل ۱۲ نویسه")}<input type="password" name="password" autoComplete="new-password" minLength={12} maxLength={128} dir="ltr" required/></label>
      <label>{t("تکرار رمز جدید")}<input type="password" name="confirm" autoComplete="new-password" minLength={12} maxLength={128} dir="ltr" required/></label>
    </SalesForm>}
    <Link className="text-button" href="/admin">{t("بازگشت به فضای کاری")}</Link>
  </section></main>;
}
