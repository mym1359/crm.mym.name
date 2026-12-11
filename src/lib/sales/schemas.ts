import { z } from "zod";
import { segments } from "./segments";

export const uuid = z.uuid();
export const kindSchema = z.enum(["proposal","contract"]);
export const text = (max: number, min = 0) => z.string().trim().min(min).max(max);
const optional = (max: number) => text(max).optional();
const nullableId = z.union([uuid,z.literal("")]).nullable().optional();
const email = z.union([z.email().max(254),z.literal("")]).nullable().optional();
const date = z.union([z.iso.date(),z.literal("")]).nullable().optional();
const amount = z.number().int().min(0).max(999_999_999_999_999);
const offset = z.number().int().min(0).max(100000).optional();
const list = z.object({q: optional(160),offset});
const key = z.string().regex(/^[a-z][a-z0-9_]{0,40}$/);
const id = z.object({id:uuid});
const version = z.number().int().min(1);
export const optionSchema = z.object({id:text(36,1),name:text(90,1),price:amount,features:z.array(text(650,1)).max(12),durationNote:text(160,1),paymentNote:text(450,1)});
const locale = z.enum(["fa","en"]).optional();
export const proposalSchema = z.object({locale,service:text(100),intro:text(4000),situation:text(4000),strategy:text(4000),deliverables:z.array(text(800,1)).max(15),options:z.array(optionSchema).min(2).max(3),recommendation:text(90),nextSteps:text(4000),notes:text(4000),goals:optional(3000),phases:z.array(z.object({title:text(150,1),description:text(900,1),duration:text(120,1)})).max(12).optional(),methodology:optional(3000),assumptions:optional(3000),exclusions:optional(3000),whyMym:optional(3000),terms:optional(3000)}).refine(({options,recommendation})=>new Set(options.map(({id})=>id)).size===options.length && (!recommendation || options.some(({id})=>id===recommendation)));
export const contractSchema = z.object({locale,amount_toman:amount,duration_label:text(160,1),payment_terms:text(1500,1),subject:text(4000,1),clauses:text(32000,10),signing_city:text(120),start_date:z.union([z.iso.date(),z.literal("")]).optional()});
export const readSchemas = {
  companies:list, contacts:list, contact:id, deals:list, deal:id,
  activities:z.object({id:uuid.optional(),type:optional(30),state:z.enum(["","pending","done","overdue","today"]).optional(),offset}),
  overdue:z.object({}), lead_meta:id, lead_meta_list:z.object({ids:z.array(uuid).max(51)}), report:z.object({}), staff:z.object({}),staff_audit:z.object({offset}),
  documents:list.extend({kind:kindSchema,state:optional(30)}), document:id, campaign:id, campaigns:z.object({offset}),
};
const doc = z.object({id:uuid.optional(),title:text(160,3),client_name:text(160,2),client_company:optional(160),client_email:email,client_phone:optional(40),
  contact_id:nullableId,deal_id:nullableId,valid_until:date,draft_version:version.optional()});
export const writeSchemas = {
  company_save:z.object({id:uuid.optional(),name:text(160,2),industry:optional(120),website:z.union([z.url({protocol:/^https?$/}).max(300),z.literal("")]).optional(),city:optional(120),size_label:optional(120),notes:optional(5000)}),
  company_delete:id,
  contact_save:z.object({id:uuid.optional(),company_id:nullableId,full_name:text(160,2),email,phone:optional(40),position:optional(120),notes:optional(5000)}),
  contact_delete:id,
  lead_convert:id.extend({name:optional(160),company:optional(160),email,create_deal:z.boolean(),amount_toman:amount.optional()}),
  deal_save:z.object({id:uuid.optional(),title:text(160,3),contact_id:uuid,amount_toman:amount,expected_close:date}),
  deal_move:id.extend({stage:key,expected:key,reason:optional(1000)}).refine(v=>v.stage!=="lost" || Boolean(v.reason)),
  activity_save:z.object({contact_id:uuid,deal_id:nullableId,type:z.enum(["call","meeting","note","task"]),title:text(160,2),body:optional(5000),due_at:z.iso.datetime().nullable().optional()}),
  activity_done:id.extend({done:z.boolean()}), staff_active:id.extend({active:z.boolean()}), staff_reset_password:id,
  document_save:z.discriminatedUnion("kind",[doc.extend({kind:z.literal("proposal"),body:proposalSchema}),doc.extend({kind:z.literal("contract"),body:contractSchema})]),
  document_issue:id.extend({draft_version:version,revision:z.number().int().min(0)}),
  document_cancel:id,document_reopen:id,document_delete:id,document_comment:id.extend({body:text(4000,1)}),
  document_convert:id,
  campaign_create:z.object({name:text(160,2),goal:text(1000,3),segment:z.enum(Object.keys(segments) as (keyof typeof segments)[])}),
  campaign_edit:id.extend({subject:text(160,2),body:text(2500,2),approve:z.boolean()}),campaign_skip:id,
};
export const respondSchema = z.object({name:text(160,2),status:z.enum(["approved","declined","changes_requested","accepted"]),option:optional(36),comment:optional(4000),agreed:z.boolean().optional()});
