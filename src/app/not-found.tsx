import { LanguageSwitch } from "@/components/locale";
import { Brand } from "@/components/ui";
import { direction, pathFor } from "@/lib/i18n/locale";
import { translate } from "@/lib/i18n/messages";
import { requestLocale } from "@/lib/i18n/server";

export default async function NotFound() {
  const locale=await requestLocale();
  return <main lang={locale} dir={direction(locale)} className="login-page"><section className="login-card">
    <div className="locale-heading"><Brand/><LanguageSwitch locale={locale}/></div>
    <h1>{translate(locale,"این صفحه پیدا نشد.")}</h1>
    <a href={pathFor(locale,"/admin")} className="button secondary">{translate(locale,"بازگشت به CRM")}</a>
  </section></main>;
}
