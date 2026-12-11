import type { writeSchemas } from "./schemas";

type SalesAuditAction = keyof typeof writeSchemas
  | "staff_login" | "staff_password_update"
  | "document_approved" | "document_declined" | "document_changes_requested" | "document_accepted"
  | "campaign_sent" | "campaign_failed"
  | "ai_score" | "ai_summary" | "ai_next_action" | "ai_campaign" | "ai_content" | "ai_contract" | "ai_followup" | "ai_assistant";

export const salesAuditNames = {
  company_save:"ذخیرهٔ شرکت",
  company_delete:"حذف شرکت",
  contact_save:"ذخیرهٔ مخاطب",
  contact_delete:"حذف مخاطب",
  lead_convert:"تبدیل درخواست به مخاطب",
  deal_save:"ذخیرهٔ معامله",
  deal_move:"جابه‌جایی معامله",
  activity_save:"ثبت فعالیت",
  activity_done:"تغییر وضعیت فعالیت",
  staff_active:"تغییر وضعیت دسترسی",
  staff_reset_password:"درخواست راهنمای بازیابی",
  staff_login:"ورود به پنل",
  staff_password_update:"تغییر رمز حساب",
  document_save:"ذخیرهٔ سند",
  document_issue:"صدور نسخهٔ سند",
  document_cancel:"لغو سند",
  document_reopen:"بازکردن سند",
  document_delete:"حذف سند",
  document_comment:"پاسخ دربارهٔ پروپوزال",
  document_convert:"تبدیل پروپوزال به قرارداد",
  document_approved:"تأیید پیشنهاد توسط مشتری",
  document_declined:"رد پیشنهاد توسط مشتری",
  document_changes_requested:"درخواست تغییر پیشنهاد",
  document_accepted:"تأیید قرارداد توسط مشتری",
  campaign_create:"ایجاد کمپین",
  campaign_edit:"بازبینی ایمیل کمپین",
  campaign_skip:"کنارگذاشتن گیرنده",
  campaign_sent:"ارسال ایمیل کمپین",
  campaign_failed:"خطای ارسال کمپین",
  ai_score:"امتیازدهی درخواست",
  ai_summary:"خلاصهٔ پرونده",
  ai_next_action:"پیشنهاد اقدام بعدی",
  ai_campaign:"پیش‌نویس ایمیل کمپین",
  ai_content:"پیشنهاد محتوای پیگیری",
  ai_contract:"بازنویسی متن قرارداد",
  ai_followup:"پیشنهاد پیام پیگیری",
  ai_assistant:"پرسش از دستیار CRM",
} satisfies Record<SalesAuditAction,string>;
