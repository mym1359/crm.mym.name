import { requestLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n/messages";
import { Chat } from "@/components/chat";
import { defaultWidget } from "@/lib/domain";
import { demoMode, engineSettings } from "@/lib/store";
export const dynamic="force-dynamic";
export async function generateMetadata() { return {title:translate(await requestLocale(),"گفتگو با MYM")}; }
export default async function WidgetPage() {
  const config=await engineSettings().then(({widget})=>widget).catch(()=>defaultWidget);
  return <Chat config={config} channel="widget" demo={demoMode}/>;
}
