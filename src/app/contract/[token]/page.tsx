import { notFound } from "next/navigation";
import { PublicDocumentPage } from "@/components/sales/public-document";
import { publicDocument } from "@/lib/sales/store";

export const dynamic = "force-dynamic";
export const maxDuration=60;

export default async function DocumentPage({params}:{params:Promise<{token:string}>}) {
  const {token}=await params;
  if(!/^[a-f0-9]{64}$/.test(token))notFound();
  const doc=await publicDocument("contract",token).catch(error=>{
    if(error?.code==="P0002"||error?.status===404)notFound();
    throw error;
  });
  return <PublicDocumentPage initial={doc} token={token}/>;
}
