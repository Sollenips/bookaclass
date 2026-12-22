-- Isolated Stripe test records. No client access and no production bookings.
create table public.stripe_test_accounts (
  admin_id uuid primary key references auth.users(id) on delete cascade,
  account_id text not null unique,
  created_at timestamptz not null default now()
);
create table public.stripe_test_payments (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references auth.users(id) on delete cascade,
  session_id text unique,
  amount_cents integer not null check (amount_cents > 0),
  fee_cents integer not null check (fee_cents >= 0),
  connected_account text,
  status text not null default 'created' check (status in ('created','open','paid','expired','failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.stripe_test_accounts enable row level security;
alter table public.stripe_test_payments enable row level security;
revoke all on public.stripe_test_accounts, public.stripe_test_payments from anon, authenticated;
grant all on public.stripe_test_accounts, public.stripe_test_payments to service_role;
