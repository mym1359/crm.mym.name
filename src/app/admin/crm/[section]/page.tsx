import { notFound } from "next/navigation";
import { Admin } from "@/components/admin";

export const dynamic="force-dynamic";
export const maxDuration=60;
const sections=new Set(["leads","companies","contacts","deals","activities","reports","proposals","contracts","campaigns","assistant"]);
export default async function SalesPage({params,searchParams}:{params:Promise<{section:string}>;searchParams:Promise<{id?:string;contact?:string;deal?:string;state?:string}>}) {
  const {section}=await params;
  if(!sections.has(section))notFound();
  const values=await searchParams;
  return <Admin view={section} initialId={values.id} contactId={values.contact} dealId={values.deal} activityState={values.state==="overdue"?"overdue":undefined}/>;
}
