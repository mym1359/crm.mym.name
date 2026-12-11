"use client";
import { useMemo, useRef, forwardRef, useImperativeHandle, type ReactNode } from "react";
import DocViewer, { type DocViewerHandle } from "./DocViewer";
import { dateLabel, money, type ContractBody, type PublicDocument, type ProposalBody, type SalesDocument } from "@/lib/sales/types";
import { tomanWords } from "@/lib/sales/templates";
import { toFa } from "@/lib/sales/document-brand";
import { downloadBlob, renderSheetsToPdf } from "@/lib/sales/pdf";
import { FactsTable, HEAD_FONT, Letterhead, ListBlock, Ltr, PaginatedSheets, paraStyle, Rich, SectionHeading, T } from "./sheet-kit";

type Facts={k:string;v:ReactNode}[];
type Block = {id:string;keepWithNext?:boolean} & (
  {kind:"header";title:string;subtitle:string}
  | {kind:"heading";title:string;no:number;label?:string}
  | {kind:"text";text:string}
  | {kind:"list";items:string[];ordered?:boolean;start?:number}
  | {kind:"facts";rows:Facts}
);
type Doc = SalesDocument | PublicDocument;
export type DocumentPreviewHandle={pdf:(doc:Doc)=>Promise<Blob>};
const identity=(doc:Doc)=>JSON.stringify([doc.title,doc.number,doc.client_name,doc.client_company,doc.client_phone,doc.client_email,doc.body,doc.valid_until,doc.responded_at,doc.responder_name,doc.responder_ip]);
const maxChunk=1100;
function paragraphs(text:string) {
  const blocks:string[]=[];
  for(const para of text.trim().split(/\n+/)){
    let part=para.trim();
    while(part.length>maxChunk){
      const cut=part.lastIndexOf(" ",maxChunk);
      const at=cut>Math.floor(maxChunk*0.65)?cut:maxChunk;
      blocks.push(part.slice(0,at));part=part.slice(at).trimStart();
    }
    if(part)blocks.push(part);
  }
  return blocks;
}

