import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { chunk,demoVector,indexKey } from "@/lib/knowledge";
import type { EmbeddingConfig } from "@/lib/domain";

const demoOwner = "40000000-0000-4000-8000-000000000001";
const globalDemo = globalThis as typeof globalThis & { mymDemo?: Promise<PGlite> };

async function initialize() {
  const db = new PGlite({ extensions: { vector } });
  await db.exec(await readFile(join(process.cwd(), "tests/bootstrap.sql"),"utf8"));
  const migrations = [
    "supabase/bootstrap/202611210001_mym_workspace.sql",
    "supabase/migrations/20261211112631_mym_crm.sql",
    "supabase/migrations/20261211160000_sales_workspace.sql",
    "supabase/migrations/20261211160100_documents_and_campaigns.sql",
  ];
  for (const migration of migrations) {
    await db.exec(await readFile(join(process.cwd(),migration),"utf8"));
  }
  await db.exec(await readFile(join(process.cwd(),"tests/demo.sql"),"utf8"));
  await db.query("insert into mym_crm.engine_credential(digest) values(sha256(convert_to($1,'UTF8'))) on conflict do nothing", ["a".repeat(64)]);
  await db.exec(await readFile(join(process.cwd(),"tests/sales-demo.sql"),"utf8"));
  const config=(await db.query<{value:EmbeddingConfig}>("select value from mym_crm.settings where key='embedding'")).rows[0].value;
  const documents=await db.query<{id:string;content:string;revision:number}>("select id,content,revision from mym_crm.documents");
  for (const document of documents.rows) {
    await db.query("select public.mym_crm_engine('replace_chunks',$1::jsonb)",[JSON.stringify({
      ...document,index_key:indexKey(config),
      chunks:chunk(document.content,config).map((piece)=>({...piece,embedding:demoVector(piece.content,config.dimensions)})),
    })]);
  }
  return db;
}

export async function demoCall<T>(rpc: string, action: string, args: object): Promise<T> {
  const db = await (globalDemo.mymDemo ??= initialize());
  return db.transaction(async (tx) => {
    const role = rpc === "engine" ? "service_role" : "authenticated";
    await tx.exec("set local role " + role);
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [role === "authenticated" ? demoOwner : ""]);
    const { rows } = await tx.query<{ value: T }>(`select public.mym_crm_${rpc}($1,$2::jsonb) as value`, [action, JSON.stringify(args)]);
    return rows[0].value;
  });
}

export type SalesRpc = "sales_read" | "sales_write" | "docs_read" | "docs_write" | "sales_insight" | "public_doc" | "sales_delivery";

export async function demoSales<T>(rpc: SalesRpc, values: (string | object)[]): Promise<T> {
  const db = await (globalDemo.mymDemo ??= initialize());
  return db.transaction(async (tx) => {
    const publicCall = rpc === "public_doc" || rpc === "sales_delivery";
    await tx.exec(publicCall ? "set local role anon" : "set local role authenticated");
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [publicCall ? "" : demoOwner]);
    const placeholders = values.map((value, index) => `$${index + 1}::${typeof value === "object" ? "jsonb" : "text"}`);
    const {rows} = await tx.query<{value:T}>(`select public.mym_crm_${rpc}(${placeholders.join(",")}) as value`, values.map((value) => typeof value === "object" ? JSON.stringify(value) : value));
    return rows[0].value;
  });
}
