import { readFile, mkdir, writeFile, access } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";

const root=dirname(dirname(fileURLToPath(import.meta.url)));
const storage=resolve(root,".crm-demo");
const marker=resolve(storage,".mym-synthetic");
const clean=process.argv.includes("--clean");
if(process.argv.slice(2).some(arg=>arg!=="--clean"))throw new Error("Usage: node scripts/seed-crm-demo.mjs [--clean]");
const initialized=await access(marker).then(()=>true,()=>false);
if(clean&&!initialized){
  console.log("No local synthetic CRM database to clean.");
} else {
  await mkdir(storage,{recursive:true});
  const db=new PGlite(resolve(storage,"database"),{extensions:{vector}});
  try {
    const load=async path=>db.exec(await readFile(resolve(root,path),"utf8"));
    if(!initialized){
      for(const path of ["tests/bootstrap.sql","supabase/bootstrap/202611210001_mym_workspace.sql",
        "supabase/migrations/20261211112631_mym_crm.sql","supabase/migrations/20261211160000_sales_workspace.sql",
        "supabase/migrations/20261211160100_documents_and_campaigns.sql","tests/demo.sql"])await load(path);
      await writeFile(marker,"MYM CRM synthetic data\n",{flag:"wx"});
    }
    if(clean){
      await db.exec(`begin;
        delete from mym_crm.lead_tracking where id::text like '9d000005-%';
        delete from mym_crm.leads where id::text like '9d000005-%';
        delete from mym_crm.activities where id::text like '9d000004-%';
        delete from mym_crm.deals where id::text like '9d000003-%';
        delete from mym_crm.contacts where id::text like '9d000002-%';
        delete from mym_crm.companies where id::text like '9d000001-%';
        commit;`);
      console.log("Removed the sales fixtures from the local synthetic database.");
    } else {
      await load("tests/sales-demo.sql");
      const {rows}=await db.query("select (select count(*) from mym_crm.companies) companies,(select count(*) from mym_crm.contacts) contacts,(select count(*) from mym_crm.deals) deals");
      console.log(rows[0]);
    }
  } finally {await db.close();}
}
