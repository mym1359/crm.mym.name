begin;

alter table mym_crm.admin_users add column if not exists is_active boolean not null default true;
alter table mym_crm.admin_users add column if not exists last_login_at timestamptz;
alter table mym_crm.audit_log add column if not exists actor_email text;
alter table mym_crm.audit_log add column if not exists details jsonb not null default '{}';

create table if not exists mym_crm.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check(length(btrim(name)) between 2 and 160),
  name_key text generated always as (lower(btrim(name))) stored unique,
  industry text not null default '', website text not null default '', city text not null default '',
  size_label text not null default '', notes text not null default '',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists mym_crm.contacts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references mym_crm.companies on delete set null,
  full_name text not null check(length(btrim(full_name)) between 2 and 160),
  email text, phone text not null default '', position text not null default '',
  source text not null check(source in ('website','chatbot','manual')),
  lead_id uuid, conversation_id uuid references mym_crm.conversations on delete set null,
  ai_summary jsonb, ai_summary_at timestamptz, notes text not null default '',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index if not exists mym_sales_contact_email on mym_crm.contacts(lower(email)) where email is not null;
create index if not exists mym_sales_contact_company on mym_crm.contacts(company_id);
create table if not exists mym_crm.pipeline_stages (
  key text primary key, label_fa text not null, position int not null unique,
  is_won boolean not null default false, is_lost boolean not null default false,
  check(not (is_won and is_lost))
);
insert into mym_crm.pipeline_stages(key,label_fa,position,is_won,is_lost) values
 ('new','جدید',1,false,false),('review','در حال بررسی',2,false,false),
 ('meeting','جلسهٔ مشاوره',3,false,false),('proposal','ارسال پروپوزال',4,false,false),
 ('negotiation','مذاکره',5,false,false),('won','بسته‌شده (موفق)',6,true,false),
 ('lost','بسته‌شده (ناموفق)',7,false,true)
