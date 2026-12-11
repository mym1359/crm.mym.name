import { z } from "zod";

export const channels = ["web", "widget", "telegram"] as const;
export type Channel = typeof channels[number];

export const sourceLabels: Record<string, string> = {
  site: "پنل سایت", web: "چت وب", widget: "ویجت", telegram: "تلگرام", manual: "ثبت دستی",
};
export const stages = {
  new: "جدید", review: "در حال بررسی", proposal: "پیشنهاد همکاری", won: "شروع همکاری", closed: "بسته‌شده",
} as const;
export const statuses = {
  open: "فعال", needs_human: "نیازمند پیگیری", human: "گفتگو با مشاور", closed: "بسته‌شده",
} as const;
export const roles = {
  owner: "مالک", admin: "مدیر", editor: "ویرایشگر محتوا", operator: "اپراتور", viewer: "فقط‌خواندنی",
} as const;
export type Role = keyof typeof roles;
export type Stage = keyof typeof stages;
export type ConversationStatus = keyof typeof statuses;

export const portalURL = "https://www.mym.name/fa/portal/?new=1";
export const preferredModels = {
  Anthropic: ["anthropic/claude-haiku-4.5"],
  Google: ["google/gemini-3-flash-preview", "google/gemini-3.1-flash-lite"],
  OpenAI: ["openai/gpt-5-mini", "openai/gpt-5.4-nano", "openai/gpt-4o-mini"],
  Qwen: ["qwen/qwen3.5-flash-02-23"],
};
export const embeddingModels = {
  openai: { "text-embedding-3-small": 1536, "text-embedding-3-large": 3072 },
  cohere: { "embed-multilingual-v3.0": 1024 },
  google: { "gemini-embedding-001": 3072 },
  voyage: { "voyage-multilingual-2": 1024 },
} as const;

