-- Run as the trusted database operator and pass only the SHA-256 digest.
\set ON_ERROR_STOP on
insert into mym_crm.engine_credential(singleton, digest)
values (true, decode(:'crm_engine_digest', 'hex'))
on conflict (singleton) do update set digest=excluded.digest;
