import type { Knex } from 'knex';

// A history version now snapshots the title as well as the description. Older versions have no title (null).
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('risk_description_versions', (t) => {
    t.string('title', 255);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('risk_description_versions', (t) => {
    t.dropColumn('title');
  });
}
