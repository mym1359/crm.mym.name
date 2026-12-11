import type { Locale } from "@/lib/i18n/locale";

export type Company = { id: string; name: string; industry: string; website: string; city: string; size_label: string; notes: string; contacts: number; deals: number };
export type Contact = { id: string; company_id: string | null; full_name: string; company: string | null; email: string | null; phone: string; source: string; position: string; notes: string };
export type Stage = { key: string; label_fa: string; position: number; is_lost: boolean; is_won: boolean };
export type Deal = { id: string; contact_id: string; company_id: string | null; title: string; contact: string; company: string | null; stage_key: string; status: string; amount_toman: number; expected_close: string | null; stage_entered_at: string; lost_reason: string; owner_email: string | null; ai_next_action: string | null; ai_next_action_at: string | null; recent?: Activity[] };
export type Board = { rows: Deal[]; stages: Stage[]; totals: Record<string, number> };
export type Activity = { id: string; contact_id: string; deal_id: string | null; contact?: string; deal?: string; type: string; title: string; body: string; due_at: string | null; done_at: string | null; created_at: string };
export type Contact360 = Contact & { deals: Deal[]; timeline: Activity[]; conversations: { id: string; channel: string; updated_at: string; messages: {role: string; content: string; created_at: string}[] }[]; ai_summary: string[] | null; ai_summary_at: string | null };
export type LeadMeta = { contact_id: string | null; ai_score: number | null; ai_score_rationale: string | null; ai_scored_at: string | null };
export type Report = { leads: number; converted: number; withDeal: number; withMeeting: number; withWin: number; sources: {source:string;amount:number}[]; totals: {key:string;label:string;amount:number}[]; revenue: {day:string;amount:number}[] };

export type DocumentKind = "proposal" | "contract";
export type Option = { id: string; name: string; price: number; features: string[]; durationNote: string; paymentNote: string };
export type ProposalBody = {
  locale?: Locale; service: string; intro: string; situation: string; strategy: string; deliverables: string[];
  options: Option[]; recommendation: string; nextSteps: string; notes: string;
  goals?: string; phases?: {title:string;description:string;duration:string}[]; methodology?: string;
  assumptions?: string; exclusions?: string; whyMym?: string; terms?: string;
};
export type ContractBody = { locale?: Locale; amount_toman: number; duration_label: string; payment_terms: string; subject: string; clauses: string; signing_city: string; start_date?: string };
export type SalesDocument = { id: string; kind: DocumentKind; number: string; title: string; client_name: string; client_email?: string | null; client_company: string; client_phone?: string; contact_id?: string | null; deal_id?: string | null; proposal_id?: string | null; body: ProposalBody | ContractBody; valid_until?: string | null; draft_version: number; released_version?: number; status: string; revision: number; view_count: number; sent_at?: string | null; responded_at?: string | null; responder_ip?: string | null; responder_name?: string | null; selected_option?: string | null; snapshot?: PublicDocument; comments?: Comment[]; contract_id?: string | null; updated_at: string; accepted_copy_sent_at?: string | null };
export type Comment = {id:string;author:string;body:string;created_at:string;revision?:number};
export type PublicDocument = Omit<SalesDocument, "draft_version" | "view_count" | "updated_at"> & { expired: boolean; copy_sent: boolean };
export type CampaignEmail = { id: string; revision: number; to_name: string; to_email: string; subject: string | null; body_text: string | null; status: string; context: Record<string,unknown>; error?: string | null };
export type Campaign = { id: string; name: string; segment_key: string; goal: string; status: string; recipients?: number; sent?: number; emails?: CampaignEmail[] };

export const docStatus: Record<string,string> = { draft:"پیش‌نویس", sent:"ارسال‌شده", viewed:"دیده‌شده", approved:"تأییدشده", changes_requested:"درخواست تغییر", declined:"ردشده", converted:"تبدیل به قرارداد", canceled:"لغوشده", accepted:"پذیرفته‌شده", pending:"منتظر پیش‌نویس", drafted:"آمادهٔ بازبینی", ready:"تأیید ارسال", skipped:"کنارگذاشته‌شده", failed:"خطا در ارسال", sending:"در حال ارسال" };
export const activityLabel: Record<string,string> = { call:"تماس", meeting:"جلسه", note:"یادداشت", task:"وظیفه", stage_change:"تغییر مرحله", lead:"درخواست مشاوره" };
export const sourceLabel: Record<string,string> = { website:"سایت", site:"سایت", chatbot:"دستیار", manual:"ثبت دستی", web:"وب", widget:"ویجت", telegram:"تلگرام" };
export const faNumber = (value: number) => new Intl.NumberFormat("fa-IR").format(value);
export const money = (value: number) => faNumber(value) + " تومان";
export const dateLabel = (value?: string | null, time = false) => value ? new Intl.DateTimeFormat("fa-IR", { dateStyle:"medium", ...(time ? {timeStyle:"short"} : {}), timeZone:"Asia/Tehran" }).format(new Date(value.length === 10 ? value + "T12:00:00Z" : value)) : "—";
export const jalaliYear = () => Number(new Intl.DateTimeFormat("fa-IR-u-nu-latn", { year:"numeric", timeZone:"Asia/Tehran" }).format(new Date()));
export const tehranDay = (value = new Date()) => new Intl.DateTimeFormat("sv-SE", { timeZone:"Asia/Tehran" }).format(value);
