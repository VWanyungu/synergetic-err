import type { Knex } from 'knex';

// Versions saved before titles were tracked have none, so a later title edit had nothing to compare against.
// Assume those versions carry the risk's current title (right unless it was renamed before titles were tracked).
export async function up(knex: Knex): Promise<void> {
  await knex.raw('UPDATE risk_description_versions v SET title = r.title FROM risks r WHERE r.id = v.risk_id AND v.title IS NULL');
}

export async function down(): Promise<void> {}