export const uuid = z.uuid();
export const text = (max: number, min = 1) => z.string().trim().min(min).max(max);
const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
export const modelSlug = z.string().max(120).regex(/^[a-z0-9._-]+\/[a-zA-Z0-9._:+-]+$/);
export const modelSchema = z.object({
  model: modelSlug, fallback_model: z.union([modelSlug, z.literal("")]),
  temperature: z.number().min(0).max(2), max_tokens: z.number().int().min(100).max(3000),
  top_p: z.number().gt(0).max(1),
  schedule: z.array(z.object({
    days: z.array(z.number().int().min(0).max(6)).min(1).max(7),
    from: time, to: time, model: modelSlug,
  }).refine((rule) => rule.from !== rule.to)).max(12),
});
export const embeddingSchema = z.object({
  provider: z.enum(["openai", "cohere", "google", "voyage"]),
  model: text(100), dimensions: z.number().int().min(64).max(3072),
  chunk_size: z.number().int().min(80).max(1000), chunk_overlap: z.number().int().min(0).max(200),
  strategy: z.enum(["paragraph", "tokens"]), top_k: z.number().int().min(1).max(12),
  similarity_threshold: z.number().min(0).max(1), reranker_enabled: z.boolean(),
  reranker_model: z.enum(["rerank-v3.5", "rerank-v4.0-fast", "rerank-v4.0-pro"]),
}).superRefine((config, ctx) => {
  const options: Record<string, number> = embeddingModels[config.provider];
  const max = options[config.model];
  if (!max || config.dimensions > max || (!["openai","google"].includes(config.provider) && config.dimensions !== max))
    ctx.addIssue({ code: "custom", path: ["dimensions"], message: "اندازهٔ بردار باید با مدل سازگار باشد." });
  if (config.chunk_overlap >= config.chunk_size)
    ctx.addIssue({ code: "custom", path: ["chunk_overlap"], message: "هم‌پوشانی باید کمتر از اندازهٔ قطعه باشد." });
});
export const securitySchema = z.object({
  daily_budget: z.number().min(0).max(250), rate_per_minute: z.number().int().min(1).max(30),
  max_turns: z.number().int().min(5).max(100), retention_days: z.number().int().min(7).max(730),
});
const httpsOrigin = z.url({ protocol: /^https$/ }).refine((value) => new URL(value).origin === value);
export const widgetSchema = z.object({
  origins: z.array(httpsOrigin).max(30),
  color: z.string().regex(/^#[0-9a-f]{6}$/i), position: z.enum(["left","right"]),
  greeting: text(240), questions: z.array(text(180)).max(8),
  greeting_en: text(240).optional(), questions_en: z.array(text(180)).max(8).optional(),
});
export const telegramSchema = z.object({ greeting: text(240), questions: z.array(text(180)).max(5) });
export const leadSchema = z.object({
  name: text(120,2), contact: text(180,4), company: z.string().trim().max(120).default(""),
  subject: text(160,3), body: text(5000,2),
});
export type LeadInput = z.infer<typeof leadSchema>;
export type EmbeddingConfig = z.infer<typeof embeddingSchema>;
export type ModelConfig = z.infer<typeof modelSchema>;
export type WidgetConfig = z.infer<typeof widgetSchema>;
export type TelegramConfig = z.infer<typeof telegramSchema>;
export type Prompt = { id: string; content: string; persona: string; is_active: boolean; created_at: string };
export type Settings = {
  embedding: EmbeddingConfig; widget: WidgetConfig; security: z.infer<typeof securitySchema>; telegram: TelegramConfig;
} & Record<`model:${Channel}`,ModelConfig>;
export const defaultWidget: WidgetConfig = {
  origins: [], color: "#0F3D63", position: "right",
  greeting: "کدام کار در کسب‌وکارتان وقت زیادی می‌گیرد؟",
  questions: ["چطور پاسخ‌گویی به مشتریان را سریع‌تر کنم؟", "برای شروع همکاری چه اطلاعاتی لازم است؟", "MYM در چه زمینه‌هایی مشاوره می‌دهد؟"],
};

export type Lead = LeadInput & {
  id: string; source: string; stage: Stage; revision: number; next_action: string;
  body: string | null; follow_up: string | null; conversation_id: string | null;
  portal_status: "open" | "active" | "closed" | null; created_at: string; updated_at: string;
};
export type LeadDetail = Lead & {
  thread: { seq: number; body: string; advisor: boolean; created_at: string }[];
  notes: { id: string; content: string; created_at: string }[];
};
export type Dashboard = {
  total: number; new: number; active: number; won: number; people: number; conversations: number;
  messages: number; satisfaction: number | null; averageMinutes: number | null; averageMessages: number | null;
  todayCost: number; todayBudget: number;
  days: { day: string; amount: number }[];
  topics: { name: string; amount: number }[];
  byChannel: { channel: string; amount: number }[];
  models: { model: string; tokens_in: number; tokens_out: number; cost: number }[];
  recent: Lead[];
};
export type Citation = { id: string; title: string; source_url: string | null; ordinal: number };
export type Message = { id: string; seq: number; content: string; role: "user" | "assistant" | "operator"; sources: Citation[]; created_at: string; model_used?: string };
export type Conversation = {
  id: string; channel: Channel; status: ConversationStatus; snippet?: string; summary?: string; updated_at: string;
  messages?: Message[];
};
export type DocumentItem = {
  id: string; title: string; source_type: "text" | "pdf" | "docx" | "url"; tags: string[];
  source_url: string | null; status: "pending" | "failed" | "indexed" | "stale";
  revision: number; count: number; updated_at: string; content?: string;
};
export const fa = new Intl.NumberFormat("fa-IR");
export const showDate = (value: string, short = false) => new Intl.DateTimeFormat("fa-IR", {
  timeZone: "Asia/Tehran", month: "short", day: "numeric", ...(short ? {} : { hour: "2-digit", minute: "2-digit" }),
}).format(new Date(value.length === 10 ? value + "T12:00:00Z" : value));
