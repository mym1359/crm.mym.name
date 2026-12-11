import "server-only";
import { z } from "zod";
import { requestLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n/messages";
import { failure } from "@/lib/store";

export type Result = {data:unknown; warning?:string; error?:never} | {error:string;data?:never};
export async function result(run: () => Promise<unknown>): Promise<Result> {
  try { return { data:await run() }; }
  catch (error) {
    const locale=await requestLocale();
    if (error instanceof z.ZodError) return {error:translate(locale,"مقادیر فرم معتبر نیستند. فیلدهای الزامی و قالب نشانی یا تاریخ را بررسی کنید.")};
    return await failure(error,locale).json();
  }
}
