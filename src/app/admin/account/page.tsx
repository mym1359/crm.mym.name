import { requestLocale } from "@/lib/i18n/server";
import { pathFor } from "@/lib/i18n/locale";
import { redirect } from "next/navigation";
import { staff } from "@/lib/store";
import { PasswordChange } from "@/components/sales/password-change";

export const dynamic="force-dynamic";
export default async function Account() {
  const actor=await staff();
  if(!actor)redirect(pathFor(await requestLocale(),"/login"));
  return <PasswordChange email={actor.email}/>;
}
