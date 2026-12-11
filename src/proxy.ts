import { NextResponse } from "next/server";
import { engineSettings } from "@/lib/store";
import { widgetSchema } from "@/lib/domain";

export async function proxy() {
  const origins=await engineSettings().then((settings)=>{
    const parsed=widgetSchema.safeParse(settings.widget);
    return parsed.success?parsed.data.origins:[];
  }).catch(()=>[]);
  const response=NextResponse.next();
  response.headers.set("Content-Security-Policy",`frame-ancestors 'self' ${origins.join(" ")}`);
  response.headers.set("Cache-Control","private, no-store");
  return response;
}
export const config={matcher:"/widget"};
