import type { Metadata } from "next";
import "@fontsource-variable/vazirmatn";
import "@fontsource/poppins/600.css";
import "./globals.css";
import { LocaleProvider } from "@/components/locale";
import { direction } from "@/lib/i18n/locale";
import { translate } from "@/lib/i18n/messages";
import { requestLocale } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const locale=await requestLocale();
  return {
    title:{default:translate(locale,"مدیریت مشتریان MYM"),template:"%s | MYM"},
    description:translate(locale,"فضای کاری مشاورهٔ هوش مصنوعی MYM"),
    robots:{index:false,follow:false},
    icons:{icon:"/mym-logo.jpg"},
  };
}

export default async function Layout({children}:{children:React.ReactNode}) {
  const locale=await requestLocale();
  return <html lang={locale} dir={direction(locale)}><body><LocaleProvider locale={locale}>{children}</LocaleProvider></body></html>;
}
