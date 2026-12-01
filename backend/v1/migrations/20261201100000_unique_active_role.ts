import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // A user can now hold several roles, but never the same one twice. Retire any existing duplicates (keeping the oldest) so the index can be built.
  await knex.raw(`
    update roles set revoked_at = now(), revoke_reason = 'Duplicate grant removed'
    where revoked_at is null and attribute_id in (
      select attribute_id from (
        select attribute_id, row_number() over (partition by user_id, role order by granted_at, attribute_id) as n
        from roles where revoked_at is null
      ) d where d.n > 1
    )
  `);
  await knex.raw('create unique index roles_user_role_active_uq on roles (user_id, role) where revoked_at is null');
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('drop index if exists roles_user_role_active_uq');
}
