-- M-21 · Revoke table privileges the API roles never need (SECURITY_AUDIT S-15)
--
-- Supabase's defaults grant anon and authenticated every table privilege,
-- including TRUNCATE, REFERENCES and TRIGGER. RLS governs SELECT/INSERT/UPDATE/
-- DELETE, but TRUNCATE is not subject to RLS. PostgREST exposes no TRUNCATE,
-- so this is defence in depth: the client roles keep only the DML they use.

revoke truncate, references, trigger
on all tables in schema public
from anon, authenticated;

-- Same for tables created later by the migration role.
alter default privileges for role postgres in schema public
revoke truncate, references, trigger on tables from anon, authenticated;
