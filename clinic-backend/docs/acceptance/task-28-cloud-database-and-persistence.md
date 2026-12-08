# Task 28 - Cloud Database and Binary Document Persistence

## Project

CliniQ - Clinic Appointment and Patient Records System

ITE 18 - Application Development and Emerging Technologies

Backend Development Track: Duquesa and Bigaran

## Hosting Configuration

- Provider: Render
- Region: Singapore
- Database: PostgreSQL 19
- Cloud database: clinic_db_demo
- Hosting plan: Free
- Infrastructure expenses: PHP 0.00
- Data classification: Synthetic academic demonstration data only

## Database Architecture

- Applied migrations: 30
- Application tables: 19
- Registered entities: 19
- Application schemas: 7
- Administrative analytics views: 7
- Dedicated migration identities: 1
- Dedicated runtime identities: 7
- Staff roles: Administrator, Doctor, Receptionist

## Cloud Database Acceptance

| Acceptance Checkpoint | Result |
| --- | --- |
| Initial migration acceptance | 12/12 PASS |
| Initial cloud role isolation | 5/5 PASS |
| Synthetic staff provisioning | 11/11 PASS |
| Synthetic fixture verification | 3/3 PASS |
| Local binary migration | 10/10 PASS |
| Local runtime privileges | 48/48 verified |
| Local binary persistence | 18/18 PASS |
| Cloud binary migration | 12/12 PASS |
| Cloud runtime privileges | 47/47 verified |
| Cloud binary negative tests | 11/11 PASS |
| Cloud academic certificate generation | 6/6 PASS |
| Cloud public certificate registration | 7/7 PASS |
| Cloud certificate validation | 12/12 PASS |
| Entity metadata verification | 19/19 PASS |

## Binary Prescription Persistence

Migration 30 introduces protected PostgreSQL BYTEA storage
for signed prescription documents.

Production signing completion persists binary PDF content
and signed document metadata within the same database
transaction.

Binary integrity is verified using SHA-256. Documents are
subject to size and PDF header validation.

The cloud DOCUMENT runtime identity cannot directly execute
the legacy metadata-only signing completion function.

Direct runtime table access is denied. Existing development
filesystem compatibility is preserved.

## Academic Digital Signatures

A separate encrypted RSA-3072 academic signing identity was
generated for cloud doctor ID 1.

The public X.509 certificate was registered in PostgreSQL.

Private keys and password-protected PKCS#12 signing bundles
remain under local control.

Environment-specific certificate pinning preserves the
separation between local and cloud signing identities.

The certificate is self-signed and is not an official
PNPKI-issued certificate.

## Production Runtime Configuration

The Dockerfile configures a protected temporary directory
for cryptographic verification operations.

The container is configured to execute as a non-root user.

Permanent production prescription files are intended to
reside in PostgreSQL rather than the ephemeral filesystem.

## Remaining Deployment and Acceptance Work

- Build and execute the Linux Docker image.
- Deploy the public NestJS API on Render.
- Configure frontend HTTPS origins and production CORS.
- Verify remote staff authentication and authorization.
- Complete end-to-end cloud prescription issuance.
- Verify signed PDF retrieval after application restart.
- Complete frontend integration and remote acceptance.
- Prepare protected database backups.

## Security Limitations

The completed acceptance tests verify the documented test
scope and do not constitute a comprehensive security audit.

The system is intended for synthetic academic demonstration
data only.

The Render free database has an expiration date. Database
persistence does not eliminate the need for backups.

Actual PNPKI integration, comprehensive row-level security,
MFA and refresh-token workflows remain outside the current
implemented scope.

The cloud database is deployed. The public NestJS web
service is not yet deployed at this checkpoint.