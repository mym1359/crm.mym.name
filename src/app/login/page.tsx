import { Login } from "@/components/login";
export const dynamic="force-dynamic";
export default async function LoginPage({searchParams}:{searchParams:Promise<{error?:string;reset?:string}>}) {
  const values=await searchParams;
  return <Login invalid={Boolean(values.error)} recovery={values.reset==="1"}/>;
}
