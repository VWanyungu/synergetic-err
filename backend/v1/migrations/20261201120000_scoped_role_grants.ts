import type { Knex } from 'knex';

const NONE = '00000000-0000-0000-0000-000000000000';

// A role grant now carries its own scope, so one person can be Risk Champion for two departments (two rows).
// users.department_id / division_id stay as a display "home" and are no longer used for access.
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('roles', (t) => {
    t.uuid('department_id').nullable().references('id').inTable('departments').onDelete('CASCADE').index();
    t.uuid('division_id').nullable().references('id').inTable('divisions').onDelete('CASCADE').index();
  });

  // Carry each existing grant's scope over from the user. A grant whose user has none stays null, which still means "sees nothing".
  await knex.raw(`
    update roles r set department_id = u.department_id
    from users u where u.id = r.user_id and r.revoked_at is null and r.role in ('Risk Champion', 'Department Lead')`);
  await knex.raw(`
    update roles r set division_id = u.division_id
    from users u where u.id = r.user_id and r.revoked_at is null and r.role = 'Division Lead'`);

  await knex.raw('drop index if exists roles_user_role_active_uq');
  await knex.raw(`
    create unique index roles_active_grant_uq on roles
    (user_id, role, coalesce(department_id, '${NONE}'::uuid), coalesce(division_id, '${NONE}'::uuid))
    where revoked_at is null`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('drop index if exists roles_active_grant_uq');
  // Back to one active grant per (user, role): keep the oldest.
  await knex.raw(`
    update roles set revoked_at = now(), revoke_reason = 'Scoped grant collapsed on rollback'
    where revoked_at is null and attribute_id in (
      select attribute_id from (
        select attribute_id, row_number() over (partition by user_id, role order by granted_at, attribute_id) as n
        from roles where revoked_at is null
      ) d where d.n > 1
    )`);
  await knex.raw('create unique index roles_user_role_active_uq on roles (user_id, role) where revoked_at is null');
  await knex.schema.alterTable('roles', (t) => {
    t.dropColumn('department_id');
    t.dropColumn('division_id');
  });
}
