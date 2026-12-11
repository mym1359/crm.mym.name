import english from "./en.json";
import { numberLocale, tehran, type Locale } from "./locale";

const dictionary: Record<string, string> = english;
export function translate(locale: Locale, source: string, ...values: (string | number)[]) {
  const pattern = locale === "en" && Object.hasOwn(dictionary, source) ? dictionary[source] : source;
  return values.length ? pattern.replace(/\{(\d+)\}/g, (original, index) => String(values[Number(index)] ?? original)) : pattern;
}

export function formatters(locale: Locale) {
  const tag = numberLocale(locale);
  const number = new Intl.NumberFormat(tag);
  const day = new Intl.DateTimeFormat(tag, {timeZone:tehran,month:"short",day:"numeric"});
  const dayTime = new Intl.DateTimeFormat(tag, {timeZone:tehran,month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"});
  const medium = new Intl.DateTimeFormat(tag, {timeZone:tehran,dateStyle:"medium"});
  const mediumTime = new Intl.DateTimeFormat(tag, {timeZone:tehran,dateStyle:"medium",timeStyle:"short"});
  const calendarDate = (value:string) => new Date(value.length===10 ? value+"T12:00:00Z" : value);
  return {
    numberFormat:number,
    formatNumber:(value:number)=>number.format(value),
    money:(value:number)=>`${number.format(value)} ${locale==="en"?"toman":"تومان"}`,
    showDate:(value:string,short=false)=>(short?day:dayTime).format(calendarDate(value)),
    dateLabel:(value?:string|null,time=false)=>value?(time?mediumTime:medium).format(calendarDate(value)):"—",
  };
}
