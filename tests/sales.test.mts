import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";

const owner="40000000-0000-4000-8000-000000000001";
const client="40000000-0000-4000-8000-000000000002";
const viewer="40000000-0000-4000-8000-000000000003";
const newLead="9d000010-0000-4000-8000-000000000001";
const secret="a".repeat(64);
const digest=(token:string)=>createHash("sha256").update(token).digest("hex");
const options=[{id:"A",name:"ارزیابی",price:32000000,durationNote:"۲ هفته",paymentNote:"در دو بخش"},{id:"B",name:"پایلوت",price:55000000,durationNote:"۴ هفته",paymentNote:"در سه بخش"}];

test("sales phase migrations and end-to-end CRM state",async t=>{
  const db=new PGlite({extensions:{vector}});
  try {
    for(const file of ["tests/bootstrap.sql","supabase/bootstrap/202611210001_mym_workspace.sql","supabase/migrations/20261211112631_mym_crm.sql",
      "supabase/migrations/20261211160000_sales_workspace.sql","supabase/migrations/20261211160100_documents_and_campaigns.sql","tests/demo.sql","tests/sales-demo.sql"])
      await db.exec(await readFile(file,"utf8"));
    await db.query("insert into mym_crm.engine_credential(digest) values(decode($1,'hex'))",[digest(secret)]);
    await db.query("insert into mym_crm.admin_users(id,role) values($1,'viewer')",[viewer]);
    const q=async<T>(role:string,sub:string|null,sql:string,params:unknown[]=[])=>db.transaction(async tx=>{
      await tx.exec("set local role "+role);
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[sub||""]);
      return (await tx.query<{value:T}>(sql,params)).rows[0]?.value;
    });
    const sales=<T,>(rpc:string,action:string,args:object={},sub=owner)=>q<T>("authenticated",sub,`select public.mym_crm_${rpc}($1,$2::jsonb) value`,[action,JSON.stringify(args)]);
    const publicDoc=<T,>(action:string,kind:string,token:string,args:object={})=>q<T>("anon",null,
      "select public.mym_crm_public_doc($1,$2,$3,$4::jsonb) value",[action,kind,digest(token),JSON.stringify(args)]);
    const delivery=<T,>(action:string,args:object,proof=secret)=>q<T>("anon",null,
      "select public.mym_crm_sales_delivery($1,$2,$3::jsonb) value",[proof,action,JSON.stringify(args)]);
    let converted:{contact_id:string;deal_id:string};
    let proposal:{id:string;number:string;draft_version:number;revision:number};
    let contractId:string;
    const proposalToken="p".repeat(64);
    const contractToken="c".repeat(64);

    await t.test("site request converts once and the pipeline preserves the original intake",async()=>{
      await q("authenticated",client,"select mym_create_request($1,'workflow','طرح بهبود فرایند','تیم فروش کارهای تکراری دارد') value",[newLead]);
      const leads=await sales<{id:string}[]>("read","leads");
      assert.ok(leads.some(l=>l.id===newLead));
      const args={id:newLead,company:"  فناوری ارغوان · نمونه ",create_deal:true,amount_toman:55000000};
      const pair=await Promise.all([sales<typeof converted>("sales_write","lead_convert",args),sales<typeof converted>("sales_write","lead_convert",args)]);
      assert.deepEqual(pair[0],pair[1]);converted=pair[0];
      const contact=await sales<{timeline:{type:string}[];company:string}>("sales_read","contact",{id:converted.contact_id});
      assert.equal(contact.company,"فناوری ارغوان · نمونه");
      assert.ok(contact.timeline.some(activity=>activity.type==="lead"));
      const task=await sales<string>("sales_write","activity_save",{contact_id:converted.contact_id,deal_id:converted.deal_id,type:"task",title:"پیگیری توافق",due_at:"2020-04-10T12:00:00Z"});
      assert.ok((await sales<{count:number}>("sales_read","overdue")).count>=1);
      await sales("sales_write","activity_done",{id:task,done:true});
      await assert.rejects(sales("sales_write","deal_move",{id:converted.deal_id,stage:"lost",expected:"new"}),{code:"22023"});
      await sales("sales_write","deal_move",{id:converted.deal_id,stage:"meeting",expected:"new"});
      await assert.rejects(sales("sales_write","deal_move",{id:converted.deal_id,stage:"review",expected:"new"}),{code:"40001"});
      await sales("sales_insight","ai_score",{id:newLead,score:75,reason:"چالش روشن است."});
      assert.equal((await sales<{ai_score:number}>("sales_read","lead_meta",{id:newLead})).ai_score,75);
    });

    await t.test("a public proposal preserves its revision and accepts only one response",async()=>{
      const input={kind:"proposal",year:1405,title:"پیشنهاد آزمایشی اول",client_name:"مشتری آزمایشی",client_email:"client@example.test",contact_id:converted.contact_id,deal_id:converted.deal_id,valid_until:"2099-01-01",body:{options}};
      const discarded=await sales<typeof proposal>("docs_write","document_save",input);
      await sales("docs_write","document_delete",{id:discarded.id});
      proposal=await sales<typeof proposal>("docs_write","document_save",input);
      assert.equal(proposal.number,"AP-1405-0002");
      await sales("docs_write","document_issue",{...proposal,digest:digest(proposalToken)});
      assert.equal((await sales<{stage_key:string}>("sales_read","deal",{id:converted.deal_id})).stage_key,"proposal");
      await assert.rejects(publicDoc("read","contract",proposalToken),{code:"P0002"});
      await assert.rejects(publicDoc("view","proposal",proposalToken),{code:"42501"});
      assert.equal((await publicDoc<{status:string}>("view","proposal",proposalToken,{server_proof:secret})).status,"viewed");
      await sales("docs_write","document_save",{...input,id:proposal.id,draft_version:1,title:"ویرایش ذخیره‌شده",client_name:"نام ویرایش‌شده",client_email:"unused@example.test"});
      assert.equal((await publicDoc<{title:string}>("read","proposal",proposalToken)).title,input.title);
      await assert.rejects(publicDoc("respond","proposal",proposalToken,{server_proof:secret,status:"approved",name:"مشتری آزمایشی",option:"missing"}),{code:"22023"});
      const response={server_proof:secret,status:"approved",name:"مشتری آزمایشی",option:"B",comment:"شروع را هماهنگ کنیم.",ip:"192.0.2.1"};
      const answers=await Promise.allSettled([publicDoc("respond","proposal",proposalToken,response),publicDoc("respond","proposal",proposalToken,response)]);
      assert.equal(answers.filter(x=>x.status==="fulfilled").length,1);
      await assert.rejects(sales("docs_write","document_cancel",{id:proposal.id}),{code:"42501"});
    });

    await t.test("approved package carries through to a frozen accepted contract and recognized revenue",async()=>{
      contractId=await sales<string>("docs_write","document_convert",{id:proposal.id,year:1405,body:{clauses:"## طرفین",subject:"پایلوت"}});
      assert.equal(contractId,await sales("docs_write","document_convert",{id:proposal.id,year:1405,body:{}}));
      const contract=await sales<{number:string;client_email:string;body:{amount_toman:number;duration_label:string};draft_version:number;revision:number}>("docs_read","document",{id:contractId});
      assert.equal(contract.number,"AR-1405-0001");assert.equal(contract.client_email,"client@example.test");assert.equal(contract.body.amount_toman,55000000);assert.equal(contract.body.duration_label,"۴ هفته");
      await sales("docs_write","document_issue",{id:contractId,draft_version:contract.draft_version,revision:contract.revision,digest:digest(contractToken)});
      await assert.rejects(publicDoc("respond","contract",contractToken,{server_proof:secret,status:"accepted",name:"مشتری آزمایشی"}),{code:"22023"});
      const response={server_proof:secret,status:"accepted",name:"مشتری آزمایشی",agreed:true,ip:"192.0.2.1"};
      const accepted=await publicDoc<{responded_at:string;responder_ip:string}>("respond","contract",contractToken,response);
      assert.equal(accepted.responder_ip,"192.0.2.1");
      assert.ok(Date.parse(accepted.responded_at)>0);
      await assert.rejects(sales("docs_write","document_save",{id:contractId,kind:"contract",draft_version:1}),{code:"42501"});
      const key="contract_copy:"+contractId+":1";
      await assert.rejects(delivery("claim",{key},"b".repeat(64)),{code:"42501"});
      const {lease}=await delivery<{lease:string}>("claim",{key});
      assert.ok(lease);assert.deepEqual(await delivery("claim",{key}),{sent:false});
      assert.equal(await delivery("finish",{key,lease}),true);
      assert.equal((await publicDoc<{copy_sent:boolean}>("read","contract",contractToken)).copy_sent,true);
      assert.deepEqual(await delivery("claim",{key}),{sent:true});
      const before=(await sales<{revenue:{amount:number}[]}>("sales_read","report")).revenue.reduce((sum,r)=>sum+Number(r.amount),0);
      await sales("sales_write","deal_move",{id:converted.deal_id,stage:"won",expected:"proposal"});
      const report=await sales<{withWin:number;revenue:{amount:number}[]}>("sales_read","report");
      assert.equal(report.withWin,1);
      assert.equal(report.revenue.reduce((sum,r)=>sum+Number(r.amount),0),before+55000000);
    });

    await t.test("inactive staff and read-only users cannot make changes, campaign requires review",async()=>{
      await assert.rejects(sales("sales_read","contacts",{},client),{code:"42501"});
      assert.ok((await sales<unknown[]>("sales_read","contacts",{},viewer)).length);
      await assert.rejects(sales("sales_write","deal_move",{id:converted.deal_id,stage:"lost",reason:"آزمون"},viewer),{code:"42501"});
      await sales("sales_write","staff_active",{id:viewer,active:false});
      await assert.rejects(sales("sales_read","contacts",{},viewer),{code:"42501"});
      const id=await sales<string>("docs_write","campaign_create",{name:"کمپین آزمون",segment:"won_customers",goal:"هماهنگی جلسه"});
      const {emails}=await sales<{emails:{id:string;status:string}[]}>("docs_read","campaign",{id});
      assert.ok(emails.length&&emails.length<=20);
      await assert.rejects(sales("docs_write","campaign_sent",{id:emails[0].id}),{code:"P0002"});
      await sales("docs_write","campaign_edit",{id:emails[0].id,subject:"پیگیری",body:"هماهنگی زمان جلسه",approve:true});
      const key="campaign_email:"+emails[0].id;
      await assert.rejects(delivery("claim",{key,revision:1}),{code:"40001"});
      const {lease}=await delivery<{lease:string}>("claim",{key,revision:2});
      await assert.rejects(sales("docs_write","campaign_skip",{id:emails[0].id}),{code:"40001"});
      await delivery("finish",{key,lease});
      await sales("docs_write","campaign_sent",{id:emails[0].id});
      assert.ok((await sales<{email:string;action:string}[]>("sales_read","staff_audit")).some(event=>event.email==="owner@example.test"&&event.action==="deal_move"));
    });
  } finally {await db.close();}
});
