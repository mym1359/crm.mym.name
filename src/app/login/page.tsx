import { Login } from "@/components/login";
export const dynamic="force-dynamic";
export default async function LoginPage({searchParams}:{searchParams:Promise<{error?:string}>}) {
  return <Login invalid={Boolean((await searchParams).error)}/>;
}
