# Task 27 - Deployment Configuration and Readiness

## 1. Project Information

- Project: CliniQ - Clinic Appointment and Patient Records System
- Course: ITE 18 - Application Development and Emerging Technologies
- Track: Backend Development
- Branch: dev_duquesa
- Acceptance date: December 8, 2026
- Environment: Local Windows development
- Data classification: Synthetic academic test data

## 2. Objective

Prepare the existing NestJS backend for cloud deployment
while preserving local development functionality,
restricted database accounts, authentication,
authorization, document integrity, and clinical data.

## 3. Environment Configuration

Implemented separate development and production
configuration validation.

Development configuration retains:

- Local ignored environment files.
- Loopback PostgreSQL connectivity.
- Dedicated clinic_db_dev database.
- Existing local application binding.
- Existing protected Windows document storage.

Production configuration requires:

- Injected operating system environment variables.
- Validated PostgreSQL DNS hostname.
- Dedicated deployment database.
- TLS certificate verification.
- Seven restricted runtime database identities.
- Distinct runtime database passwords.
- Hosting-compatible application binding.
- Valid JWT secret and field encryption key.
- Explicit frontend origin configuration.
- Absolute private document storage directory.

Production runtime configuration rejects migration
credentials and development staff credentials.

Production migration configuration rejects application
runtime credentials and application secrets.

Missing production secrets do not fall back to local files.

## 4. Database Connectivity

PostgreSQL connection configuration supports verified TLS
for production connections.

An optional trusted provider CA certificate is supported.

All seven runtime database services retain their expected
database username verification and now compare the actual
database name against validated configuration.

Standalone database verification utilities also support
configurable database identities.

Automatic schema synchronization, schema deletion,
migration execution, extension installation, and routine
SQL logging remain disabled.

| Runtime account | Verified privileges |
| --- | ---: |
| AUTH | 7 |
| OPS | 13 |
| CLINICAL | 12 |
| DOCUMENT | 6 |
| ANALYTICS | 3 |
| AUDIT_WRITER | 2 |
| AUDIT_READER | 3 |
| Total | 46 |

Unexpected privileges: 0.
Missing privileges: 0.

Each runtime pool remains capped at three connections.

The aggregate configured runtime pool ceiling is 21
connections per application instance.

## 5. HTTP Configuration

Implemented explicit frontend origin validation
and restricted CORS configuration.

Development permits approved loopback frontend origins.

Production requires explicitly configured HTTPS origins.

Wildcard origins and malformed origin configurations
are rejected.

Supported request headers include Authorization,
Content-Type, and Accept.

Prescription download headers exposed to approved
frontend origins include:

- Content-Disposition
- X-Content-SHA256
- X-Certificate-Revoked
- X-Signature-Trust

Cookie credential sharing is disabled.

Existing Helmet middleware, JWT authentication,
role-based authorization, and DTO validation are retained.

CORS is a browser response-access mechanism and
does not replace authentication or authorization.

## 6. Document Storage Portability

Production document storage uses an explicitly configured
absolute directory outside the application directory.

Provisioned storage directories are validated before
production application startup.

Existing storage protections are retained:

- UUID-based document storage keys.
- Path traversal restrictions.
- Symbolic-link validation.
- Exclusive file creation.
- SHA-256 integrity verification.
- PDF size and format validation.
- Restricted document retrieval authorization.

Document issuance rollback cleanup now resolves its
storage root using the portable configuration helper.

The existing policy for uncertain database commit outcomes
is retained.

Independent CMS verification directory configuration
supports development and production environments.

## 7. OpenSSL Portability

Academic PDF verification now supports configurable
OpenSSL executable resolution.

The existing Windows executable remains the local
development default.

Production requires an absolute OpenSSL executable path.

Existing CMS verification logic, signature coverage checks,
certificate fingerprint verification, and tampering
rejection logic remain unchanged.

The certificate remains academic and self-signed.

Official PNPKI issuance is not claimed.

## 8. Container Build Preparation

Created a multi-stage Dockerfile using the proposed
Node.js 26 Debian Bookworm image family.

The Dockerfile specifies:

- Locked dependency installation.
- NestJS compilation.
- Production dependency preparation.
- OpenSSL and CA certificate installation.
- PDF font asset inclusion.
- Non-root runtime user.
- Environment-based production configuration.
- Compiled JavaScript application startup.

Created .dockerignore exclusions for local credentials,
private keys, certificate bundles, generated documents,
database backups, logs, and development artifacts.

Docker CLI was unavailable on the development computer.

The Dockerfile has not yet been built or executed.

