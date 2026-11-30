-- Bulk generation, reissue and login tests leave all real rows unchanged.
begin;
do $$
declare
 response jsonb; row_data jsonb; old_code text; fresh_code text;
 admin_key text:=gen_random_uuid()::text; voter_key text:=gen_random_uuid()::text;
 old_hash text; initial_reserved integer;
begin
 if exists(select 1 from people.season where year=2098) or exists(select 1 from people.employee where city='__short_code_qa__') then raise exception 'QA fixture is already in use'; end if;
 select count(*) into initial_reserved from people.issued_code;
 insert into people.employee(id,name,city)
 select '__short_code_qa_'||lpad(i::text,3,'0'),'QA Short '||lpad(i::text,3,'0'),'__short_code_qa__' from generate_series(1,300) i;
 insert into people.season(year,status,is_test) values(2098,'draft',1);
 insert into people.session(token_hash,role,expires) values(admin_key,'admin',now()+interval '1 hour');
 response:=public.people_api('codes','{"year":2098,"city":"__short_code_qa__"}',admin_key,'qa');
 assert not response ? 'error','Bulk generation must succeed';
 assert jsonb_array_length(response->'rows')=300,'All 300 employees must receive codes';
 for row_data in select * from jsonb_array_elements(response->'rows') loop
  assert row_data->>2 ~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$','Every code must contain exactly four allowed symbols';
 end loop;
 assert (select count(distinct v->>2) from jsonb_array_elements(response->'rows') v)=300,'Codes in a batch must be unique';
 assert (select count(*) from people.issued_code)=initial_reserved+300,'All issued hashes must be reserved';
 assert not exists(select 1 from people.participation p where p.year=2098 and not exists(select 1 from people.issued_code c where c.code_hash=p.code_hash)),'Each active code must be reserved';
 old_code:=response->'rows'->0->>2;
 old_hash:=encode(sha256(convert_to(old_code,'UTF8')),'hex');
 response:=public.people_api('codes','{"year":2098,"city":"__short_code_qa__"}',admin_key,'qa');
 assert jsonb_array_length(response->'rows')=0,'Codes must not be disclosed a second time';
 update people.season set status='open' where year=2098;
 response:=public.people_api('login',jsonb_build_object('code',' '||lower(old_code)||' '),voter_key,'qa-short-codes');
 assert response->>'ok'='true','Four-character codes must allow lowercase and surrounding whitespace';
 response:=public.people_api('state','{}',voter_key,'qa');
 assert response->>'role'='voter','Short code must create a voter session';
 response:=public.people_api('codes','{"year":2098,"employee":"__short_code_qa_001","replace":true}',admin_key,'qa');
 assert jsonb_array_length(response->'rows')=1,'Reissue must issue exactly one code';
 fresh_code:=response->'rows'->0->>2;
 assert fresh_code<>old_code,'Reissue must not repeat the previous code';
 assert exists(select 1 from people.issued_code where code_hash=old_hash),'Old hash must stay reserved after reissue';
 response:=public.people_api('state','{}',voter_key,'qa');
 assert response->'role'='null'::jsonb,'Reissue must revoke the old session';
 response:=public.people_api('login',jsonb_build_object('code',old_code),voter_key,'qa-short-codes');
 assert response ? 'error','Reissued old code must no longer work';
 response:=public.people_api('login',jsonb_build_object('code',fresh_code),voter_key,'qa-short-codes');
 assert response->>'ok'='true','Reissued four-character code must work';
 response:=public.people_api('reset-codes','{"year":2098,"confirm":"2098"}',admin_key,'qa');
 assert response->>'revoked'='300','Revocation must clear all 300 active codes';
 assert (select count(*) from people.issued_code)=initial_reserved+301,'Revocation must keep reservations';
 response:=public.people_api('restart-season','{"year":2098,"confirm":"ПЕРЕЗАПУСК 2098"}',admin_key,'qa');
 assert response->>'ok'='true','Restart must still succeed';
 assert (select count(*) from people.issued_code)=initial_reserved+301,'Restart must keep reservations';
 response:=public.people_api('backup','{"year":2098}',admin_key,'qa');
 assert jsonb_array_length(response->'backup'->'issued_code')=initial_reserved+301,'Backups must include reservations';
 -- Existing long codes remain valid without being shortened or rehashed.
 insert into people.participation(year,employee,code_hash) values(2098,'__short_code_qa_001',encode(sha256(convert_to('ABCDEF-123456-ABCDEF','UTF8')),'hex'));
 update people.season set status='open' where year=2098;
 response:=public.people_api('login','{"code":"abcdef-123456-abcdef"}',voter_key,'qa-short-codes');
 assert response->>'ok'='true','Existing long codes must remain valid';
end $$;
rollback;
