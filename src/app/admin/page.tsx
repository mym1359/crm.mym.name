import { Admin } from "@/components/admin";
export const maxDuration=60;
export const dynamic="force-dynamic";
export default async function AdminPage({searchParams}:{searchParams:Promise<{view?:string;id?:string}>}) {
  const values=await searchParams;
  return <Admin view={values.view} initialId={values.id}/>;
}
