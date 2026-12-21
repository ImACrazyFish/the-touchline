-- Phase 4: FM's own rivalry levels for the save's rivals, used by the rivalry tracker.
alter table public.saves add column if not exists rival_details jsonb; -- [{name, level, intensity}]
