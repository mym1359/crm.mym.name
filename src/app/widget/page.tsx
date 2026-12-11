import { Chat } from "@/components/chat";
import { defaultWidget } from "@/lib/domain";
import { demoMode, engineSettings } from "@/lib/store";
export const dynamic="force-dynamic";
export const metadata={title:"گفتگو با MYM"};
export default async function WidgetPage() {
  const config=await engineSettings().then(({widget})=>widget).catch(()=>defaultWidget);
  return <Chat config={config} channel="widget" demo={demoMode}/>;
}
