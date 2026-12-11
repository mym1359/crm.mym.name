import "server-only";
import { z } from "zod";
import { failure } from "@/lib/store";

export type Result = {data:unknown; warning?:string; error?:never} | {error:string;data?:never};
export async function result(run: () => Promise<unknown>): Promise<Result> {
  try { return { data:await run() }; }
  catch (error) {
    if (error instanceof z.ZodError) return {error:"مقادیر فرم معتبر نیستند. فیلدهای الزامی و قالب نشانی یا تاریخ را بررسی کنید."};
    return await failure(error).json();
  }
}
