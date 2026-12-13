# Clinic Appointment and Patient Records System

ITE 18 backend project by Queenith Jean G. Bigaran and Khizha Rhizhane Duquesa. This repository contains the NestJS REST API for clinic staff to manage appointments, patient records, consultations, and prescriptions.

## What it supports

- Staff sign in with JWT bearer authentication. The system has administrator, doctor, and receptionist roles, with route permissions and record ownership checks.
- Staff manage patients, doctors, schedules, and appointments. Appointment status changes use explicit workflow actions: `scheduled`, `checked_in`, `in_progress`, `completed`, `cancelled`, and `no_show`.
- Doctors manage their own consultations and prescriptions. Clinical fields are encrypted with AES-256-GCM.
- Doctors can generate printable prescription PDFs and issue or retrieve digitally signed academic prescriptions. Signing uses a self-signed academic certificate; it is not an official PNPKI certificate.
- Administrators can view operational analytics and audit reports. Database access is split across restricted runtime accounts for authentication, clinic operations, clinical records, documents, audit, and analytics.

## Repository layout

- `clinic-backend/src/` contains the NestJS modules, PostgreSQL migrations, and acceptance checks.
- `clinic-backend/docs/acceptance/` records feature implementation and verification scope.
- `clinic-backend/Dockerfile` describes the container build.

## Requirements

- Node.js 26 (see the Dockerfile)
- npm
- PostgreSQL

## Local setup

1. Create a PostgreSQL database and configure the seven restricted runtime accounts listed in `clinic-backend/.env.example`. Use the separate credentials in `clinic-backend/.env.migration.example` for schema changes.
2. From `clinic-backend/`, install the locked dependencies and create a local environment file:

   ```bash
   npm ci
   cp .env.example .env
   ```

3. Fill in local database passwords, `JWT_SECRET`, and `FIELD_ENCRYPTION_KEY`. Keep real secrets out of Git. Use synthetic records for academic demonstrations.
4. Apply schema migrations using the separate migration configuration and credentials. Do not use application runtime accounts for schema changes.
5. Start the API from `clinic-backend/`:

   ```bash
   npm run start:dev
   ```

The API listens on the configured `APP_HOST` and `PORT`. The sample development configuration binds to `127.0.0.1:3000`.

## Useful commands

Run from `clinic-backend/`:

```bash
npm run build
npm run start:dev
npm run start:prod
npm test
npm run test:e2e
```

## Deployment and project limits

The acceptance notes document a provisioned Render PostgreSQL database. At the latest documented deployment checkpoint, the public NestJS API service and frontend integration were still pending. Public access therefore depends on completing and verifying those deployment steps. Production configuration requires TLS, restricted database identities, injected secrets, and an explicit allowed CORS origin.

This is an academic backend using synthetic demonstration data. It is not a certified production electronic health record, and the current academic signing certificate does not establish PNPKI trust or legal validity for prescriptions. See the acceptance reports for tested behavior and remaining limitations.
