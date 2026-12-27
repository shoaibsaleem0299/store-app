-- Close public (anon / authenticated) access to the database and storage.
-- The app reaches Postgres through Prisma as the table owner, which is not affected.

-- 1. Row level security on every table. No policies means no public access.
alter table public.categories            enable row level security;
alter table public.products              enable row level security;
alter table public.option_types          enable row level security;
alter table public.option_values         enable row level security;
alter table public.variants              enable row level security;
alter table public.variant_option_values enable row level security;
alter table public.cart_items            enable row level security;
alter table public.orders                enable row level security;
alter table public.order_items           enable row level security;
alter table public.profiles              enable row level security;

drop policy if exists "Allow public read access to profiles" on public.profiles;
drop policy if exists "Allow users to update their own profile" on public.profiles;
drop policy if exists "Users manage their own cart" on public.cart_items;
drop policy if exists "Users see their own orders" on public.orders;

-- 2. Remove grants on existing tables, sequences and functions.
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

-- 3. Keep objects created later closed too.
alter default privileges for role postgres in schema public revoke all on tables    from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated;
alter default privileges for role postgres revoke execute on functions from public;

-- 4. Storage: images stay publicly viewable, but only the server can write them.
drop policy if exists "Allow public insert to uploads bucket" on storage.objects;
drop policy if exists "Allow public update to uploads bucket" on storage.objects;
drop policy if exists "Allow public delete from uploads bucket" on storage.objects;
