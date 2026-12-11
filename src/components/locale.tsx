"use client";
import { createContext, useContext, useMemo, type ComponentProps, type ReactNode } from "react";
import NextLink from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { pathFor, type Locale } from "@/lib/i18n/locale";
import { formatters, translate } from "@/lib/i18n/messages";

const Language = createContext<Locale>("fa");
export function LocaleProvider({locale,children}:{locale:Locale;children:ReactNode}) {
  return <Language.Provider value={locale}>{children}</Language.Provider>;
}
export const useLocale = () => useContext(Language);

export function useCopy() {
  const locale=useLocale();
  return useMemo(()=>({
    locale,
    t:(source:string,...values:(string|number)[])=>translate(locale,source,...values),
    path:(href:string)=>pathFor(locale,href),
    ...formatters(locale),
  }),[locale]);
}

export function LocaleLink({href,...props}:ComponentProps<typeof NextLink>) {
  const locale=useLocale();
  return <NextLink href={typeof href==="string"?pathFor(locale,href):href} {...props}/>;
}

export function LanguageSwitch({className="",locale:explicitLocale}:{className?:string;locale?:Locale}) {
  const currentLocale=useLocale();
  const locale=explicitLocale??currentLocale;
  const pathname=usePathname()||"/";
  const search=useSearchParams()?.toString();
  const target=locale==="fa"?"en":"fa";
  return <a className={"locale-switch "+className} href={pathFor(target,pathname+(search?"?"+search:""))} lang={target} hrefLang={target} dir="auto"
    onClick={event=>{
      if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button!==0)return;
      event.preventDefault();
      const {pathname,search,hash}=window.location;
      window.location.assign(pathFor(target,pathname+search+hash));
    }}>{target==="en"?"English":"فارسی"}</a>;
}
