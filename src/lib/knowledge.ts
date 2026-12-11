import "server-only";
import { encodingForModel } from "js-tiktoken";
import { demoMode, engine, Failure } from "@/lib/store";
import type { Citation, DocumentItem, EmbeddingConfig } from "@/lib/domain";

let tokenEncoder: ReturnType<typeof encodingForModel> | undefined;
export function indexKey(c: EmbeddingConfig) {
  return [c.provider,c.model,c.dimensions,c.chunk_size,c.chunk_overlap,c.strategy].join(":");
}

export function chunk(content: string, c: EmbeddingConfig) {
  const encoder = tokenEncoder ??= encodingForModel("gpt-4o");
  const cleaned = content.normalize("NFC").replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,"").trim();
  const parts = c.strategy === "paragraph" ? cleaned.split(/\n\s*\n/) : [cleaned];
  const tokens: number[] = [];
  const breaks = new Set<number>();
  for (const [i,part] of parts.entries()) {
    if (i) tokens.push(...encoder.encode("\n\n", [], []));
    tokens.push(...encoder.encode(part, [], []));
    breaks.add(tokens.length);
  }
  const chunks: { content: string; token_count: number; chunk_index: number }[] = [];
  for (let from=0; from<tokens.length;) {
    let end=Math.min(from+c.chunk_size,tokens.length);
    if (end<tokens.length && c.strategy==="paragraph") {
      for (let pos=end; pos>from+Math.max(c.chunk_overlap+1,Math.floor(c.chunk_size*0.68)); pos--) {
        if (breaks.has(pos)) { end=pos; break; }
      }
    }
    const value=encoder.decode(tokens.slice(from,end)).replace(/^\uFFFD+|\uFFFD+$/g,"").trim();
    if (value) chunks.push({ content:value,token_count:end-from,chunk_index:chunks.length });
    if (end===tokens.length) break;
    from=end-c.chunk_overlap;
  }
  if (chunks.length>240) throw new Failure(400,"منبع بیش از حد طولانی است. آن را به چند سند تقسیم کنید.");
  return chunks;
}

export type Match = {
  id: string; content: string; chunk_index: number; title: string; source_url: string | null; similarity: number;
};

export function wikiCitation(match: Match, i: number): Citation {
  let safe: string | null = null;
  try {
    if (match.source_url && new URL(match.source_url).protocol==="https:") safe=match.source_url;
  } catch { /* Documents without a public URL can still be cited by title. */ }
  return { id:match.id,title:match.title,source_url:safe,ordinal:i+1 };
}

export function demoVector(input: string, dimensions: number) {
  const result=Array<number>(dimensions).fill(0);
  for (const word of input.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? ["mym"]) {
    let hash=0;
    for (const letter of word) hash=(Math.imul(31,hash)+letter.codePointAt(0)!)>>>0;
    result[hash % dimensions]+=1;
  }
  return result;
}

async function postJson<T>(url: string, key: string, value: unknown, google = false): Promise<T> {
  const response = await fetch(url,{
    method:"POST", headers:{ "Content-Type":"application/json", ...(google?{"x-goog-api-key":key}:{Authorization:"Bearer "+key}) },
    body:JSON.stringify(value),signal:AbortSignal.timeout(25_000),cache:"no-store",
  });
  if (!response.ok) throw new Failure(502,"ارائه‌دهندهٔ بردارسازی پاسخ نداد.");
  return response.json();
}

function embeddingKey(provider: EmbeddingConfig["provider"]) {
  return {
    openai: process.env.OPENAI_EMBEDDING_API_KEY, cohere: process.env.COHERE_API_KEY,
    google: process.env.GOOGLE_EMBEDDING_API_KEY, voyage: process.env.VOYAGE_API_KEY,
  }[provider];
}

export const hasEmbeddingKey = (provider: EmbeddingConfig["provider"]) => Boolean(embeddingKey(provider));

export async function embed(texts: string[], c: EmbeddingConfig, query: boolean): Promise<number[][]> {
  if (demoMode) return texts.map((value) => demoVector(value,c.dimensions));
  const key=embeddingKey(c.provider);
  if (!key) throw new Failure(503,"کلید ارائه‌دهندهٔ بردارسازی در محیط اجرا تنظیم نشده است.");
  let vectors: number[][];
  if (c.provider==="cohere") {
    const data=await postJson<{embeddings:{float:number[][]}}>("https://api.cohere.com/v2/embed",key,{
      model:c.model,texts,input_type:query?"search_query":"search_document",embedding_types:["float"],truncate:"NONE",
    });
    vectors=data.embeddings.float;
  } else if (c.provider==="google") {
    const model="models/"+c.model;
    const data=await postJson<{embeddings:{values:number[]}[]}>(
      `https://generativelanguage.googleapis.com/v1beta/${model}:batchEmbedContents`,key,{
        requests:texts.map((value)=>({model,content:{parts:[{text:value}]},taskType:query?"RETRIEVAL_QUERY":"RETRIEVAL_DOCUMENT",outputDimensionality:c.dimensions})),
      },true,
    );
    vectors=data.embeddings.map(({values})=>values);
  } else {
    const openai=c.provider==="openai";
    const data=await postJson<{data:{index:number;embedding:number[]}[]}>(openai?"https://api.openai.com/v1/embeddings":"https://api.voyageai.com/v1/embeddings",key,{
      input:texts, model:c.model, ...(openai?{dimensions:c.dimensions}:{input_type:query?"query":"document",truncation:false}),
    });
    vectors=data.data.sort((a,b)=>a.index-b.index).map(({embedding})=>embedding);
  }
  if (vectors.length!==texts.length || vectors.some((v)=>v.length!==c.dimensions || v.some((n)=>!Number.isFinite(n))))
    throw new Failure(502,"ابعاد بردار با تنظیمات پایگاه دانش سازگار نیست.");
  return vectors;
}

