begin;

create table if not exists mym_crm.sales_documents (
  id uuid primary key default gen_random_uuid(), kind text not null check(kind in ('proposal','contract')),
  number text not null unique, title text not null check(length(btrim(title)) between 3 and 160),
  contact_id uuid references mym_crm.contacts on delete set null,
  deal_id uuid references mym_crm.deals on delete set null,
  proposal_id uuid unique references mym_crm.sales_documents on delete restrict,
  client_name text not null check(length(btrim(client_name)) between 2 and 160), client_email text,
  client_company text not null default '', client_phone text not null default '',
  body jsonb not null check(jsonb_typeof(body)='object' and octet_length(body::text)<=95000),
  valid_until date, draft_version int not null default 1,
  status text not null default 'draft' check(
    (kind='proposal' and status in ('draft','sent','viewed','approved','changes_requested','declined','converted','canceled')) or
    (kind='contract' and status in ('draft','sent','viewed','accepted','canceled'))
  ),
  revision integer not null default 0, released_version integer,
  sent_at timestamptz, first_viewed_at timestamptz, last_viewed_at timestamptz, view_count int not null default 0,
  responded_at timestamptz, responder_name text, responder_ip inet, selected_option text,
  accepted_copy_sent_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists mym_sales_doc_status on mym_crm.sales_documents(kind,status,updated_at desc);
create table if not exists mym_crm.document_sequences (
  kind text not null, year integer not null, next_number bigint not null, primary key(kind,year)
);
create table if not exists mym_crm.document_versions (
  document_id uuid not null references mym_crm.sales_documents on delete cascade,
  revision integer not null, digest bytea not null unique check(octet_length(digest)=32),
  snapshot jsonb not null check(jsonb_typeof(snapshot)='object'),
  created_at timestamptz not null default now(),
  primary key(document_id,revision)
);
create table if not exists mym_crm.proposal_comments (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references mym_crm.sales_documents on delete cascade,
  author text not null check(author in ('client','admin')), body text not null check(length(btrim(body)) between 1 and 4000),
  revision integer not null, created_by uuid references auth.users on delete set null, created_at timestamptz not null default now()
);
create index if not exists mym_sales_proposal_comments on mym_crm.proposal_comments(proposal_id,created_at);
create table if not exists mym_crm.campaigns (
  id uuid primary key default gen_random_uuid(), name text not null check(length(btrim(name)) between 2 and 160),
  segment_key text not null check(segment_key in ('lost_leads','unfollowed','lost_deals','won_customers')),
  goal text not null check(length(btrim(goal)) between 3 and 1000),
  status text not null default 'draft' check(status in ('draft','sending','sent')),
  created_by uuid references auth.users on delete set null, sent_at timestamptz, created_at timestamptz not null default now()
);
create table if not exists mym_crm.campaign_emails (
  id uuid primary key default gen_random_uuid(), campaign_id uuid not null references mym_crm.campaigns on delete cascade,
  contact_id uuid references mym_crm.contacts on delete set null, lead_id uuid,
  to_name text not null, to_email text not null, context jsonb not null default '{}',
  subject text, body_text text,
  status text not null default 'pending' check(status in ('pending','drafted','ready','skipped','sent','failed')),
  error text, sent_at timestamptz, revision integer not null default 1, unique(campaign_id,to_email)
);
create table if not exists mym_crm.sales_delivery (
  key text primary key, lease uuid, lease_until timestamptz, sent_at timestamptz, created_at timestamptz not null default now()
);
do $$
declare tab text;
begin
  foreach tab in array array['sales_documents','document_sequences','document_versions','proposal_comments','campaigns','campaign_emails','sales_delivery'] loop
    execute format('alter table mym_crm.%I enable row level security',tab);
    execute format('revoke all on mym_crm.%I from public,anon,authenticated,service_role',tab);
  end loop;
end;
$$;

create or replace function mym_crm.sales_doc_number(p_kind text,p_year int) returns text
language plpgsql set search_path='' as $$
declare n bigint; prefix text;
begin
  if p_year not between 1300 and 1600 or p_kind not in ('proposal','contract') then raise invalid_parameter_value; end if;
  prefix:=case p_kind when 'proposal' then 'AP' else 'AR' end;
  insert into mym_crm.document_sequences as seq(kind,year,next_number)
    values(p_kind,p_year,coalesce((select max(substring(number from '[0-9]+$')::bigint) from mym_crm.sales_documents
      where number like prefix||'-'||p_year||'-%'),0)+1)
    on conflict(kind,year) do update set next_number=seq.next_number+1 returning next_number into n;
  return prefix||'-'||p_year||'-'||lpad(n::text,greatest(4,length(n::text)),'0');
end;
$$;

create or replace function mym_crm.sales_doc_snapshot(p_row mym_crm.sales_documents) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('id',p_row.id,'kind',p_row.kind,'number',p_row.number,'title',p_row.title,'body',p_row.body,
    'client_name',p_row.client_name,'client_email',p_row.client_email,'client_company',p_row.client_company,
    'client_phone',p_row.client_phone,'valid_until',p_row.valid_until,
    'contact_id',p_row.contact_id,'deal_id',p_row.deal_id);
$$;

create or replace function public.mym_crm_docs_read(p_section text,p_args jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  actor text:=mym_crm.actor_role();
  target uuid:=nullif(p_args->>'id','')::uuid;
  result jsonb;
  skip int:=greatest(0,least(100000,coalesce((p_args->>'offset')::int,0)));
begin
  if actor is null then raise insufficient_privilege; end if;
  case p_section
  when 'documents' then
    select coalesce(jsonb_agg(to_jsonb(x)),'[]') into result from (
      select id,kind,number,title,client_name,client_company,status,revision,view_count,updated_at,selected_option,sent_at
      from mym_crm.sales_documents
      where kind=p_args->>'kind' and (coalesce(p_args->>'state','')='' or
        (p_args->>'state'='action' and status in ('draft','changes_requested','approved','sent','viewed')) or status=p_args->>'state')
        and (coalesce(p_args->>'q','')='' or strpos(lower(concat_ws(' ',title,number,client_name,client_company)),lower(left(p_args->>'q',160)))>0)
      order by updated_at desc,id offset skip limit 51
    ) x;
  when 'document' then
    select to_jsonb(d)||jsonb_build_object('snapshot',v.snapshot,'comments',
      (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at),'[]') from (
        select id,author,body,revision,created_at from mym_crm.proposal_comments where proposal_id=d.id order by created_at desc limit 200
      ) x),'contract_id',(select c.id from mym_crm.sales_documents c where c.proposal_id=d.id))
    into result from mym_crm.sales_documents d left join mym_crm.document_versions v on v.document_id=d.id and v.revision=d.revision where d.id=target;
  when 'campaigns' then
    select coalesce(jsonb_agg(to_jsonb(x)),'[]') into result from (
      select c.*,(select count(*) from mym_crm.campaign_emails i where i.campaign_id=c.id) recipients,
        (select count(*) from mym_crm.campaign_emails i where i.campaign_id=c.id and status='sent') sent
      from mym_crm.campaigns c order by created_at desc,id offset skip limit 51
    ) x;
  when 'campaign' then
    select to_jsonb(c)||jsonb_build_object('emails',(select coalesce(jsonb_agg(to_jsonb(e) order by e.to_name),'[]')
      from mym_crm.campaign_emails e where e.campaign_id=c.id))
    into result from mym_crm.campaigns c where c.id=target;
  else raise invalid_parameter_value;
  end case;
  if result is null then raise no_data_found; end if;
  return result;
