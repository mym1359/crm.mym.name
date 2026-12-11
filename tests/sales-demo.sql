-- Prefix 9d0000xx identifies rows owned by the synthetic CRM fixtures.
begin;
insert into mym_crm.companies(id,name,industry,city,size_label) values
 ('9d000001-0000-4000-8000-000000000001','فناوری ارغوان · نمونه','فناوری','تهران','۱۱ تا ۵۰ نفر'),
 ('9d000001-0000-4000-8000-000000000002','نوآوری نارون · نمونه','خدمات','اصفهان','۱۱ تا ۵۰ نفر'),
 ('9d000001-0000-4000-8000-000000000003','استودیو فیروزه · نمونه','طراحی','شیراز','۲ تا ۱۰ نفر'),
 ('9d000001-0000-4000-8000-000000000004','فروشگاه انجیر · نمونه','خرده‌فروشی','تهران','۲ تا ۱۰ نفر'),
 ('9d000001-0000-4000-8000-000000000005','سازهٔ کویر · نمونه','ساخت‌وساز','یزد','۱۱ تا ۵۰ نفر'),
 ('9d000001-0000-4000-8000-000000000006','راهکار شمشاد · نمونه','تحلیل داده','رشت','۲ تا ۱۰ نفر'),
 ('9d000001-0000-4000-8000-000000000007','گروه شبنم · نمونه','حمل‌ونقل','تبریز','۵۱ تا ۲۰۰ نفر'),
 ('9d000001-0000-4000-8000-000000000008','گسترش سایه · نمونه','بازرگانی','مشهد','۱۱ تا ۵۰ نفر'),
 ('9d000001-0000-4000-8000-000000000009','پردازش ترنج · نمونه','فناوری','کرج','۱۱ تا ۵۰ نفر'),
 ('9d000001-0000-4000-8000-000000000010','خدمات نیلی · نمونه','خدمات','قزوین','۲ تا ۱۰ نفر')
on conflict(id) do nothing;
with people(name,position,i) as (values
 ('سپهر امیری','مدیر عملیات',1),('مینا بهرامی','مدیر فروش',2),('مهران جواهری','مدیر محصول',3),
 ('رویا شریفی','کارشناس بازاریابی',4),('نیما جاوید','مدیر شرکت',5),('آوا نیک‌نژاد','تحلیل‌گر',6),
 ('بهنام راد','مدیر عملیات',7),('لیلا قاسمی','مدیر فروش',8),('کامبیز کیان','مدیر فناوری',9),
 ('پرستو علوی','مدیر پشتیبانی',10),('شقایق پناهی','مدیر محصول',11),('رهام نظری','کارشناس داده',12),
 ('ناهید اردلان','مدیر ارتباطات',13),('کاوه امجد','مدیر پروژه',14),('نورا ناظمی','مدیر مالی',15))
insert into mym_crm.contacts(id,company_id,full_name,email,position,source,notes,conversation_id)
select ('9d000002-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
 ('9d000001-0000-4000-8000-'||lpad((((i-1)%10)+1)::text,12,'0'))::uuid,
 name,'sales-demo-'||i||'@example.test',position, (array['website','chatbot','manual'])[(i%3)+1],
 'حساب ساختگی برای آزمون فضای کاری MYM',
 case i when 1 then '80000000-0000-4000-8000-000000000001'::uuid
   when 2 then '80000000-0000-4000-8000-000000000002'::uuid end
from people on conflict(id) do nothing;

with sales(title,stage,amount,i) as (values
 ('سامان‌دهی گردش کار فروش','new',45000000,1),('جست‌وجوی اسناد داخلی','review',72000000,2),('پژوهش تجربهٔ مشتری','meeting',55000000,3),
 ('پایلوت پاسخ‌گویی هوشمند','proposal',96000000,4),('طراحی گزارش تحلیل عملیات','negotiation',88000000,5),
 ('تکمیل مسیر پیگیری فروش','won',62000000,6),('داشبورد تیم پشتیبانی','lost',48000000,7),
 ('اجرای آزمایشی تحلیل تماس','won',38000000,8),('بازطراحی ورودی مشتری','won',71000000,9),('پایش شاخص‌ها','won',55000000,10))
insert into mym_crm.deals(id,contact_id,company_id,title,stage_key,status,amount_toman,owner_email,expected_close,stage_entered_at,won_at,lost_at,lost_reason)
select ('9d000003-0000-4000-8000-'||lpad(s.i::text,12,'0'))::uuid,
 c.id,c.company_id,s.title,s.stage,case s.stage when 'won' then 'won' when 'lost' then 'lost' else 'open' end,
 s.amount,'owner@example.test',current_date+s.i,now()-s.i*interval '2 days',
 case when s.stage='won' then now()-(s.i-6)*interval '1 month' end,
 case when s.stage='lost' then now()-interval '10 days' end,
 case when s.stage='lost' then 'توقف پروژه به دلیل بازنگری بودجه' end
from sales s join mym_crm.contacts c on c.id=('9d000002-0000-4000-8000-'||lpad(s.i::text,12,'0'))::uuid
on conflict(id) do nothing;

insert into mym_crm.activities(id,contact_id,deal_id,type,title,body,due_at,done_at)
select ('9d000004-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
 ('9d000002-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
 ('9d000003-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
 (array['task','call','meeting','note'])[((i-1)%4)+1],
 (array['ارسال خلاصهٔ جلسه','تماس دربارهٔ دامنه','جلسهٔ شناخت','ثبت نکات بازبینی'])[((i-1)%4)+1],
 'گردش کار ساختگی برای پیش‌نمایش',
 case when i%4<>0 then now()+(i-4)*interval '1 day' end,
 case when i in (4,7) then now()-interval '2 hours' end
from generate_series(1,10) i on conflict(id) do nothing;

insert into mym_crm.leads(id,source,name,contact,company,subject,body,created_at)
values
 ('9d000005-0000-4000-8000-000000000001','manual','مخاطب قدیمی نمونه','old-inquiry@example.test','سازمان نمونه','ارزیابی نیاز قدیمی','برای دسته‌بندی درخواست‌ها راهکار ساده‌ای نیاز داریم.',now()-interval '12 days'),
 ('9d000005-0000-4000-8000-000000000002','web','درخواست بستهٔ نمونه','closed-inquiry@example.test','سازمان نمونه','ارزیابی اتصال فرم‌ها','زمان شروع پروژه قطعی نبود.',now()-interval '18 days')
on conflict(id) do nothing;
insert into mym_crm.lead_tracking(id,stage,updated_at)
values('9d000005-0000-4000-8000-000000000001','new',now()-interval '12 days'),
 ('9d000005-0000-4000-8000-000000000002','closed',now()-interval '18 days')
on conflict(id) do nothing;
commit;
