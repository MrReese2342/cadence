-- Run as the schema owner after creating the separate cadence_app role.
GRANT USAGE ON SCHEMA cadence TO cadence_app;
GRANT SELECT, INSERT ON cadence.accounts TO cadence_app;
GRANT UPDATE (created_tracker) ON cadence.accounts TO cadence_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON cadence.trackers, cadence.entries TO cadence_app;
GRANT SELECT, INSERT, UPDATE (password_hash, google_subject) ON cadence.credentials TO cadence_app;
GRANT SELECT, INSERT, DELETE ON cadence.sessions TO cadence_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON cadence.auth_limits TO cadence_app;
GRANT SELECT ON cadence.notification_owner TO cadence_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON cadence.push_devices, cadence.visit_days TO cadence_app;
GRANT SELECT, INSERT, UPDATE ON cadence.traffic TO cadence_app;