Linux container compatibility, native dependencies,
and container security remain subject to actual testing.

## 9. Compiled Application Artifacts

| Component | Verified result |
| --- | --- |
| Compiled entry point | dist/main.js |
| Migration data source | Present |
| Compiled migrations | 29 |
| TypeORM entity metadata | 18/18 |
| PDF font assets | 5 |
| Package lock file | Present |

The compiled application successfully started using
the existing local development configuration.

All seven runtime database connections were established.

The compiled application returned HTTP 200.

An unauthenticated request to a protected endpoint
returned HTTP 401.

## 10. Acceptance Results

| Checkpoint | Result |
| --- | --- |
| Configurable database identity | 7/7 PASS |
| Deployment configuration source | 5/5 PASS |
| Deployment configuration acceptance | 31/31 PASS |
| Runtime privilege verification | 7/7 PASS |
| HTTP configuration source | 5/5 PASS |
| HTTP configuration acceptance | 22/22 PASS |
| Live CORS acceptance | 9/9 PASS |
| Document storage integration | 3/3 PASS |
| OpenSSL portability integration | 3/3 PASS |
| Portability source validation | 5/5 PASS |
| Portability configuration acceptance | 16/16 PASS |
| Permanent document integrity | 2/2 PASS |
| Signed prescription HTTP acceptance | 25/25 PASS |
| Issuance portability integration | 4/4 PASS |
| Production build preflight | 8/8 PASS |
| Issuance configuration acceptance | 6/6 PASS |
| Deployment verification utilities | 2/2 PASS |
| Final deployment source | 6/6 PASS |
| Compiled database regression | 4/4 PASS |
| Compiled runtime connections | 7/7 PASS |
| Compiled migration connection | 1/1 PASS |
| Compiled entity metadata | 18/18 PASS |
| Production environment loading | 5/5 PASS |
| Compiled application smoke test | 2/2 PASS |
| Analytics HTTP security acceptance | 52/52 PASS |

These are cumulative development checkpoints and may
contain overlapping assertions.

They do not constitute one independent full-system
production security assessment.

## 11. Permanent Document Evidence

Document identifier:

    84eefb90-89fc-42e3-a4eb-80df873aeef6

Verified SHA-256:

    3231adb64df03190d39a54ebce1dad6d2fa4278a0e3848c6a767a333ee90e9bb

Verified byte length: 34905.

Authenticated retrieval returned the original signed bytes.

Unauthorized administrator and receptionist document
retrieval remained prohibited.

No new permanent prescription was issued during
Task 27 portability acceptance.

## 12. Task 25 Evidence Reconciliation

The previously outstanding analytics HTTP security
acceptance suite was executed against the compiled
application.

Verified result: 52/52 PASS.

All seven administrator analytics reports remained
functional.

Unauthenticated, doctor, and receptionist access
restrictions remained enforced.

Malformed dates, oversized reporting ranges, actor
injection, duplicate parameters, and tampered JWTs
were rejected.

No prohibited confidential response fields were detected.

No clinical records or appointments were modified.

Authentication audit events generated by successful
test logins were retained.

## 13. Known Limitations

- Actual cloud PostgreSQL connectivity is untested.
- Actual remote TLS certificate verification is untested.
- Cloud database role provisioning is pending.
- Cloud provider compatibility and budget are unresolved.
- Docker image build and Linux execution are untested.
- Native Linux Argon2 execution is untested.
- Persistent disk mounting and ownership are untested.
- Production signing execution remains untested.
- End-to-end issuance rollback regression is pending.
- Reverse-proxy trust configuration remains pending.
- Distributed rate limiting remains pending.
- Production staff provisioning remains pending.
- Official PNPKI certificate integration remains pending.
- Refresh token rotation and MFA remain pending.
- Frontend integration and remote acceptance remain pending.
- Full production security certification is not claimed.

The academic certificate remains pinned to its original
doctor identity and certificate fingerprint.

Cloud provisioning must preserve or explicitly reconcile
these restrictions.

Development seed scripts remain development-only.

Only synthetic academic demonstration data may be used
for the planned publicly accessible deployment.

## 14. Conclusion

Task 27 implemented deployment-sensitive configuration,
verified TLS configuration policy, restricted CORS,
portable document storage configuration, configurable
OpenSSL resolution, portable issuance paths, and
container build preparation.

Local compiled application functionality, database
metadata, restricted database privileges, analytics
authorization, and permanent signed document integrity
were verified.

Actual infrastructure deployment and Linux runtime
acceptance remain separate subsequent milestones.