on conflict(key) do nothing;
create table if not exists mym_crm.deals (
  id uuid primary key default gen_random_uuid(), title text not null check(length(btrim(title)) between 3 and 160),
  contact_id uuid not null references mym_crm.contacts on delete restrict,
  company_id uuid references mym_crm.companies on delete set null,
  stage_key text not null references mym_crm.pipeline_stages default 'new',
  status text not null default 'open' check(status in ('open','won','lost')),
  amount_toman bigint not null default 0 check(amount_toman between 0 and 9007199254740991),
  expected_close date, stage_entered_at timestamptz not null default now(),
  won_at timestamptz, lost_at timestamptz, lost_reason text,
  owner_email text not null, ai_next_action text, ai_next_action_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists mym_sales_deal_contact on mym_crm.deals(contact_id);
create index if not exists mym_sales_deal_company on mym_crm.deals(company_id);
create table if not exists mym_crm.activities (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references mym_crm.contacts on delete restrict,
  deal_id uuid references mym_crm.deals on delete set null,
  type text not null check(type in ('call','meeting','note','task','stage_change')),
  title text not null check(length(btrim(title)) between 2 and 160),
  body text not null default '', due_at timestamptz, done_at timestamptz,
  created_by uuid references auth.users on delete set null, created_at timestamptz not null default now()
);
create index if not exists mym_sales_activity_contact on mym_crm.activities(contact_id,created_at desc);
create index if not exists mym_sales_activity_deal on mym_crm.activities(deal_id,created_at desc);
create index if not exists mym_sales_activity_due on mym_crm.activities(due_at) where done_at is null and due_at is not null;
-- A request may originate from either existing intake. The relationship is recorded
-- separately so both intake paths keep their original identifiers and behavior.
create table if not exists mym_crm.lead_conversions (
  lead_id uuid primary key,
  contact_id uuid not null references mym_crm.contacts on delete restrict,
  deal_id uuid references mym_crm.deals on delete set null,
  converted_at timestamptz not null default now()
);
create index if not exists mym_sales_conversion_contact on mym_crm.lead_conversions(contact_id);
create table if not exists mym_crm.lead_insights (
  lead_id uuid primary key, ai_score int check(ai_score between 0 and 100),
  ai_score_rationale text, ai_scored_at timestamptz
);

do $$
declare tab text;
begin
  foreach tab in array array['companies','contacts','pipeline_stages','deals','activities','lead_conversions','lead_insights'] loop
    execute format('alter table mym_crm.%I enable row level security',tab);
    execute format('revoke all on mym_crm.%I from public,anon,authenticated,service_role',tab);
  end loop;
end;
$$;

create or replace function mym_crm.actor_role() returns text
language sql stable set search_path='' as $$
  select case when public.mym_is_admin() then 'owner'
    else (select role from mym_crm.admin_users where id=auth.uid() and is_active) end;
$$;

create or replace function mym_crm.sales_audit(p_action text, p_target uuid default null, p_details jsonb default '{}') returns void
language sql set search_path='' as $$
  insert into mym_crm.audit_log(admin_user_id,action,target,actor_email,details)
  values(auth.uid(),p_action,p_target::text,(select email from auth.users where id=auth.uid()),p_details);
$$;

create or replace function mym_crm.sales_company(p_name text) returns uuid
language plpgsql set search_path='' as $$
declare result uuid;
begin
  if coalesce(btrim(p_name),'')='' then return null; end if;
  insert into mym_crm.companies(name) values(btrim(p_name)) on conflict(name_key) do nothing returning id into result;
  return coalesce(result,(select id from mym_crm.companies where name_key=lower(btrim(p_name))));
end;
$$;

create or replace function mym_crm.sales_contact(p_name text,p_email text,p_phone text,p_company uuid,p_source text,p_lead uuid,p_conversation uuid) returns uuid
language plpgsql set search_path='' as $$
declare result uuid;
begin
  p_email:=nullif(lower(btrim(p_email)),'');
  insert into mym_crm.contacts(full_name,email,phone,company_id,source,lead_id,conversation_id)
    values(p_name,p_email,coalesce(p_phone,''),p_company,p_source,p_lead,p_conversation)
    on conflict(lower(email)) where email is not null do nothing returning id into result;
  if result is null then
    update mym_crm.contacts set company_id=coalesce(company_id,p_company),
      lead_id=coalesce(lead_id,p_lead),conversation_id=coalesce(conversation_id,p_conversation),updated_at=now()
    where lower(email)=p_email returning id into result;
  end if;
  return result;
end;
$$;

create or replace function mym_crm.sales_move(p_id uuid,p_to text,p_reason text default null,
  p_expected text default null,p_forward_only boolean default false) returns boolean
language plpgsql set search_path='' as $$
declare d mym_crm.deals; dest mym_crm.pipeline_stages; prior mym_crm.pipeline_stages;
begin
  select * into strict d from mym_crm.deals where id=p_id for update;
  select * into strict dest from mym_crm.pipeline_stages where key=p_to;
  select * into strict prior from mym_crm.pipeline_stages where key=d.stage_key;
  if p_expected is not null and p_expected<>d.stage_key then raise exception 'stale_stage' using errcode='40001'; end if;
  if d.stage_key=p_to or (p_forward_only and (d.status<>'open' or prior.position>=dest.position)) then return false; end if;
  if dest.is_lost and coalesce(length(btrim(p_reason)),0) not between 2 and 1000 then raise invalid_parameter_value; end if;
  update mym_crm.deals set stage_key=p_to,status=case when dest.is_won then 'won' when dest.is_lost then 'lost' else 'open' end,
    stage_entered_at=now(),won_at=case when dest.is_won then now() end,
    lost_at=case when dest.is_lost then now() end,lost_reason=case when dest.is_lost then btrim(p_reason) end,
    updated_at=now()
    where id=p_id;
  insert into mym_crm.activities(contact_id,deal_id,type,title,body,created_by)
  values(d.contact_id,d.id,'stage_change',left(prior.label_fa||' ← '||dest.label_fa,160),
    case when dest.is_lost then btrim(p_reason) else '' end,auth.uid());
  perform mym_crm.sales_audit('deal_move',d.id,jsonb_build_object('from',d.stage_key,'to',p_to));
  return true;
end;
$$;

create or replace function public.mym_crm_sales_read(p_section text, p_args jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  actor text:=mym_crm.actor_role();
  target uuid:=nullif(p_args->>'id','')::uuid;
  term text:=lower(left(coalesce(p_args->>'q',''),160));
  skip int:=greatest(0,least(100000,coalesce((p_args->>'offset')::int,0)));
  output jsonb;
begin
  if actor is null then raise insufficient_privilege; end if;
  case p_section
  when 'companies' then
    select coalesce(jsonb_agg(to_jsonb(row)),'[]') into output from (
      select c.id,c.name,c.industry,c.website,c.city,c.size_label,c.notes,
        (select count(*) from mym_crm.contacts i where i.company_id=c.id) contacts,
        (select count(*) from mym_crm.deals d where d.company_id=c.id) deals
      from mym_crm.companies c
      where term='' or strpos(lower(concat_ws(' ',c.name,c.industry,c.city)),term)>0 order by c.name,c.id offset skip limit 51
    ) row;
  when 'contacts' then
    select coalesce(jsonb_agg(to_jsonb(row)),'[]') into output from (
      select c.id,c.company_id,c.full_name,c.email,c.phone,c.position,c.source,c.notes,co.name as company
      from mym_crm.contacts c left join mym_crm.companies co on co.id=c.company_id
      where term='' or strpos(lower(concat_ws(' ',c.full_name,c.email,c.phone,co.name)),term)>0 order by c.full_name,c.id offset skip limit 51
    ) row;
  when 'contact' then
    select to_jsonb(c)||jsonb_build_object('company',co.name,'deals',
      (select coalesce(jsonb_agg(to_jsonb(d) order by d.created_at desc),'[]') from mym_crm.deals d where d.contact_id=c.id),
      'timeline',(select coalesce(jsonb_agg(to_jsonb(e) order by e.created_at desc),'[]') from (
        select a.id,a.type,a.title,a.body,a.due_at,a.done_at,a.created_at from mym_crm.activities a where a.contact_id=target
        union all
        select p.id,'lead',p.subject,'',null,null,p.created_at from mym_crm.lead_conversions x join mym_crm.pipeline p on p.id=x.lead_id where x.contact_id=target
        order by created_at desc limit 200
      ) e),
      'conversations',(select coalesce(jsonb_agg(jsonb_build_object(
        'id', chat.id, 'channel', chat.channel, 'updated_at', chat.updated_at,
        'messages',(select coalesce(jsonb_agg(jsonb_build_object('role',m.role,'content',m.content,'created_at',m.created_at) order by m.seq),'[]')
        from mym_crm.messages m where m.conversation_id=chat.id)) order by chat.updated_at desc),'[]')
        from mym_crm.conversations chat
        where chat.id=c.conversation_id or exists(select from mym_crm.lead_conversions x join mym_crm.pipeline pl on pl.id=x.lead_id
          where x.contact_id=c.id and pl.conversation_id=chat.id)))
    into output from mym_crm.contacts c left join mym_crm.companies co on co.id=c.company_id where c.id=target;
  when 'deals' then
    select jsonb_build_object(
      'stages',(select jsonb_agg(to_jsonb(s) order by position) from mym_crm.pipeline_stages s),
      'rows',coalesce((select jsonb_agg(to_jsonb(x)) from (
        select d.*,c.full_name as contact,c.email,co.name as company
        from mym_crm.deals d join mym_crm.contacts c on c.id=d.contact_id left join mym_crm.companies co on co.id=d.company_id
        where term='' or strpos(lower(concat_ws(' ',d.title,c.full_name,co.name)),term)>0
        order by d.stage_entered_at,d.id offset skip limit 151
      ) x),'[]'),
      'totals',coalesce((select jsonb_object_agg(stage_key,n) from (select stage_key,sum(amount_toman) n from mym_crm.deals group by stage_key) z),'{}')) into output;
  when 'deal' then
    select to_jsonb(d)||jsonb_build_object('contact',c.full_name,'recent',(select coalesce(jsonb_agg(to_jsonb(a)),'[]') from
      (select id,type,title,body,due_at,done_at,created_at from mym_crm.activities where deal_id=d.id order by created_at desc limit 5) a))
    into output from mym_crm.deals d join mym_crm.contacts c on c.id=d.contact_id where d.id=target;
  when 'activities' then
    select coalesce(jsonb_agg(to_jsonb(x)),'[]') into output from (
      select a.*,c.full_name as contact,d.title as deal from mym_crm.activities a
      join mym_crm.contacts c on c.id=a.contact_id left join mym_crm.deals d on d.id=a.deal_id
      where (target is null or a.contact_id=target)
        and (coalesce(p_args->>'type','')='' or a.type=p_args->>'type')
        and case p_args->>'state' when 'done' then a.done_at is not null when 'pending' then a.done_at is null
          when 'overdue' then a.done_at is null and a.due_at<now()
          when 'today' then a.done_at is null and (a.due_at at time zone 'Asia/Tehran')::date=(now() at time zone 'Asia/Tehran')::date else true end
      order by a.done_at nulls first,a.due_at nulls last,a.created_at desc,a.id offset skip limit 51
    ) x;
  when 'overdue' then
    select jsonb_build_object('count',count(*)) into output from mym_crm.activities
      where type='task' and done_at is null and due_at<now();
  when 'lead_meta' then
    select jsonb_build_object('contact_id',c.contact_id,'converted_at',c.converted_at,
      'ai_score',i.ai_score,'ai_score_rationale',i.ai_score_rationale,'ai_scored_at',i.ai_scored_at)
    into output from mym_crm.pipeline p left join mym_crm.lead_conversions c on c.lead_id=p.id
      left join mym_crm.lead_insights i on i.lead_id=p.id where p.id=target;
  when 'lead_meta_list' then
    select coalesce(jsonb_object_agg(p.id,jsonb_build_object('contact_id',c.contact_id,'ai_score',i.ai_score)),'{}')
    into output from mym_crm.pipeline p left join mym_crm.lead_conversions c on c.lead_id=p.id
      left join mym_crm.lead_insights i on i.lead_id=p.id
      where p.id in (select item::uuid from jsonb_array_elements_text(coalesce(p_args->'ids','[]')) item limit 51);
  when 'report' then
    select jsonb_build_object(
      'leads',(select count(*) from mym_crm.pipeline),
      'converted',(select count(*) from mym_crm.lead_conversions),
      'withDeal',(select count(*) from mym_crm.lead_conversions x where exists(select from mym_crm.deals d where d.contact_id=x.contact_id)),
      'withMeeting',(select count(*) from mym_crm.lead_conversions x where exists(select from mym_crm.deals d join mym_crm.pipeline_stages s on s.key=d.stage_key where d.contact_id=x.contact_id and s.position>=3 and not s.is_lost)),
      'withWin',(select count(*) from mym_crm.lead_conversions x where exists(select from mym_crm.deals d where d.contact_id=x.contact_id and d.status='won')),
      'sources',(select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (select source,count(*) as amount from mym_crm.pipeline group by source) x),
      'totals',(select jsonb_agg(jsonb_build_object('key',s.key,'label',s.label_fa,'amount',coalesce(d.total,0)) order by s.position) from
        mym_crm.pipeline_stages s left join (select stage_key,sum(amount_toman) total from mym_crm.deals group by stage_key) d on d.stage_key=s.key),
      'revenue',(select coalesce(jsonb_agg(to_jsonb(r)),'[]') from (select (won_at at time zone 'Asia/Tehran')::date as day,sum(amount_toman) as amount from mym_crm.deals
        where status='won' and won_at > now()-interval '13 months' group by 1) r)
    ) into output;
  when 'staff_audit' then
    if actor not in ('owner','admin') then raise insufficient_privilege; end if;
    select coalesce(jsonb_agg(to_jsonb(x)),'[]') into output from (
      select a.id,a.action,a.target,a.created_at,coalesce(a.actor_email,u.email) as email,a.details
      from mym_crm.audit_log a left join auth.users u on u.id=a.admin_user_id order by a.id desc offset skip limit 51
    ) x;
  when 'staff' then
    if actor not in ('owner','admin') then raise insufficient_privilege; end if;
    select coalesce(jsonb_agg(to_jsonb(x)),'[]') into output from (
      select u.id,u.email::text,'owner'::text as role,true as is_active,(select max(l.created_at) from mym_crm.audit_log l where l.admin_user_id=u.id and l.action='staff_login') as last_login_at
      from mym_private.administrators a join auth.users u on u.id=a.user_id
      union all
      select u.id,u.email::text,a.role,a.is_active,a.last_login_at from mym_crm.admin_users a join auth.users u on u.id=a.id
        where not exists(select from mym_private.administrators o where o.user_id=a.id)
    ) x;
  else raise invalid_parameter_value;
  end case;
  if output is null then raise no_data_found; end if;
  return output;
end;
$$;

create or replace function public.mym_crm_sales_write(p_action text,p_args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor text:=mym_crm.actor_role();
  uid uuid:=auth.uid();
  target uuid:=nullif(p_args->>'id','')::uuid;
  company uuid:=nullif(p_args->>'company_id','')::uuid;
  contact uuid:=nullif(p_args->>'contact_id','')::uuid;
  deal uuid:=nullif(p_args->>'deal_id','')::uuid;
  target_role text;
  lead record;
  lead_body text;
  email text;
  result jsonb:='true';
begin
  if actor is null then raise insufficient_privilege; end if;
  select u.email into email from auth.users u where u.id=uid;
  if p_action in ('staff_login','staff_password_update') then
    if p_action='staff_login' then update mym_crm.admin_users set last_login_at=now() where id=uid; end if;
    perform mym_crm.sales_audit(p_action,uid);
    return 'true';
  end if;
  if actor not in ('owner','admin','operator') then raise insufficient_privilege; end if;
  case p_action
  when 'company_save' then
    insert into mym_crm.companies(id,name,industry,website,city,size_label,notes)
      values(coalesce(target,gen_random_uuid()),p_args->>'name',coalesce(p_args->>'industry',''),coalesce(p_args->>'website',''),
        coalesce(p_args->>'city',''),coalesce(p_args->>'size_label',''),coalesce(p_args->>'notes',''))
    on conflict(id) do update set name=excluded.name,industry=excluded.industry,website=excluded.website,city=excluded.city,
      size_label=excluded.size_label,notes=excluded.notes,updated_at=now()
    returning id into target;
    result:=to_jsonb(target);
  when 'company_delete' then
    delete from mym_crm.companies where id=target;
    if not found then raise no_data_found; end if;
  when 'contact_save' then
    insert into mym_crm.contacts(id,company_id,full_name,email,phone,position,source,notes)
      values(coalesce(target,gen_random_uuid()),company,p_args->>'full_name',nullif(lower(btrim(p_args->>'email')),''),
      coalesce(p_args->>'phone',''),coalesce(p_args->>'position',''),'manual',coalesce(p_args->>'notes',''))
    on conflict(id) do update set company_id=excluded.company_id,full_name=excluded.full_name, email=excluded.email,phone=excluded.phone,
      position=excluded.position,notes=excluded.notes,updated_at=now() returning id into target;
    result:=to_jsonb(target);
  when 'contact_delete' then
    delete from mym_crm.contacts where id=target;
    if not found then raise no_data_found; end if;
  when 'lead_convert' then
    perform pg_advisory_xact_lock(hashtextextended(target::text,982));
    select jsonb_build_object('contact_id',l.contact_id,'deal_id',l.deal_id) into result from mym_crm.lead_conversions l where l.lead_id=target;
    if found then return result; end if;
    select * into strict lead from mym_crm.pipeline p where p.id=target;
    company:=mym_crm.sales_company(coalesce(nullif(btrim(p_args->>'company'),''),lead.company));
    contact:=mym_crm.sales_contact(coalesce(nullif(btrim(p_args->>'name'),''),lead.name),
      coalesce(nullif(btrim(p_args->>'email'),''),case when lead.contact ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then lead.contact end),
      case when lead.contact ~ '^\+?[0-9۰-۹ ()-]{6,23}$' then lead.contact else '' end,
      company,case lead.source when 'site' then 'website' when 'manual' then 'manual' else 'chatbot' end,target,lead.conversation_id);
    if coalesce((p_args->>'create_deal')::boolean,false) then
      insert into mym_crm.deals(title,contact_id,company_id,amount_toman,owner_email)
        values(lead.subject,contact,company,coalesce((p_args->>'amount_toman')::bigint,0),email) returning id into deal;
    end if;
    if lead.source='site' then
      select body into lead_body from mym_private.messages where request_id=target and not advisor order by seq limit 1;
    else select body into lead_body from mym_crm.leads where id=target; end if;
    insert into mym_crm.activities(contact_id,deal_id,type,title,body,created_by)
      values(contact,deal,'note','چالش اولیهٔ درخواست',coalesce(lead_body,lead.subject),uid);
    insert into mym_crm.lead_conversions(lead_id,contact_id,deal_id) values(target,contact,deal);
    result:=jsonb_build_object('contact_id',contact,'deal_id',deal);
  when 'deal_save' then
    if target is not null and exists(select from mym_crm.deals d where d.id=target and d.contact_id<>contact) then raise invalid_parameter_value; end if;
    select c.company_id into strict company from mym_crm.contacts c where c.id=contact;
    insert into mym_crm.deals(id,title,contact_id,company_id,amount_toman,expected_close,owner_email)
      values(coalesce(target,gen_random_uuid()),p_args->>'title',contact,company,(p_args->>'amount_toman')::bigint,
        nullif(p_args->>'expected_close','')::date,email)
    on conflict(id) do update set title=excluded.title,contact_id=excluded.contact_id,company_id=excluded.company_id,
      amount_toman=excluded.amount_toman,expected_close=excluded.expected_close,updated_at=now()
    returning id into target;
    result:=to_jsonb(target);
  when 'deal_move' then
    return to_jsonb(mym_crm.sales_move(target,p_args->>'stage',p_args->>'reason',p_args->>'expected'));
  when 'activity_save' then
    if deal is not null and not exists(select from mym_crm.deals x where x.id=deal and x.contact_id=contact) then raise invalid_parameter_value; end if;
    if p_args->>'type' not in ('call','meeting','note','task') then raise invalid_parameter_value; end if;
    insert into mym_crm.activities(contact_id,deal_id,type,title,body,due_at,created_by)
    values(contact,deal,p_args->>'type',p_args->>'title',coalesce(p_args->>'body',''),nullif(p_args->>'due_at','')::timestamptz,uid)
    returning id into target;
    result:=to_jsonb(target);
  when 'activity_done' then
    update mym_crm.activities set done_at=case when (p_args->>'done')::boolean then coalesce(done_at,now()) end
      where id=target and type<>'stage_change';
    if not found then raise no_data_found; end if;
  when 'staff_active' then
    if actor not in ('owner','admin') or target=uid or exists(select from mym_private.administrators a where a.user_id=target)
      then raise insufficient_privilege; end if;
    select role into strict target_role from mym_crm.admin_users where id=target for update;
    if target_role='admin' and actor<>'owner' then raise insufficient_privilege; end if;
    update mym_crm.admin_users set is_active=(p_args->>'active')::boolean where id=target;
  when 'staff_reset_password' then
    if actor not in ('owner','admin') then raise insufficient_privilege; end if;
    if exists(select from mym_private.administrators a where a.user_id=target) then
      if actor<>'owner' then raise insufficient_privilege; end if;
    else
      select role into strict target_role from mym_crm.admin_users where id=target and is_active;
      if target_role='admin' and actor<>'owner' then raise insufficient_privilege; end if;
    end if;
    result:=to_jsonb((select u.email::text from auth.users u where u.id=target and u.email_confirmed_at is not null));
  else raise invalid_parameter_value;
  end case;
  perform mym_crm.sales_audit(p_action,target);
  return result;
end;
$$;

revoke all on function public.mym_crm_sales_read(text,jsonb), public.mym_crm_sales_write(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.mym_crm_sales_read(text,jsonb),public.mym_crm_sales_write(text,jsonb) to authenticated;
revoke all on function mym_crm.actor_role(),mym_crm.sales_audit(text,uuid,jsonb),mym_crm.sales_company(text),
  mym_crm.sales_contact(text,text,text,uuid,text,uuid,uuid),mym_crm.sales_move(uuid,text,text,text,boolean)
  from public,anon,authenticated,service_role;
commit;
