insert into auth.users values
 ('40000000-0000-4000-8000-000000000001','owner@example.test',now()),
 ('40000000-0000-4000-8000-000000000002','niloofar@example.test',now()),
 ('40000000-0000-4000-8000-000000000003','parsa@example.test',now());
insert into mym_private.administrators values('40000000-0000-4000-8000-000000000001');
insert into mym_private.requests(id,owner_id,topic,subject,status,created_at,updated_at) values
 ('50000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000002','assistant','دستیار جست‌وجوی اسناد داخلی','open',now()-interval '2 hours',now()-interval '2 hours'),
 ('50000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000003','workflow','سامان‌دهی جریان فروش','active',now()-interval '3 days',now()-interval '3 days'),
 ('50000000-0000-4000-8000-000000000003','40000000-0000-4000-8000-000000000002','workflow','مسیر پیگیری درخواست‌های مشتری','closed',now()-interval '6 days',now()-interval '6 days');
insert into mym_private.messages(id,request_id,author_id,advisor,body,created_at) values
 (gen_random_uuid(),'50000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000002',false,'می‌خواهیم همکاران بتوانند دستورالعمل‌های داخلی را با یک پرسش پیدا کنند. اولین گام را برای یک آزمایش کوچک پیشنهاد می‌دهید؟',now()-interval '2 hours'),
 (gen_random_uuid(),'50000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000003',false,'پیگیری و دسته‌بندی درخواست‌ها در چند فایل پراکنده انجام می‌شود.',now()-interval '3 days'),
 (gen_random_uuid(),'50000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000001',true,'در گام اول با هم مسیر ثبت تا پیگیری را رسم می‌کنیم.',now()-interval '3 days');
insert into mym_crm.leads(id,source,name,contact,company,subject,body,created_at) values
 ('60000000-0000-4000-8000-000000000001','web','سارا رضایی','sara@example.test','فروشگاه آبان','خودکارسازی پاسخ‌های پشتیبانی','پاسخ به پرسش‌های تکراری مشتریان زمان زیادی از تیم می‌گیرد. می‌خواهیم ابتدا یک طرح آزمایشی محدود را بررسی کنیم.',now()-interval '50 minutes'),
 ('60000000-0000-4000-8000-000000000002','widget','مهدی محمدی','mehdi@example.test','راهکار آوا','داشبورد تحلیل داده‌های فروش','برای تعریف شاخص‌های کاربردی در داشبورد فروش نیاز به مشاوره داریم.',now()-interval '5 hours'),
 ('60000000-0000-4000-8000-000000000003','telegram','آرزو کریمی','arezo@example.test','گروه کارا','نمونهٔ اولیهٔ دستیار هوشمند','مسئله ما دسته‌بندی و ارجاع کارهای تکراری است.',now()-interval '1 day'),
 ('60000000-0000-4000-8000-000000000004','manual','علی صادقی','ali@example.test','استودیو نیمروز','بازطراحی سایت و فرم تماس','به مسیر یکپارچهٔ معرفی خدمات تا ثبت درخواست نیاز داریم.',now()-interval '2 days'),
 ('60000000-0000-4000-8000-000000000005','web','نگار هاشمی','negar@example.test','داده‌پرداز سرو','سنجش عملکرد فرایند','مبنای مقایسهٔ زمان پردازش قبل و بعد را تعیین کنیم.',now()-interval '4 days'),
 ('60000000-0000-4000-8000-000000000006','manual','بهرام نوری','bahram@example.test','سپید گستر','راهنمای راه‌اندازی پایگاه دانش','منابع داخلی نیاز به دسته‌بندی و نسخه‌بندی دارند.',now()-interval '5 days');
insert into mym_crm.lead_tracking(id,stage,next_action,follow_up) values
 ('60000000-0000-4000-8000-000000000002','review','تعریف شاخص‌های فروش',current_date+2),
 ('60000000-0000-4000-8000-000000000003','proposal','مرور دامنهٔ پایلوت',current_date+3),
 ('60000000-0000-4000-8000-000000000004','won','هماهنگی جلسهٔ آغاز همکاری',current_date+1),
 ('60000000-0000-4000-8000-000000000005','review','درخواست نمونهٔ دادهٔ غیرمحرمانه',current_date+4);
update mym_crm.lead_tracking t set updated_at=l.created_at from mym_crm.leads l where l.id=t.id;
insert into mym_crm.lead_notes(lead_id,author_id,content) values
 ('60000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','برای تماس اول، حجم سؤال‌های تکراری و زمان پاسخ فعلی را بپرسید.');
insert into mym_crm.unified_users(id,channel,external_id) values
 ('70000000-0000-4000-8000-000000000001','web',repeat('1',64)),
 ('70000000-0000-4000-8000-000000000002','widget',repeat('2',64)),
 ('70000000-0000-4000-8000-000000000003','telegram',repeat('3',64));
insert into mym_crm.conversations(id,user_id,channel,status,started_at,updated_at) values
 ('80000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001','web','needs_human',now()-interval '60 minutes',now()-interval '50 minutes'),
 ('80000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000002','widget','open',now()-interval '6 hours',now()-interval '5 hours'),
 ('80000000-0000-4000-8000-000000000003','70000000-0000-4000-8000-000000000003','telegram','human',now()-interval '25 hours',now()-interval '1 day');
update mym_crm.leads set conversation_id='80000000-0000-4000-8000-000000000001' where id='60000000-0000-4000-8000-000000000001';
insert into mym_crm.messages(conversation_id,role,content,model_used,tokens_in,tokens_out,cost) values
 ('80000000-0000-4000-8000-000000000001','user','چطور جواب پرسش‌های تکراری را خودکار کنیم؟',null,0,0,0),
 ('80000000-0000-4000-8000-000000000001','assistant','برای شروع چند پرسش پرتکرار و پاسخ‌های تأییدشدهٔ آن‌ها را انتخاب کنید. با هم زمان پاسخ‌گویی را پیش و پس از یک آزمایش کوچک می‌سنجیم.','anthropic/claude-haiku-4.5',720,101,0.00123),
 ('80000000-0000-4000-8000-000000000002','user','برای گزارش فروش از چه داده‌ای شروع کنیم؟',null,0,0,0),
 ('80000000-0000-4000-8000-000000000003','user','می‌خواهم با مشاور صحبت کنم.',null,0,0,0);
insert into mym_crm.unanswered_questions(conversation_id,question) values
 ('80000000-0000-4000-8000-000000000002','برای گزارش فروش از چه داده‌ای شروع کنیم؟');
insert into mym_crm.model_usage(id,model,tokens_in,tokens_out,cost) values(gen_random_uuid(),'anthropic/claude-haiku-4.5',720,101,0.00123);
