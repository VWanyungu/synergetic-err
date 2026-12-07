-- Seeds the 8 departments and 6 divisions, same values as backend/v1/seeds/04_risks.ts.
-- Safe to re-run: matches on name and updates code/description. Deletes nothing (unlike the dev seed).
-- Risk categories are not a table: they are the fixed list RISK_CATEGORIES in backend/v1/routers/risksRouter.ts, nothing to insert.
--   psql ... -f seed-departments-divisions.sql
\set ON_ERROR_STOP on
BEGIN;

INSERT INTO departments (name, code, description) VALUES
  ('People',       'PPL', 'Workforce talent, professional licences, labour relations and employee welfare.'),
  ('Legal',        'LEG', 'Contracts, statutory compliance, litigation and regulatory exposure.'),
  ('Finance',      'FIN', 'Treasury, financial controls, budgeting, liquidity and accounting.'),
  ('IT',           'IT',  'Information systems, network infrastructure, data governance and cybersecurity.'),
  ('Projects',     'PRJ', 'Capital project delivery, contract variations, schedules and handovers.'),
  ('HSSE',         'HSE', 'Health, workplace safety, site security and environmental sustainability.'),
  ('Commercial',   'COM', 'Off-take contracts, power purchase agreements, customer relations and tariff risks.'),
  ('Supply Chain', 'SCM', 'Procurement, vendor reliability, logistics, warehousing and spares.')
ON CONFLICT (name) DO UPDATE SET code = EXCLUDED.code, description = EXCLUDED.description;

INSERT INTO divisions (name, code, description) VALUES
  ('Development Management', 'DM', 'Approvals, permits, land acquisition and development pipeline.'),
  ('Mechanical',             'ME', 'Plant equipment, turbines, mechanical maintenance and spare parts.'),
  ('Civil',                  'CV', 'Civil infrastructure, access roads, structures, foundations and drainage.'),
  ('Electrical',             'EL', 'Substations, protection relays, transformers and grid connections.'),
  ('TLM',                    'TL', 'Transmission lines, towers, wayleaves and line maintenance crews.'),
  ('Corporate Services',     'CS', 'Corporate administration, facilities management and business support.')
ON CONFLICT (name) DO UPDATE SET code = EXCLUDED.code, description = EXCLUDED.description;

COMMIT;

SELECT 'departments' AS "table", id, name, code FROM departments
UNION ALL SELECT 'divisions', id, name, code FROM divisions ORDER BY 1, 3;