end;
$$;

create or replace function mym_crm.sales_campaign_candidates(segment text)
returns table(contact_id uuid,lead_id uuid,to_name text,to_email text,context jsonb)
language sql stable set search_path='' as $$
  select distinct on (lower(raw.email)) raw.cid,raw.lid,raw.name,lower(raw.email),raw.context
  from (
    select null::uuid cid,p.id lid,p.name,p.contact email, p.updated_at,
      jsonb_build_object('subject',p.subject,'stage',p.stage,'challenge',left(coalesce(l.body,(
        select m.body from mym_private.messages m where m.request_id=p.id and not advisor order by seq limit 1
      ),''),1800)) context
    from mym_crm.pipeline p left join mym_crm.leads l on l.id=p.id
    where (segment='lost_leads' and p.stage='closed') or
          (segment='unfollowed' and p.stage in ('new','review') and p.updated_at < now()-interval '7 days'
           and not exists(select from mym_crm.lead_conversions x where x.lead_id=p.id))
    union all
    select c.id,c.lead_id,c.full_name,c.email,d.updated_at,jsonb_build_object('subject',d.title,'stage',d.stage_key,'challenge',left(coalesce(d.lost_reason,c.notes),1800))
    from mym_crm.deals d join mym_crm.contacts c on c.id=d.contact_id
    where (segment='lost_deals' and d.status='lost') or (segment='won_customers' and d.status='won')
  ) raw where raw.email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  order by lower(raw.email),raw.updated_at desc,raw.lid,raw.cid limit 20;