function blocksFor(d:Doc):Block[] {
  const list:Block[]=[];
  const append=(block:Omit<Block,"id"> & Record<string,unknown>)=>list.push({...block,id:"block-"+list.length} as Block);
  let no=0;
  const heading=(title:string,label?:string)=>append({kind:"heading",title,no:++no,label,keepWithNext:true});
  const text=(body:string)=>paragraphs(body).forEach(chunk=>append({kind:"text",text:chunk}));
  append({kind:"header",title:d.title,subtitle:d.kind==="proposal"?"پیشنهاد همکاری":"قرارداد خدمات مشاوره",keepWithNext:true});
  const facts:Facts=[{k:"شمارهٔ سند",v:<Ltr>{d.number}</Ltr>},{k:"مخاطب",v:d.client_name||"—"}];
  if(d.client_company)facts.push({k:"سازمان",v:d.client_company});
  if(d.client_email)facts.push({k:"ایمیل",v:<Ltr>{d.client_email}</Ltr>});
  if(d.client_phone)facts.push({k:"تماس",v:<Ltr>{d.client_phone}</Ltr>});
  if(d.kind==="proposal"){
    const b=d.body as ProposalBody;
    if(d.valid_until)facts.push({k:"مهلت پاسخ",v:dateLabel(d.valid_until)});
    if(b.service)facts.push({k:"خدمت",v:b.service});
    append({kind:"facts",rows:facts});
    for(const [title,body] of [["خلاصه",b.intro],["درک ما از وضعیت شما",b.situation],["اهداف همکاری",b.goals],["روش چهار رکن",b.methodology],["مسیر اجرا",b.strategy]])if(body?.trim()){heading(title!);text(body);}
    if(b.phases?.length){
      heading("مراحل و زمان‌بندی");
      append({kind:"facts",rows:b.phases.map(phase=>({k:phase.title,v:<><span>{phase.duration}</span><p style={paraStyle}>{phase.description}</p></>}))});
    }
    if(b.deliverables.length){heading("خروجی‌های همکاری");append({kind:"list",items:b.deliverables});}
    for(const option of b.options){
      heading(option.name+(option.id===b.recommendation?" · پیشنهاد ما":""));
      append({kind:"facts",rows:[{k:"مبلغ",v:money(option.price)},{k:"مدت",v:option.durationNote},{k:"پرداخت",v:option.paymentNote}]});
      if(option.features.length)append({kind:"list",items:option.features});
    }
    for(const [title,body] of [["پیش‌فرض‌ها",b.assumptions],["موارد خارج از دامنه",b.exclusions],["چرا MYM",b.whyMym],["شرایط همکاری",b.terms],["نکات تکمیلی",b.notes]])if(body?.trim()){heading(title!);text(body);}
    if(b.nextSteps.trim()){heading("گام بعدی");text(b.nextSteps);}
  } else {
    const b=d.body as ContractBody;
    facts.push({k:"مبلغ قرارداد",v:money(b.amount_toman)},{k:"مدت",v:b.duration_label});
    if(b.start_date)facts.push({k:"تاریخ شروع",v:dateLabel(b.start_date)});
    if(b.signing_city)facts.push({k:"شهر",v:b.signing_city});
    append({kind:"facts",rows:facts});
    const replacements:Record<string,string>={client:d.client_name||"کارفرما",subject:b.subject,amount:money(b.amount_toman),amount_words:tomanWords(b.amount_toman),duration:b.duration_label,payment:b.payment_terms,start_date:b.start_date?dateLabel(b.start_date):"با تأیید طرفین و تأمین ورودی‌های ضروری تعیین می‌شود"};
    const lines=b.clauses.replace(/\{\{([a-z_]+)\}\}/g,(token,key)=>replacements[key]??token).split("\n");
    let items:string[]=[];
    let ordered=false;
    const flush=()=>{if(items.length){append({kind:"list",items,ordered});items=[];}};
    for(const line of lines){
      const head=line.match(/^#{1,4}\s+(.+)/);
      const bullet=line.match(/^\s*([-*]|\d+\.)\s+(.+)/);
      if(bullet){
        const number=bullet[1].endsWith(".");
        if(number!==ordered)flush();
        ordered=number;items.push(...paragraphs(bullet[2]));continue;
      }
      flush();if(head)heading(head[1],"ماده");else text(line);
    }
    flush();
    if(d.responded_at&&d.responder_name){
      heading("ثبت تأیید آنلاین");
      const signature:Facts=[{k:"نام تأییدکننده",v:d.responder_name},{k:"زمان ثبت",v:dateLabel(d.responded_at,true)},{k:"زمان دقیق سرور",v:<Ltr>{d.responded_at}</Ltr>}];
      if(d.responder_ip)signature.push({k:"نشانی شبکه",v:<Ltr>{d.responder_ip}</Ltr>});
      append({kind:"facts",rows:signature});
    }
  }
  return list;
}
function render(block:Block) {
  switch(block.kind){
    case "header":return <><Letterhead/><header style={{borderRight:"3px solid "+T.brass,paddingRight:14,marginTop:22}}><p style={{margin:0,color:T.muted}}>{block.subtitle}</p>
      <h1 style={{fontFamily:HEAD_FONT,fontSize:26,lineHeight:1.55,margin:"3px 0 0",color:T.pine,overflowWrap:"anywhere"}}>{block.title||"عنوان سند"}</h1></header></>;
    case "heading":return <SectionHeading no={block.no} text={block.title} label={block.label}/>;
    case "text":return <p style={paraStyle}><Rich text={toFa(block.text)}/></p>;
    case "list":return <ListBlock items={block.items} start={block.start} ordered={block.ordered}/>;
    case "facts":return <FactsTable rows={block.rows}/>;
  }
}
export const DocumentPreview=forwardRef<DocumentPreviewHandle,{doc:Doc;variant?:"panel"|"page"}>(function DocumentPreview({doc,variant},ref){
  const inner=useRef<HTMLDivElement>(null);
  const viewer=useRef<DocViewerHandle>(null);
  const ready=useRef("");
  const key=identity(doc);
  const blocks=useMemo(()=>blocksFor(doc),[key]); // The identity covers every displayed field.
  useImperativeHandle(ref,()=>({async pdf(target){
    const expected=identity(target);
    const start=Date.now();
    while(ready.current!==expected&&Date.now()-start<8000)await new Promise(resolve=>setTimeout(resolve,35));
    if(!inner.current||!viewer.current||ready.current!==expected)throw new Error("پیش‌نمایش سند آماده نیست. چند لحظه بعد دوباره تلاش کنید.");
    return viewer.current.atFullScale(()=>{
      if(!inner.current||ready.current!==expected)throw new Error("پیش‌نمایش سند تغییر کرده است.");
      return renderSheetsToPdf(inner.current,{title:target.title,subject:target.number});
    });
  }}),[]);
  return <DocViewer innerRef={inner} handleRef={viewer} variant={variant}><PaginatedSheets blocks={blocks} docNo={doc.number} render={render} onReady={()=>{ready.current=key;}}/></DocViewer>;
});
export async function downloadDocument(preview:DocumentPreviewHandle|null,doc:Doc) {
  if(!preview)throw new Error("پیش‌نمایش در دسترس نیست.");
  downloadBlob(await preview.pdf(doc),doc.number+".pdf");
}
