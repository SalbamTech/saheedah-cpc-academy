# Security and privacy

Report a vulnerability privately to the repository owner; do not open a public issue containing exploit details or learner data.

The current version has no accounts, server database, advertising, analytics, or remote learner-data transmission. Progress, notes, errors, settings, and upload reports remain in browser storage unless the learner explicitly exports a JSON backup. Do not enter protected health information or upload patient records.

Imported JSON is schema-validated. Uploaded files are never executed and never become active course content automatically. Complex document extraction is intentionally an adapter boundary. Keep dependencies current, review service-worker changes carefully, escape learner input through React, and never add secrets to client code.
