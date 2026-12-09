-- M-01 · Fix surprise_items visibility (SECURITY_AUDIT S-01)
--
-- The previous SELECT policy repeated the parent surprise's status/reveal_at
-- checks and never checked the item's own status or reveal_at, so draft and
-- time-locked items leaked to the partner once the parent surprise was live.
-- The parent check now also matches `surprises` / `surprise_translations`,
-- which treat 'scheduled' (with publish_at in the past) as visible.

drop policy "Members can view revealed surprise items" on public.surprise_items;

create policy "Members can view revealed surprise items"
on public.surprise_items
for select
to authenticated
using (
  exists (
    select 1
    from public.surprises s
    where s.id = surprise_items.surprise_id
      and public.is_space_member(s.space_id)
      and (
        public.is_space_owner(s.space_id)
        or (
              s.status in ('scheduled', 'published')
          and s.publish_at <= now()
          and (s.reveal_at is null or s.reveal_at <= now())
          and surprise_items.status = 'published'
          and (surprise_items.reveal_at is null or surprise_items.reveal_at <= now())
        )
      )
  )
);
