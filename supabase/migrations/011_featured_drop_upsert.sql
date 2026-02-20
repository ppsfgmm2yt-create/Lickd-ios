-- Allow authenticated users to insert/update featured_drop (app syncs when loading today's drop)
create policy "Featured drop authenticated insert" on public.featured_drop
  for insert with check (auth.uid() is not null);
create policy "Featured drop authenticated update" on public.featured_drop
  for update using (auth.uid() is not null) with check (auth.uid() is not null);
