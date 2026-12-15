#!/bin/sh
# Removes every qa-w5-* test store and what hangs off it (cascades), plus admin audit rows about them.
psql postgres://bayo:bayo@localhost:5432/bayo -q <<'SQL'
delete from admin_audit where target_id in (select id::text from stores where slug like 'qa-w5-%')
   or detail::text like '%qa-w5-%';
delete from stores where slug like 'qa-w5-%';
select 'left', count(*) from stores where slug like 'qa-w5-%';
SQL
