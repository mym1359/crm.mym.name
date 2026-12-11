import { localeHeader, localeOf } from "@/lib/i18n/locale";
import { z } from "zod";
import { extractSource, indexDocument } from "@/lib/knowledge";
import { engineSettings, Failure, failure, mayAccess, read, sameOrigin, write } from "@/lib/store";
import type { DocumentItem } from "@/lib/domain";

export const maxDuration=60;

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    await mayAccess(["owner","admin","editor"]);
    if (Number(request.headers.get("content-length")||0)>4_000_000) throw new Failure(413,"حجم درخواست بیش از حد مجاز است.");
    const form=await request.formData();
    const id=String(form.get("id") ?? "");
    const validatedId=z.uuid().optional().safeParse(id||undefined);
    if (!validatedId.success) throw new Failure(400,"شناسهٔ سند معتبر نیست.");
    if (form.get("action")==="index") {
      if (!id) throw new Failure(400,"سند را انتخاب کنید.");
      await write("index_document",{id});
      const document=await read<(DocumentItem & {content:string})|null>("document",{id});
      if (!document) throw new Failure(404,"سند پیدا نشد.");
      return Response.json({data:await indexDocument(document,(await engineSettings()).embedding)});
    }
    const source=String(form.get("source_url") ?? "").trim();
    if (source && !z.url({protocol:/^https$/}).safeParse(source).success) throw new Failure(400,"نشانی منبع باید HTTPS باشد.");
    const title=String(form.get("title") ?? "").trim();
    const sourceType=z.enum(["text","pdf","docx","url"]).safeParse(form.get("source_type"));
    const tags=String(form.get("tags") ?? "").split(/[,،]/).map((value)=>value.trim().slice(0,50)).filter(Boolean).slice(0,16);
    if (!sourceType.success || title.length<2 || title.length>160) throw new Failure(400,"عنوان یا نوع منبع معتبر نیست.");
    const content=await extractSource(form,sourceType.data,source);
    const data=await write("save_document",{id:id||null,revision:Number(form.get("revision") ?? 0),title,source_type:sourceType.data,source_url:source,tags,content});
    return Response.json({data});
  } catch (error) { return failure(error,localeOf(request.headers.get(localeHeader))); }
}
