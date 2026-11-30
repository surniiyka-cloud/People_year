-- All fixtures and votes are rolled back, including changes to sessions.
begin;
do $$
declare
 response jsonb; payload jsonb; baseline text;
 voter_key text:=gen_random_uuid()::text;
 admin_key text:=gen_random_uuid()::text;
begin
 if exists(select 1 from people.season where year=2098) or exists(select 1 from people.employee where id like '__three_vote_qa_%') then
  raise exception 'QA fixtures already exist';
 end if;
 select md5(coalesce(string_agg(to_jsonb(t)::text,'' order by id),'')) into baseline from people.ballot t;
 insert into people.employee(id,name,city,active) values
 ('__three_vote_qa_voter','QA Voter','QA',1),
 ('__three_vote_qa_a','QA Alpha','QA',1),
 ('__three_vote_qa_b','QA Beta','QA',1),
 ('__three_vote_qa_c','QA Gamma','QA',1),
 ('__three_vote_qa_inactive','QA Inactive','QA',0);
 insert into people.season(year,status,is_test) values(2098,'open',0);
 insert into people.participation values(2098,'__three_vote_qa_voter','qa-'||voter_key,0);
 insert into people.session(token_hash,role,year,employee,code_hash,expires)
 values(voter_key,'voter',2098,'__three_vote_qa_voter','qa-'||voter_key,now()+interval '1 hour');
 insert into people.session(token_hash,role,expires) values(admin_key,'admin',now()+interval '1 hour');
 response:=public.people_api('vote','{"candidates":["__three_vote_qa_a","__three_vote_qa_b","__three_vote_qa_c"]}','no-session','qa');
 assert response->>'http_status'='401','Anonymous vote must fail';
 for payload in select value from jsonb_array_elements('[
 {},
 {"candidate":"__three_vote_qa_a"},
 {"candidates":null},
 {"candidates":"__three_vote_qa_a"},
 {"candidates":[]},
 {"candidates":["__three_vote_qa_a"]},
 {"candidates":["__three_vote_qa_a","__three_vote_qa_b"]},
 {"candidates":["__three_vote_qa_a","__three_vote_qa_b","__three_vote_qa_c","__three_vote_qa_voter"]},
 {"candidates":["__three_vote_qa_a","__three_vote_qa_a","__three_vote_qa_c"]},
 {"candidates":["__three_vote_qa_voter","__three_vote_qa_b","__three_vote_qa_c"]},
 {"candidates":["__three_vote_qa_a","missing","__three_vote_qa_c"]},
 {"candidates":["__three_vote_qa_a","__three_vote_qa_inactive","__three_vote_qa_c"]},
 {"candidates":["__three_vote_qa_a",null,"__three_vote_qa_c"]},
 {"candidates":["__three_vote_qa_a",3,"__three_vote_qa_c"]},
 {"candidates":["__three_vote_qa_a",{},"__three_vote_qa_c"]}
 ]'::jsonb) loop
  response:=public.people_api('vote',payload,voter_key,'qa');
  assert response ? 'error','Invalid ballot must fail';
  assert not exists(select 1 from people.ballot where year=2098),'Invalid ballot must not record any choice';
  assert exists(select 1 from people.participation where year=2098 and used=0),'Invalid ballot must not consume the code';
 end loop;
 update people.season set status='closed' where year=2098;
 response:=public.people_api('vote','{"candidates":["__three_vote_qa_a","__three_vote_qa_b","__three_vote_qa_c"]}',voter_key,'qa');
 assert response ? 'error','Closed season must reject the ballot';
 assert not exists(select 1 from people.ballot where year=2098),'Closed season must not record any choice';
 update people.season set status='open' where year=2098;
 response:=public.people_api('vote','{"candidates":["__three_vote_qa_a","__three_vote_qa_b","__three_vote_qa_c"]}',voter_key,'qa');
 assert response->>'ok'='true','Three distinct choices must succeed';
 assert (select count(*) from people.ballot where year=2098)=3,'Exactly three votes must be recorded';
 assert (select count(distinct candidate) from people.ballot where year=2098)=3,'All recorded candidates must be distinct';
 assert (select count(*) from people.participation where year=2098 and used=1)=1,'Exactly one voter must be marked as participated';
 response:=public.people_api('public-stats','{}','no-session','qa');
 assert response->>'voted'='1','Turnout must count one person, not three choices';
 response:=public.people_api('vote','{"candidates":["__three_vote_qa_a","__three_vote_qa_b","__three_vote_qa_c"]}',voter_key,'qa');
 assert response ? 'error','Repeat ballot must fail';
 assert (select count(*) from people.ballot where year=2098)=3,'Repeat ballot must not add votes';
 response:=public.people_api('dashboard','{"year":2098}',admin_key,'qa');
 assert jsonb_array_length(response->'ranking')=3,'Admin must see candidate totals while open';
 assert (select sum((v->>'votes')::integer) from jsonb_array_elements(response->'ranking') v)=3,'Open ranking must count all three choices';
 response:=public.people_api('export','{"year":2098,"kind":"ranking"}',admin_key,'qa');
 assert jsonb_array_length(response->'rows')=3,'Admin must export the open ranking';
 response:=public.people_api('dashboard','{"year":2098}',voter_key,'qa');
 assert response->>'http_status'='403','Voters must not access rankings';
 response:=public.people_api('export','{"year":2098,"kind":"ranking"}',voter_key,'qa');
 assert response->>'http_status'='403','Voters must not export rankings';
 response:=public.people_api('dashboard','{"year":2098}','anonymous','qa');
 assert response->>'http_status'='401','Anonymous visitors must not access rankings';
 update people.season set status='closed' where year=2098;
 response:=public.people_api('dashboard','{"year":2098}',admin_key,'qa');
 assert jsonb_array_length(response->'ranking')=3,'Closed ranking must contain three candidates';
 assert (select sum((v->>'votes')::integer) from jsonb_array_elements(response->'ranking') v)=3,'Ranking must count three votes';
 assert baseline is not distinct from (select md5(coalesce(string_agg(to_jsonb(t)::text,'' order by id),'')) from people.ballot t where year<>2098),'Other votes must remain unchanged';
end $$;
rollback;
