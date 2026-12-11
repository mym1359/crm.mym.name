# راهنمای استقرار MYM CRM

## ۱. پایگاه داده و حساب مالک

برای اتصال به پنل مشتری MYM، پروژهٔ Supabase همان سایت را انتخاب کنید. پیش از اعمال مهاجرت، وجود اسکیما و توابع پنل را بررسی کنید.

```sql
select to_regclass('mym_private.requests') as site_requests,
       to_regclass('mym_private.administrators') as site_administrators,
       to_regprocedure('public.mym_is_admin()') as site_admin_check;
```

- در پروژهٔ Supabase موجود، مهاجرت [CRM](../supabase/migrations/20261211112631_mym_crm.sql) را یک‌بار در روند مهاجرت پروژه اعمال کنید. در نصب فعلی MYM این مهاجرت اعمال شده است.
- برای یک پایگاه دادهٔ تازه یا آزمایشی، ابتدا [ساختار پایهٔ پنل](../supabase/bootstrap/202611210001_mym_workspace.sql) و سپس مهاجرت CRM را اجرا کنید. فایل پایه برای ایجاد یک پنل تازه است.
- حساب مدیر فعلی پنل از جدول مدیران سایت به‌عنوان مالک CRM شناخته می‌شود. در یک پایگاه دادهٔ تازه، اپراتور پایگاه داده می‌تواند با اسکریپت زیر ایمیل مالک را تعیین کند. حساب پس از تأیید ایمیل نقش مالک می‌گیرد.

```sh
psql -v owner_email='owner@example.test' -f scripts/designate-admin.sql
```

اتصال `psql` را با روش امن تیم و نقش مجاز مدیریت پایگاه داده تنظیم کنید.

## ۲. متغیرهای محیط اجرا

نام متغیرها در [فایل نمونه](../.env.example) آمده است. مقادیر واقعی را در تنظیمات محیط اجرای پروژهٔ CRM وارد کنید. برای متغیرهای محرمانه در Vercel از نوع **Sensitive** استفاده کنید.

| متغیر | کاربرد |
| --- | --- |
| `CRM_ORIGIN` | مبدأ HTTPS سامانه، برای نمونه `https://crm.mym.name` |
| `SUPABASE_URL` و `SUPABASE_PUBLISHABLE_KEY` | اتصال و ورود به پروژهٔ Supabase |
| `CRM_ENGINE_SECRET` | کلید اختصاصی سرور CRM برای RPCهای گفتگو، جست‌وجو و عملیات پس‌زمینه |
| `CRM_IDENTITY_SECRET` | کلید مستقل برای مشتق‌کردن شناسهٔ نشست‌های گفتگو |
| `CRON_SECRET` | کلید مستقل برای اجرای وظیفهٔ پاک‌سازی در Vercel |
| `OPENROUTER_API_KEY` | پاسخ استریمی مدل و آزمایشگاه |
| `OPENAI_EMBEDDING_API_KEY`، `COHERE_API_KEY`، `GOOGLE_EMBEDDING_API_KEY` یا `VOYAGE_API_KEY` | کلید ارائه‌دهندهٔ بردارسازی انتخاب‌شده. بازرتبه‌بندی Cohere به `COHERE_API_KEY` نیاز دارد. |
| `CRM_TELEGRAM_BOT_TOKEN` و `CRM_TELEGRAM_WEBHOOK_SECRET` | توکن بات اختصاصی و کلید مستقل اعتبارسنجی وب‌هوک |
| `CRM_CRAWL_HOSTS` | فهرست میزبان‌های مجاز برای دریافت منابع وب، جداشده با ویرگول |

برای `CRM_ENGINE_SECRET` یک کلید تصادفی ۳۲ بایتی با قالب ۶۴ رقم هگزادسیمال بسازید. مقدار اصلی را در محیط اجرا نگه دارید. برای ثبت اثر انگشت SHA-256 در پایگاه داده، در ترمینال مورد اعتماد خود کلید را بدون نمایش وارد کنید.

```sh
read -r -s -p 'CRM engine secret: ' crm_engine_key
printf '\n'
crm_engine_digest=$(printf '%s' "$crm_engine_key" | openssl dgst -sha256 -r | cut -d ' ' -f1)
unset crm_engine_key
psql -v crm_engine_digest="$crm_engine_digest" -f scripts/configure-engine.sql
unset crm_engine_digest
```

## ۳. استقرار و ورود

1. در Vercel پروژهٔ Next.js را با ریشهٔ همین مخزن و Node.js 24 بسازید. فرمان نصب `npm ci` و فرمان ساخت `npm run build` است.
2. دامنه را به پروژهٔ CRM تخصیص دهید و با مقادیر DNS همان پروژه، HTTPS را بررسی کنید.
3. در تنظیمات **Authentication → URL Configuration** در Supabase، نشانی دقیق `https://crm.mym.name/auth/callback` را به **Redirect URLs** اضافه کنید. مقدار **Site URL** و مسیرهای موجود پنل مشتری را حفظ کنید.
4. با ایمیل تأییدشدهٔ مالک وارد `/login` شوید. با حساب آزمایشی مشتری در پنل سایت درخواست ثبت کنید و بررسی کنید که درخواست و پاسخ مدیر در هر دو پنل دیده می‌شود. یک حساب دیگر باید از دسترسی به همان درخواست منع شود.

## ۴. دستیار و نگه‌داری

- پس از تنظیم OpenRouter و ارائه‌دهندهٔ بردارسازی، منابع اولیه را از بخش **پایگاه دانش** ایندکس کنید. تغییر مدل، ابعاد یا قطعه‌بندی به ایندکس‌کردن دوباره نیاز دارد.
- کد ویجت و فهرست مبدأهای مجاز در بخش **کانال‌ها** هستند. برای سایتی با Content Security Policy، مبدأ CRM را به‌صورت صریح برای بارگیری اسکریپت، اتصال و قاب ویجت مجاز کنید.
- پس از تنظیم کلیدهای بات اختصاصی، وب‌هوک را در بخش **کانال‌ها** ثبت کنید.
- زمان‌بندی پاک‌سازی در `vercel.json` است. سقف مصرف و مدت نگه‌داری گفتگو را در **تنظیمات و امنیت** بررسی کنید.
