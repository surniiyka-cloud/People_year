begin;
do $$
declare
 ids text[]; test_key text:=gen_random_uuid()::text; main_key text:=gen_random_uuid()::text;
 admin_key text:=gen_random_uuid()::text; result jsonb;
begin
 if exists(select 1 from people.season where year in (2098,2099)) then raise exception 'QA season already exists'; end if;
 select array_agg(id) into ids from (select id from people.employee where active=1 order by id limit 4) q;
 assert array_length(ids,1)=4,'Four candidates required';
 insert into people.season(year,status,is_test) values(2098,'open',1),(2099,'open',0);
 insert into people.participation(year,employee,code_hash) values(2098,ids[1],'qa-test-'||test_key),(2099,ids[1],'qa-main-'||main_key);
 insert into people.session(token_hash,role,year,employee,code_hash,expires) values
 (test_key,'voter',2098,ids[1],'qa-test-'||test_key,now()+interval '1 hour'),
 (main_key,'voter',2099,ids[1],'qa-main-'||main_key,now()+interval '1 hour');
 insert into people.session(token_hash,role,expires) values(admin_key,'admin',now()+interval '1 hour');
 result:=public.people_api('vote',jsonb_build_object('candidates',ids[2:4]),test_key,'qa');
 assert result->>'ok'='true','Test season vote must succeed';
 result:=public.people_api('public-stats','{}',test_key,'qa');
 assert result->>'year'='2098' and result->>'voted'='1','Voter must see turnout of their test season';
 result:=public.people_api('public-stats','{"year":2099}',test_key,'qa');
 assert result->>'year'='2098','Voter cannot switch turnout by forging the year';
 result:=public.people_api('public-stats','{}',main_key,'qa');
 assert result->>'year'='2099' and result->>'voted'='0','Other season turnout must stay zero';
 result:=public.people_api('dashboard','{"year":2098}',admin_key,'qa');
 assert jsonb_array_length(result->'ranking')=3,'Admin must see three candidates in the voted test year';
 result:=public.people_api('dashboard','{"year":2099}',admin_key,'qa');
 assert result->'ranking'='[]'::jsonb,'Other year ranking must remain empty';
 result:=public.people_api('public-stats','{"year":2098}',admin_key,'qa');
 assert result->>'year'='2098' and result->>'voted'='1','Admin may request a specific season';
 result:=public.people_api('public-stats','{"year":2098}','anonymous','qa');
 assert result->>'year'='2099' and result->>'voted'='0','Anonymous visitors must stay on the main season';
 assert (select count(*) from people.ballot where year=2098)=3,'One test voter must contribute three choices';
 assert (select count(*) from people.ballot where year=2099)=0,'Other season ballots must not change';
 update people.participation set code_hash=null where year=2098;
 result:=public.people_api('public-stats','{}',test_key,'qa');
 assert result->>'year'='2099','Revoked sessions must not select a private test season';
end $$;
rollback;
