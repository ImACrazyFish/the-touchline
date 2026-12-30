-- Lost your private link, and no browser shows your clubs any more? Run this in the Supabase SQL editor.
-- Fill in the email address you once signed up with and your app's address. The answer is a new private
-- link: open it in your browser. Nothing is deleted. An older private link stops working.
with input as (
  select 'you@example.com' as email, 'https://your-app.vercel.app' as app
), key as (
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') || 'aA1!' as value
), changed as (
  update auth.users u set
    encrypted_password = extensions.crypt(key.value, extensions.gen_salt('bf')),
    raw_user_meta_data = coalesce(u.raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('device_key', key.value)
  from input, key where u.email = lower(input.email)
  returning u.email, key.value
)
select input.app || '/open#' || rtrim(translate(replace(encode(convert_to(changed.email || E'\n' || changed.value, 'UTF8'), 'base64'), E'\n', ''), '+/', '-_'), '=') as private_link
from changed, input;
