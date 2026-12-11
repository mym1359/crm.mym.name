import { defaultWidget } from "@/lib/domain";
import { engineSettings } from "@/lib/store";

export async function GET(request: Request) {
  const parent=new URL(request.url).searchParams.get("parent") || "";
  const config=await engineSettings().then(({widget})=>widget).catch(()=>defaultWidget);
  const allowed=config.origins.includes(parent);
  return Response.json(allowed?{allowed,color:config.color,position:config.position}:{allowed}, {
    status:allowed?200:403,headers:{
      "Access-Control-Allow-Origin":allowed?parent:"null",Vary:"Origin","Cache-Control":"no-store",
    },
  });
}
