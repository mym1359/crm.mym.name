import { redirect } from "next/navigation";
import { pathFor } from "@/lib/i18n/locale";
import { requestLocale } from "@/lib/i18n/server";
export default async function Home() { redirect(pathFor(await requestLocale(),"/admin")); }
