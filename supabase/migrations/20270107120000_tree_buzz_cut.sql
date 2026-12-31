-- One more hairstyle for the characters by the tree: a buzz cut.
-- Only widens what tree_characters.hair accepts; no saved character changes.
alter table public.tree_characters
  drop constraint tree_characters_hair,
  add constraint tree_characters_hair check (hair in ('bald', 'buzz', 'short', 'curly', 'bun', 'ponytail', 'long', 'braids'));
