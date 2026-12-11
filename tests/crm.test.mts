import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";

const owner="10000000-0000-4000-8000-000000000001";
const client="10000000-0000-4000-8000-000000000002";
const other="10000000-0000-4000-8000-000000000003";
const agent="10000000-0000-4000-8000-000000000004";
const key="30000000-0000-4000-8000-000000000001";
const session={channel:"web",identity:"a".repeat(64)};
const another={channel:"web",identity:"b".repeat(64)};
const migrations=[
  new URL("./bootstrap.sql",import.meta.url),
  new URL("../supabase/bootstrap/202611210001_mym_workspace.sql",import.meta.url),
  new URL("../supabase/migrations/20261211112631_mym_crm.sql",import.meta.url),
];

test("MYM CRM integration on embedded PostgreSQL with pgvector",async(t)=>{
  const db=new PGlite({extensions:{vector}});
  try {
    for (const migration of migrations) await db.exec(await readFile(migration,"utf8"));
    for (const [id,email] of [[owner,"owner"],[client,"client"],[other,"other"],[agent,"agent"]]) {
      await db.query("insert into auth.users values($1,$2,now())",[id,email+"@example.test"]);
    }
    await db.query("insert into mym_private.administrators values($1)",[owner]);
    const q=(role:string,id:string,sql:string,params:unknown[]=[])=>db.transaction(async (tx)=>{
      await tx.exec("set local role "+role);
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[id]);
      return (await tx.query(sql,params)).rows;
    });
    const rpc=async<T>(rpc:string,action:string,params:object={},role="authenticated",id=owner):Promise<T> => (
      (await q(role,id,`select public.mym_crm_${rpc}($1,$2::jsonb) as value`,[action,JSON.stringify(params)]))[0] as {value:T}
    ).value;
    const service=<T,>(action:string,params:object={})=>rpc<T>("engine",action,params,"service_role","");

    await t.test("new portal request flows to CRM exactly once and only its owner reads the advisor reply",async()=>{
      const submit=()=>q("authenticated",client,"select mym_create_request($1,'analytics','آزمون گردش کار','پیام آزمایشی')",[key]);
      await submit();await submit();
      const leads=await rpc<{id:string;stage:string;source:string;revision:number}[]>("read","leads");
      assert.deepEqual(leads.map(({id,stage,source,revision})=>({id,stage,source,revision})),[{id:key,stage:"new",source:"site",revision:0}]);
      const args={id:key,revision:0,stage:"review",next_action:"هماهنگی جلسه",follow_up:""};
      await rpc("write","track",args);
      await assert.rejects(rpc("write","track",args),/stale_revision/);
      const reply={id:key,key:crypto.randomUUID(),body:"مرحلهٔ بعد را هماهنگ می‌کنیم."};
      await rpc("write","portal_reply",reply);
      await rpc("write","portal_reply",reply);
      assert.equal((await q("authenticated",client,"select * from mym_thread($1)",[key])).length,2);
      assert.equal((await q("authenticated",other,"select * from mym_thread($1)",[key])).length,0);
      assert.equal((await rpc<{stage:string}>("read","lead",{id:key})).stage,"review");
    });

    await t.test("no anonymous reads, client data access, or viewer writes",async()=>{
      await assert.rejects(rpc("read","leads",{},"anon",""),/permission denied/i);
      await assert.rejects(rpc("read","leads",{},"authenticated",client),/insufficient_privilege|permission denied/i);
      await assert.rejects(rpc("engine","settings",{},"authenticated",client),/permission denied/i);
      await assert.rejects(q("authenticated",owner,"select * from mym_crm.leads"),/permission denied/i);
      await rpc("write","member",{email:"agent@example.test",role:"viewer"});
      assert.equal((await rpc<{role:string}>("read","access",{},"authenticated",agent)).role,"viewer");
      const visible=await rpc("read","leads",{},"authenticated",agent);
      assert.ok(Array.isArray(visible));
      await assert.rejects(rpc("write","note",{id:key,key:crypto.randomUUID(),body:"تست"},"authenticated",agent),/insufficient_privilege|permission denied/i);
      await assert.rejects(rpc("write","member",{email:"owner@example.test",role:"remove"}),/insufficient_privilege|permission denied/i);
    });

    await t.test("the server gateway uses a dedicated credential and checks it before dispatch", async()=>{
      const secret="a".repeat(64);
      await db.query("insert into mym_crm.engine_credential(digest) values(sha256(convert_to($1,'UTF8')))",[secret]);
      const ping=(key:string)=>q("anon","","select public.mym_crm_engine_gateway($1,'ping','{}') as ok",[key]);
      await assert.rejects(ping("b".repeat(64)),/insufficient_privilege|permission denied/i);
      assert.deepEqual(await ping(secret),[{ok:true}]);
    });

    await t.test("private chat, one lead per conversation, human handoff and stored feedback",async()=>{
      const turn=await service<{id:string;lease:string}>("begin_turn",{...session,message:"برای شروع چه کار کنم؟"});
      const busy=await service<{error:string}>("begin_turn",{...session,id:turn.id,message:"باز هم"});
      assert.equal(busy.error,"busy");
      const finish=await service<{message_id:string}>("finish_turn",{id:turn.id,lease:turn.lease,answer:"با تعریف مسئله شروع کنید.",sources:[]});
      await assert.rejects(service("history",{...another,id:turn.id}),/insufficient_privilege|permission denied/i);
      await assert.rejects(service("feedback",{...another,id:turn.id,rating:-1,message_id:finish.message_id}),/insufficient_privilege|permission denied/i);
      await service("feedback",{...session,id:turn.id,rating:-1,message_id:finish.message_id,comment:"نیاز به مثال"});
      const args={...session,id:turn.id,name:"مشتری آزمون",contact:"test@example.test",subject:"درخواست آزمایشی",body:"می‌خواهم همکاری کنم."};
      assert.deepEqual(await service("lead",args),await service("lead",args));
      const inbox=await rpc<{id:string;status:string}[]>("read","inbox",{status:"needs_human"});
      assert.equal(inbox[0].id,turn.id);
      await rpc("write","operator_reply",{id:turn.id,key:crypto.randomUUID(),body:"سلام، درخواست را بررسی می‌کنم."});
      const history=await service<{status:string;messages:{role:string}[]}>("history",{...session,id:turn.id});
      assert.equal(history.status,"human");
      assert.equal(history.messages.at(-1)?.role,"operator");
      assert.equal((await service<{status:string}>("begin_turn",{...session,id:turn.id,message:"متشکرم"})).status,"human");
    });

    await t.test("vector retrieval is scoped to the current index, and daily reservations are atomic",async()=>{
      const id=await rpc<string>("write","save_document",{title:"متن آزمون",source_type:"text",content:"اطلاعات درباره همکاری و پایگاه دانش."});
      const pieces=[{content:"راهنمای همکاری",embedding:[1,0,0],token_count:3,chunk_index:0}];
      await service("replace_chunks",{id,revision:1,index_key:"test-index",chunks:pieces});
      const retrieve=(index_key:string,embedding:number[])=>service<unknown[]>("retrieve",{index_key,embedding,threshold:0.1,top_k:5});
      assert.equal((await retrieve("test-index",[1,0,0])).length,1);
      assert.equal((await retrieve("another-index",[1,0,0])).length,0);
      assert.equal((await retrieve("test-index",[1,0])).length,0);
      const hold=await service<string>("reserve",{amount:4});
      assert.ok(hold);
      assert.equal(await service("reserve",{amount:2}),null);
      await service("settle",{id:hold,cost:1});
      assert.ok(await service("reserve",{amount:3}));
      assert.equal(await service("settle",{id:hold,cost:1}),false);
    });
  } finally {await db.close();}
});
