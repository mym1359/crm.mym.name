"use server";

import { requestLocale } from "@/lib/i18n/server";
import { pathFor } from "@/lib/i18n/locale";
import { translate } from "@/lib/i18n/messages";
import { revalidatePath } from "next/cache";
import { appOrigin, demoMode, Failure, mayAccess } from "@/lib/store";
import { docsRead, docsWrite, linkDigest, linkToken, salesRead, salesWrite } from "@/lib/sales/store";
import { readSchemas, writeSchemas } from "@/lib/sales/schemas";
import { deliver } from "@/lib/sales/mail";
import { jalaliYear, tehranDay } from "@/lib/sales/types";
import { contractTemplate } from "@/lib/sales/templates";
import type { ProposalBody, SalesDocument } from "@/lib/sales/types";

import { result, type Result } from "@/lib/sales/result";

export async function loadSales(section: string, values: unknown = {}): Promise<Result> {
  return result(async ()=>{
    await mayAccess();
    if (!Object.hasOwn(readSchemas,section)) throw new Failure(400,"بخش درخواستی معتبر نیست.");
    const args = readSchemas[section as keyof typeof readSchemas].parse(values);
    return ["documents","document","campaigns","campaign"].includes(section) ? docsRead(section,args) : salesRead(section,args);
  });
}

export async function changeSales(action: string, values: unknown): Promise<Result> {
  return result(async ()=>{
    await mayAccess(["owner","admin","operator"]);
    if (!Object.hasOwn(writeSchemas,action)) throw new Failure(400,"عملیات درخواستی معتبر نیست.");
    const args = writeSchemas[action as keyof typeof writeSchemas].parse(values);
    if (action === "staff_reset_password") {
      const email = await salesWrite<string|null>(action,args);
      if (!email) throw new Failure(404,"ایمیل تأییدشدهٔ کاربر پیدا نشد.");
      if (demoMode) return true;
      const {id}=writeSchemas.staff_reset_password.parse(args);
      const day=tehranDay().replaceAll("-","");
      const locale=await requestLocale();
      await deliver("password_reset:"+id+":"+day,{locale,to:[email],subject:translate(locale,"بازیابی رمز ورود MYM"),text:translate(locale,"از صفحهٔ ورود گزینهٔ بازیابی رمز را باز کنید. پیوند بازیابی Supabase در همان مرورگر قابل استفاده است."),url:appOrigin+pathFor(locale,"/login?reset=1")});
      return true;
    }
    let data: unknown;
    if (action === "document_issue") {
      const {id,draft_version,revision} = writeSchemas.document_issue.parse(args);
      const doc = await docsRead<SalesDocument>("document",{id});
      const token = linkToken(doc.kind,id,revision+1);
      data = await docsWrite(action,{id,draft_version,revision,digest:linkDigest(token)});
    } else if (action === "document_convert") {
      const {id}=writeSchemas.document_convert.parse(args);
      const proposal=await docsRead<SalesDocument>("document",{id});
      if(proposal.kind!=="proposal"||!proposal.snapshot)throw new Failure(409,"نسخهٔ تأییدشدهٔ پیشنهاد در دسترس نیست.");
      data=await docsWrite(action,{id,year:jalaliYear(),body:contractTemplate(proposal.snapshot.body as ProposalBody)});
    } else {
      if (action === "document_save") {
        const doc = writeSchemas.document_save.parse(args);
        if (doc.kind === "proposal" && !doc.valid_until) throw new Failure(400,"تاریخ اعتبار پیشنهاد لازم است.");
      }
      data = action.startsWith("document_") || action.startsWith("campaign_")
        ? await docsWrite(action,{...args,year:jalaliYear()}) : await salesWrite(action,args);
    }
    revalidatePath("/admin","page");
    return data;
  });
}

export async function documentLink(input: unknown): Promise<Result> {
  return result(async ()=>{
    await mayAccess();
    const {id} = readSchemas.document.parse(input);
    const doc = await docsRead<SalesDocument>("document",{id});
    if (["draft","canceled"].includes(doc.status) || !doc.revision) throw new Failure(409,"ابتدا نسخهٔ قابل اشتراک را صادر کنید.");
    if (doc.kind === "proposal" && doc.snapshot?.valid_until && doc.snapshot.valid_until < tehranDay() && ["sent","viewed"].includes(doc.status))
      throw new Failure(409,"اعتبار پیشنهاد به پایان رسیده است.");
    return `/${doc.kind}/${linkToken(doc.kind,id,doc.revision)}`;
  });
}
