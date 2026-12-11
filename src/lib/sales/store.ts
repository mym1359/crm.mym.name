import "server-only";
import { createHash, createHmac } from "node:crypto";
import { isIP } from "node:net";
import { headers } from "next/headers";
import { anonymousClient, demoMode, Failure, userClient } from "@/lib/store";
import type { SalesRpc } from "@/lib/demo-store";
import type { DocumentKind, PublicDocument } from "./types";

async function rpc<T>(name: SalesRpc, params: Record<string, string | object>): Promise<T> {
  if (demoMode) return (await import("@/lib/demo-store")).demoSales<T>(name, Object.values(params));
  const client = name === "public_doc" || name === "sales_delivery" ? anonymousClient() : await userClient(true);
  const { data, error } = await client.rpc("mym_crm_" + name, params);
  if (error) throw error;
  return data as T;
}

export const salesRead = <T>(section: string, args: object = {}) => rpc<T>("sales_read", { p_section: section, p_args: args });
export const salesWrite = <T>(action: string, args: object = {}) => rpc<T>("sales_write", { p_action: action, p_args: args });
export const docsRead = <T>(section: string, args: object = {}) => rpc<T>("docs_read", { p_section: section, p_args: args });
export const docsWrite = <T>(action: string, args: object = {}) => rpc<T>("docs_write", { p_action: action, p_args: args });
export const saveInsight = (action: string, args: object = {}) => rpc("sales_insight", { p_action: action, p_args: args });

function credential() {
  const key = demoMode ? "a".repeat(64) : process.env.CRM_ENGINE_SECRET;
  if (!key || !/^[a-f0-9]{64}$/.test(key)) throw new Failure(503, "کلید داخلی CRM تنظیم نشده است.");
  return key;
}

export function linkToken(kind: DocumentKind, id: string, revision: number) {
  const key=process.env.CRM_DOCUMENT_LINK_SECRET || credential();
  if(!/^[a-f0-9]{64}$/.test(key))throw new Failure(503,"کلید پیوند سند معتبر نیست.");
  return createHmac("sha256", key).update(`mym-doc-v1:${kind}:${id}:${revision}`).digest("hex");
}

export function linkDigest(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) throw new Failure(404, "این پیوند در دسترس نیست.");
  return createHash("sha256").update(token).digest("hex");
}

export async function publicDocument(kind: DocumentKind, token: string, action: "read" | "view" | "respond" = "read", args: object = {}) {
  const digest = linkDigest(token);
  const forwarded = process.env.VERCEL ? (await headers()).get("x-vercel-forwarded-for") : null;
  const ip = forwarded?.split(",")[0]?.trim() ?? "";
  return rpc<PublicDocument>("public_doc", {
    p_action: action, p_kind: kind, p_digest: digest,
    p_args: action === "read" ? {} : { ...args, ip: isIP(ip) ? ip : "", server_proof: credential() },
  });
}

export const delivery = <T>(action: string, args: object) => rpc<T>("sales_delivery", { p_secret: credential(), p_action: action, p_args: args });