$$;

create or replace function public.mym_crm_docs_write(p_action text,p_args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor text:=mym_crm.actor_role();
  target uuid:=nullif(p_args->>'id','')::uuid;
  d mym_crm.sales_documents;
  release mym_crm.document_versions;
  target_kind text:=p_args->>'kind';
  contact uuid:=nullif(p_args->>'contact_id','')::uuid;
  deal uuid:=nullif(p_args->>'deal_id','')::uuid;
  opt jsonb;
  result jsonb:='true';
begin
  if actor is null or actor not in ('owner','admin','operator') then raise insufficient_privilege; end if;
  if p_action like 'document_%' and target is not null then
    select * into strict d from mym_crm.sales_documents where id=target for update;
  elsif p_action like 'document_%' and p_action<>'document_save' then
    raise invalid_parameter_value;
  end if;
  case p_action
  when 'document_save' then
    if contact is not null and deal is not null and not exists(select from mym_crm.deals i where i.id=deal and i.contact_id=contact) then
      raise invalid_parameter_value;
    end if;
    if d.id is null then
      insert into mym_crm.sales_documents(kind,number,title,contact_id,deal_id,client_name,client_email,client_company,client_phone,body,valid_until)
      values(target_kind,mym_crm.sales_doc_number(target_kind,(p_args->>'year')::int),p_args->>'title',contact,deal,p_args->>'client_name',
        nullif(lower(p_args->>'client_email'),''),coalesce(p_args->>'client_company',''),coalesce(p_args->>'client_phone',''),
        p_args->'body',nullif(p_args->>'valid_until','')::date) returning * into d;
    else
      if d.status in ('accepted','approved','converted','canceled') or target_kind<>d.kind then raise insufficient_privilege; end if;
      if d.draft_version is distinct from (p_args->>'draft_version')::int then raise exception 'stale_document' using errcode='40001'; end if;
      update mym_crm.sales_documents set title=p_args->>'title',contact_id=contact,deal_id=deal,client_name=p_args->>'client_name',
       client_email=nullif(lower(p_args->>'client_email'),''),client_company=coalesce(p_args->>'client_company',''),client_phone=coalesce(p_args->>'client_phone',''),
       body=p_args->'body',valid_until=nullif(p_args->>'valid_until','')::date,draft_version=draft_version+1,updated_at=now()
      where id=d.id returning * into d;
    end if;
    target:=d.id;
    result:=to_jsonb(d);
  when 'document_issue' then
    if d.status not in ('draft','sent','viewed','changes_requested','declined') then raise insufficient_privilege; end if;
    if d.draft_version is distinct from (p_args->>'draft_version')::int or d.revision is distinct from (p_args->>'revision')::int then
      raise exception 'stale_document' using errcode='40001';
    end if;
    if d.kind='proposal' and (
      jsonb_typeof(d.body->'options') is distinct from 'array' or d.valid_until is null or d.valid_until<(now() at time zone 'Asia/Tehran')::date
    ) then raise invalid_parameter_value; end if;
    if d.kind='proposal' and jsonb_array_length(d.body->'options') not between 2 and 3 then raise invalid_parameter_value; end if;
    insert into mym_crm.document_versions(document_id,revision,digest,snapshot)
      values(d.id,d.revision+1,decode(p_args->>'digest','hex'),mym_crm.sales_doc_snapshot(d));
    update mym_crm.sales_documents set status='sent',revision=revision+1,released_version=draft_version,sent_at=now(),
      responder_name=null,responder_ip=null,responded_at=null,selected_option=null,first_viewed_at=null,last_viewed_at=null,view_count=0,updated_at=now()
    where id=d.id returning * into d;
    if d.kind='proposal' and d.deal_id is not null then perform mym_crm.sales_move(d.deal_id,'proposal',null,null,true); end if;
    result:=to_jsonb(d);
  when 'document_cancel' then
    if d.status in ('accepted','approved','converted','canceled') then raise insufficient_privilege; end if;
    update mym_crm.sales_documents set status='canceled',updated_at=now() where id=target;
  when 'document_reopen' then
    if d.status not in ('canceled','declined','changes_requested') then raise insufficient_privilege; end if;
    update mym_crm.sales_documents set status='draft',released_version=null,updated_at=now() where id=target;
  when 'document_delete' then
    if d.status not in ('draft','canceled') then raise insufficient_privilege; end if;
    delete from mym_crm.sales_documents where id=target;
  when 'document_comment' then
    if d.kind<>'proposal' or d.status not in ('sent','viewed','changes_requested','approved','declined','converted') then raise insufficient_privilege; end if;
    insert into mym_crm.proposal_comments(proposal_id,author,body,revision,created_by)
     values(target,'admin',btrim(p_args->>'body'),d.revision,auth.uid()) returning id into target;
    result:=to_jsonb(target);
  when 'document_convert' then
    if d.kind<>'proposal' then raise invalid_parameter_value; end if;
    select id into target from mym_crm.sales_documents where proposal_id=d.id;
    if found then return to_jsonb(target); end if;
    if d.status<>'approved' then raise insufficient_privilege; end if;
    select * into strict release from mym_crm.document_versions where document_id=d.id and revision=d.revision;
    select v into strict opt from jsonb_array_elements(release.snapshot->'body'->'options') as v where v->>'id'=d.selected_option;
    contact:=nullif(release.snapshot->>'contact_id','')::uuid;
    deal:=nullif(release.snapshot->>'deal_id','')::uuid;
    if contact is not null and not exists(select from mym_crm.contacts c where c.id=contact) then contact:=null; end if;
    if deal is not null and not exists(select from mym_crm.deals x where x.id=deal) then deal:=null; end if;
    if contact is null then
      contact:=mym_crm.sales_contact(release.snapshot->>'client_name',release.snapshot->>'client_email',release.snapshot->>'client_phone',
        mym_crm.sales_company(release.snapshot->>'client_company'),'manual',null,null);
    end if;
    insert into mym_crm.sales_documents(kind,number,title,contact_id,deal_id,proposal_id,client_name,client_email,client_company,client_phone,body)
    values('contract',mym_crm.sales_doc_number('contract',(p_args->>'year')::int),left('قرارداد '||(release.snapshot->>'title'),160),
       contact,deal,d.id,release.snapshot->>'client_name',release.snapshot->>'client_email',
       release.snapshot->>'client_company',release.snapshot->>'client_phone',
       (p_args->'body')||jsonb_build_object('amount_toman',opt->'price','duration_label',opt->>'durationNote','payment_terms',opt->>'paymentNote'))
    returning id into target;
    update mym_crm.sales_documents set status='converted',contact_id=contact,updated_at=now() where id=d.id;
    result:=to_jsonb(target);
  when 'campaign_create' then
    insert into mym_crm.campaigns(name,segment_key,goal,created_by) values(p_args->>'name',p_args->>'segment',p_args->>'goal',auth.uid()) returning id into target;
    insert into mym_crm.campaign_emails(campaign_id,contact_id,lead_id,to_name,to_email,context)
      select target,c.contact_id,c.lead_id,c.to_name,c.to_email,c.context from mym_crm.sales_campaign_candidates(p_args->>'segment') c;
    result:=to_jsonb(target);
  when 'campaign_edit','campaign_skip' then
    perform 1 from mym_crm.campaign_emails where id=target for update;
    if not found then raise no_data_found; end if;
    if exists(select from mym_crm.sales_delivery l where l.key='campaign_email:'||target::text
      and (l.sent_at is not null or l.lease_until>now())) then raise exception 'campaign_locked' using errcode='40001'; end if;
    if p_action='campaign_skip' then
      update mym_crm.campaign_emails set status='skipped',revision=revision+1 where id=target and status<>'sent';
    else
      update mym_crm.campaign_emails set subject=btrim(p_args->>'subject'),body_text=btrim(p_args->>'body'),revision=revision+1,
        status=case when (p_args->>'approve')::boolean then 'ready' else 'drafted' end,error=null where id=target and status<>'sent';
    end if;
    if not found then raise no_data_found; end if;
  when 'campaign_sent' then
    if actor not in ('owner','admin') then raise insufficient_privilege; end if;
    if not exists(select from mym_crm.sales_delivery l where l.key='campaign_email:'||target::text and l.sent_at is not null)
      then raise no_data_found; end if;
    update mym_crm.campaign_emails set status='sent',sent_at=coalesce(sent_at,now()),error=null where id=target and status in ('ready','failed','sent') returning campaign_id into deal;
    if not found then raise no_data_found; end if;
    update mym_crm.campaigns c set status=case when exists(select from mym_crm.campaign_emails e where e.campaign_id=deal and e.status not in ('sent','skipped')) then 'sending' else 'sent' end,
      sent_at=now() where c.id=deal;
  when 'campaign_failed' then
    if actor not in ('owner','admin') then raise insufficient_privilege; end if;
    update mym_crm.campaign_emails set status='failed',error=left(p_args->>'error',300) where id=target and status='ready';
    if not found then raise no_data_found; end if;
  else raise invalid_parameter_value;
  end case;
  perform mym_crm.sales_audit(p_action,target);
  return result;
end;
$$;

create or replace function public.mym_crm_public_doc(p_action text,p_kind text,p_digest text,p_args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare d mym_crm.sales_documents; v mym_crm.document_versions; next_status text; comment text; result jsonb;
begin
  if p_digest is null or p_digest !~ '^[a-f0-9]{64}$' or p_kind not in ('proposal','contract') then raise no_data_found; end if;
  if p_action <> 'read' and not exists(
    select from mym_crm.engine_credential where digest=sha256(convert_to(p_args->>'server_proof','UTF8'))
  ) then raise insufficient_privilege; end if;
  select * into v from mym_crm.document_versions where digest=decode(p_digest,'hex');
  if not found then raise no_data_found; end if;
  if p_action='read' then
    select * into d from mym_crm.sales_documents where id=v.document_id;
  else
    select * into d from mym_crm.sales_documents where id=v.document_id for update;
  end if;
  if not found or d.kind<>p_kind or d.revision<>v.revision or d.status in ('draft','canceled') then raise no_data_found; end if;
  case p_action
  when 'read' then null;
  when 'view' then
    update mym_crm.sales_documents set status=case when status='sent' then 'viewed' else status end,
      first_viewed_at=coalesce(first_viewed_at,now()),last_viewed_at=now(),view_count=view_count+1
      where id=d.id returning * into d;
  when 'respond' then
    if d.status not in ('sent','viewed') then raise exception 'already_responded' using errcode='40001'; end if;
    if d.kind='proposal' and (v.snapshot->>'valid_until')::date < (now() at time zone 'Asia/Tehran')::date then raise invalid_parameter_value; end if;
    next_status:=p_args->>'status';
    if d.kind='contract' then
      if next_status is distinct from 'accepted' or (p_args->>'agreed')::boolean is distinct from true then raise invalid_parameter_value; end if;
    else
      if next_status is null or next_status not in ('approved','declined','changes_requested') then raise invalid_parameter_value; end if;
    end if;
    if coalesce(length(btrim(p_args->>'name')),0) not between 2 and 160 then raise invalid_parameter_value; end if;
    if next_status='approved' and not exists(select from jsonb_array_elements(v.snapshot->'body'->'options') item where item->>'id'=p_args->>'option') then
      raise invalid_parameter_value;
    end if;
    comment:=nullif(btrim(p_args->>'comment'),'');
    if length(comment)>4000 or (next_status='changes_requested' and comment is null) then raise invalid_parameter_value; end if;
    update mym_crm.sales_documents set status=next_status,responded_at=now(),responder_name=btrim(p_args->>'name'),
      responder_ip=nullif(p_args->>'ip','')::inet,selected_option=case when next_status='approved' then p_args->>'option' end,
      updated_at=now() where id=d.id and status in ('sent','viewed') returning * into d;
    if not found then raise exception 'already_responded' using errcode='40001'; end if;
    perform mym_crm.sales_audit('document_'||next_status,d.id,jsonb_build_object('revision',d.revision));
    if comment is not null and d.kind='proposal' then
      insert into mym_crm.proposal_comments(proposal_id,author,body,revision) values(d.id,'client',comment,d.revision);
    end if;
  else raise invalid_parameter_value;
  end case;
  result:=(v.snapshot - 'contact_id' - 'deal_id')||jsonb_build_object('status',d.status,'revision',d.revision,'responded_at',d.responded_at,
    'responder_name',d.responder_name,'responder_ip',case when d.kind='contract' and d.status='accepted' then host(d.responder_ip) end,'selected_option',d.selected_option,'copy_sent',d.accepted_copy_sent_at is not null,
    'expired',d.kind='proposal' and (v.snapshot->>'valid_until')::date < (now() at time zone 'Asia/Tehran')::date,
    'comments',(select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at),'[]') from (
      select id,author,body,created_at from mym_crm.proposal_comments where proposal_id=d.id and revision=d.revision order by created_at desc limit 100
    ) x));
  return result;
