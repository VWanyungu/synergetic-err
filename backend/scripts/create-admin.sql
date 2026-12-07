-- Creates the first Admin. Run with psql, passing the values as variables:
--   psql -v email='you@org.co.ke' -v password='a-long-password' -v first='Admin' -v last='User' -f create-admin.sql
-- The password is hashed in the database with bcrypt (cost 10), which the app's sign-in accepts.
\set ON_ERROR_STOP on
CREATE EXTENSION IF NOT EXISTS pgcrypto;

BEGIN;

WITH u AS (
  INSERT INTO users (id, first_name, last_name, email, password_hash, username, status, is_verified)
  VALUES (
    gen_random_uuid(), :'first', :'last', :'email',
    crypt(:'password', gen_salt('bf', 10)),
    split_part(:'email', '@', 1), 'active', false
  )
  RETURNING id
)
INSERT INTO roles (attribute_id, user_id, role, scope_type, granted_by)
SELECT gen_random_uuid(), id, 'Admin', 'global', id FROM u;

COMMIT;

SELECT u.email, r.role FROM users u JOIN roles r ON r.user_id = u.id AND r.revoked_at IS NULL WHERE u.email = :'email';