export async function indexDocument(document: DocumentItem & { content: string }, config: EmbeddingConfig) {
  const pieces=chunk(document.content,config);
  try {
    const vectors: number[][]=[];
    for (let start=0;start<pieces.length;start+=16) {
      vectors.push(...await embed(pieces.slice(start,start+16).map((part)=>part.content),config,false));
    }
    await engine("replace_chunks",{id:document.id,revision:document.revision,index_key:indexKey(config),
      chunks:pieces.map((piece,i)=>({...piece,embedding:vectors[i]}))});
    return pieces.length;
  } catch (error) {
    await engine("index_failed",{id:document.id,revision:document.revision}).catch(()=>{});
    throw error;
  }
}

export async function retrieve(question: string, c: EmbeddingConfig) {
  const [embedding]=await embed([question],c,true);
  const hits=await engine<Match[]>("retrieve",{
    embedding,index_key:indexKey(c),threshold:demoMode?Math.min(c.similarity_threshold,0.12):c.similarity_threshold,
    top_k:c.reranker_enabled?Math.min(c.top_k*3,24):c.top_k,
  });
  if (!c.reranker_enabled || hits.length<2 || demoMode) return hits.slice(0,c.top_k);
  const key=process.env.COHERE_API_KEY;
  if (!key) throw new Failure(503,"برای بازرتبه‌بندی کلید Cohere لازم است.");
  const reranked=await postJson<{results:{index:number}[]}>("https://api.cohere.com/v2/rerank",key,{
    model:c.reranker_model,query:question,documents:hits.map((hit)=>hit.content),top_n:c.top_k,
  });
  return reranked.results.flatMap(({index})=>hits[index]?[hits[index]]:[]);
}

function normalize(content: string) {
  return content.replace(/\u0000/g,"").replace(/\r\n?/g,"\n").replace(/\n{4,}/g,"\n\n\n").trim();
}

async function webText(source: string) {
  const url = new URL(source);
  const hosts = (process.env.CRM_CRAWL_HOSTS ?? "www.mym.name,mym.name,mym-studio.vercel.app").split(",").map((host)=>host.trim());
  if (url.protocol!=="https:" || url.port || url.username || url.password || !hosts.includes(url.hostname)) {
    throw new Failure(400,"این میزبان برای دریافت منبع تأیید نشده است.");
  }
  const response=await fetch(url,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15_000)});
  if (!response.ok || !response.body) throw new Failure(400,"دریافت منبع ممکن نشد.");
  const reader=response.body.getReader();
  const parts:Uint8Array[]=[];
  let size=0;
  try {
    for (;;) {
      const {value,done}=await reader.read();
      if (done) break;
      size+=value.byteLength;
      if (size>1_500_000) {
        await reader.cancel();
        throw new Failure(400,"اندازهٔ صفحه بیش از حد مجاز است.");
      }
      parts.push(value);
    }
  } finally { reader.releaseLock(); }
  const type=response.headers.get("content-type")?.toLowerCase() || "";
  const content=Buffer.concat(parts).toString("utf8");
  if (type.includes("text/plain") || type.includes("text/markdown")) return content;
  if (!type.includes("text/html")) throw new Failure(400,"برای فایل PDF و Word از بارگذاری فایل استفاده کنید.");
  return content
    .replace(/<(script|style|template|noscript|svg|nav|footer|header)\b[^>]*>[\s\S]*?<\/\1\s*>/gi," ")
    .replace(/<!--[^]*?-->/g," ")
    .replace(/<\/(p|div|li|h[1-6]|section)>|<br\s*\/?\s*>/gi,"\n")
    .replace(/<[^>]*>/g," ")
    .replace(/&(?:nbsp|zwnj|amp|lt|gt|quot|#39);/g,(x)=>({"&nbsp;":" ","&zwnj;":"‌","&amp;":"&","&lt;":"<","&gt;":">","&quot;":'"',"&#39;":"'"}[x]??x));
}

export async function extractSource(form: FormData, type: DocumentItem["source_type"], source: string) {
  let content = String(form.get("content") ?? "");
  if (type==="url" && !content.trim()) {
    try { content=await webText(source); }
    catch (error) { if (error instanceof Failure) throw error; throw new Failure(400,"نشانی صفحه معتبر یا در دسترس نیست."); }
  }
  if (!content.trim() && (type==="pdf" || type==="docx")) {
    const file=form.get("file");
    if (!(file instanceof File) || file.size>3_500_000 || file.size<4) throw new Failure(400,"یک فایل معتبر تا ۳٫۵ مگابایت انتخاب کنید.");
    const buffer=Buffer.from(await file.arrayBuffer());
    if (type==="pdf") {
      if (!buffer.subarray(0,5).equals(Buffer.from("%PDF-"))) throw new Failure(400,"فایل PDF معتبر نیست.");
      const { PDFParse }=await import("pdf-parse");
      const parser=new PDFParse({data:buffer});
      try { content=(await parser.getText({ first:100 })).text; }
      finally { await parser.destroy(); }
    } else {
      if (!buffer.subarray(0,2).equals(Buffer.from("PK"))) throw new Failure(400,"فایل Word معتبر نیست.");
      const mammoth=await import("mammoth");
      content=(await mammoth.extractRawText({buffer})).value;
    }
  }
  content=normalize(content);
  if (content.length<5 || content.length>500_000) throw new Failure(400,"طول متن منبع باید بین ۵ تا ۵۰۰٬۰۰۰ نویسه باشد.");
  return content;
}