end;
$$;

-- Server-only delivery reservations prevent parallel sends. The provider also gets
-- the same idempotency key when a serverless retry follows a failed acknowledgement.
create or replace function public.mym_crm_sales_delivery(p_secret text,p_action text,p_args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare k text:=p_args->>'key'; ticket uuid:=nullif(p_args->>'lease','')::uuid; result jsonb; target uuid;
begin
  if p_secret is null or p_secret !~ '^[a-f0-9]{64}$' or not exists(select from mym_crm.engine_credential where digest=sha256(convert_to(p_secret,'UTF8')))
    then raise insufficient_privilege; end if;
  if k is null or k !~ '^[a-z_]+:[0-9a-f:-]{16,100}$' then raise invalid_parameter_value; end if;
  if p_action='claim' then
    if k like 'campaign_email:%' then
      target:=split_part(k,':',2)::uuid;
      perform 1 from mym_crm.campaign_emails where id=target and status in ('ready','failed','sent')
        and revision=(p_args->>'revision')::int for update;
      if not found then raise exception 'campaign_changed' using errcode='40001'; end if;
    end if;
    ticket:=gen_random_uuid();
    insert into mym_crm.sales_delivery as old(key,lease,lease_until) values(k,ticket,now()+interval '90 seconds')
      on conflict(key) do update set lease=excluded.lease,lease_until=excluded.lease_until
      where old.sent_at is null and (old.lease_until is null or old.lease_until<=now())
      returning jsonb_build_object('lease',old.lease) into result;
    return coalesce(result,(select jsonb_build_object('sent',sent_at is not null) from mym_crm.sales_delivery where key=k));
  elsif p_action='finish' then
    update mym_crm.sales_delivery set sent_at=now(),lease=null,lease_until=null where key=k and lease=ticket returning 'true'::jsonb into result;
    if found and k like 'contract_copy:%' then
      target:=split_part(k,':',2)::uuid;
      update mym_crm.sales_documents set accepted_copy_sent_at=coalesce(accepted_copy_sent_at,now()) where id=target and status='accepted';
    end if;
  elsif p_action='release' then
    update mym_crm.sales_delivery set lease=null,lease_until=null where key=k and lease=ticket returning 'true'::jsonb into result;
  else raise invalid_parameter_value;
  end if;
  return coalesce(result,'false'::jsonb);
end;
$$;

create or replace function public.mym_crm_sales_insight(p_action text,p_args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor text:=mym_crm.actor_role(); target uuid:=(p_args->>'id')::uuid; result jsonb:='true';
begin
  if actor is null or actor not in ('owner','admin','operator') then raise insufficient_privilege; end if;
  case p_action
  when 'ai_score' then
    if not exists(select from mym_crm.pipeline where id=target) then raise no_data_found; end if;
    insert into mym_crm.lead_insights(lead_id,ai_score,ai_score_rationale,ai_scored_at)
    values(target,(p_args->>'score')::int,left(p_args->>'reason',600),now()) on conflict(lead_id)
      do update set ai_score=excluded.ai_score,ai_score_rationale=excluded.ai_score_rationale,ai_scored_at=excluded.ai_scored_at;
  when 'ai_summary' then
    if jsonb_typeof(p_args->'summary') is distinct from 'array' or jsonb_array_length(p_args->'summary') not between 3 and 5
      or length((p_args->'summary')::text)>4000 then raise invalid_parameter_value; end if;
    update mym_crm.contacts set ai_summary=p_args->'summary',ai_summary_at=now() where id=target;
    if not found then raise no_data_found; end if;
  when 'ai_next_action' then
    update mym_crm.deals set ai_next_action=left(p_args->>'text',1200),ai_next_action_at=now() where id=target;
    if not found then raise no_data_found; end if;
  when 'ai_campaign' then
    update mym_crm.campaign_emails e set subject=left(p_args->>'subject',160),body_text=left(p_args->>'body',2500),revision=revision+1,status='drafted',error=null
    where id=target and status in ('pending','drafted','failed') and not exists(
      select from mym_crm.sales_delivery l where l.key='campaign_email:'||e.id::text and (l.sent_at is not null or l.lease_until>now()));
    if not found then raise no_data_found; end if;
  when 'ai_content' then
    if not exists(select from mym_crm.pipeline where id=target) then raise no_data_found; end if;
    insert into mym_crm.activities(contact_id,deal_id,type,title,body,created_by)
      select contact_id,deal_id,'note','پیشنهاد محتوای پیگیری',left(p_args->>'text',1800),auth.uid()
        from mym_crm.lead_conversions where lead_id=target;
  when 'ai_contract','ai_followup','ai_assistant' then null;
  else raise invalid_parameter_value;
  end case;
  perform mym_crm.sales_audit(p_action,target);
  return result;
end;
$$;

revoke all on function public.mym_crm_docs_read(text,jsonb),public.mym_crm_docs_write(text,jsonb),
  public.mym_crm_public_doc(text,text,text,jsonb),public.mym_crm_sales_delivery(text,text,jsonb),
  public.mym_crm_sales_insight(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.mym_crm_docs_read(text,jsonb),public.mym_crm_docs_write(text,jsonb),
  public.mym_crm_sales_insight(text,jsonb) to authenticated;
grant execute on function public.mym_crm_public_doc(text,text,text,jsonb) to anon,authenticated;
grant execute on function public.mym_crm_sales_delivery(text,text,jsonb) to anon;
revoke all on function mym_crm.sales_doc_number(text,int),mym_crm.sales_doc_snapshot(mym_crm.sales_documents),
  mym_crm.sales_campaign_candidates(text) from public,anon,authenticated,service_role;
commit;
