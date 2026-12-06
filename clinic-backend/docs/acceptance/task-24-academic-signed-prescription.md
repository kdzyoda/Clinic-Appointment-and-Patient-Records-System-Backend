# Task 24 - Academic Digital Signing and Secure Prescription Retrieval

## Project Information

- Project: CliniQ - Clinic Appointment and Patient Records System
- Course: ITE 18 - Application Development and Emerging Technologies
- Implementation: Backend Track
- Development branch: dev_duquesa
- Acceptance date: December 7, 2026
- Environment: Local development
- Data classification: Synthetic academic test data

## 1. Objective

Extend the existing printable prescription functionality
with academic cryptographic signing, controlled document
issuance, protected filesystem storage, and authenticated
retrieval of the original signed prescription.

## 2. Implemented Features

- Extended encrypted clinical prescription fields.
- Professional database-driven prescription PDF generation.
- Doctor certificate registration and lifecycle protection.
- Restricted doctor signing authorization.
- PKCS12-based cryptographic PDF signing.
- Independent CMS signature verification.
- Embedded signer certificate fingerprint verification.
- Cryptographic tamper detection.
- Restricted document persistence functions.
- Unique document UUID and sequential version allocation.
- Protected filesystem storage.
- Exclusive file creation and duplicate prevention.
- SHA-256 verification before storage and during retrieval.
- Transactional document issuance and rollback handling.
- Doctor-only signed prescription retrieval.
- Database-level document ownership verification.
- Secure PDF download response headers.
- Certificate revocation and academic trust indicators.

## 3. Technical Implementation

The document module integrates:

- NestJS and TypeScript
- PostgreSQL and TypeORM
- PDFKit and pdf-lib
- @signpdf
- Node-forge
- OpenSSL
- SHA-256 content hashing
- AES-256-GCM field encryption
- JWT authentication
- Role-based access control
- Restricted PostgreSQL runtime privileges

The academic signing implementation uses a 3072-bit RSA
self-signed X.509 development certificate.

The signing bundle and private key are maintained outside
the source repository. Signing credentials are not exposed
through an HTTP endpoint.

## 4. Database Security Verification

| Runtime account | Approved privileges |
| --- | ---: |
| AUTH | 7 |
| OPS | 13 |
| CLINICAL | 12 |
| DOCUMENT | 6 |
| AUDIT_WRITER | 0 |
| AUDIT_READER | 0 |
| ANALYTICS | 0 |
| Total | 38 |

Runtime privilege verification: 7/7 PASS.

Unexpected privileges: 0.

Missing privileges: 0.

Applied database migrations: 24.

Registered database entities: 16.

The DOCUMENT runtime account accesses restricted database
functions rather than receiving unrestricted direct access
to the prescription document tables.

## 5. Permanent Academic Issuance Evidence

| Field | Value |
| --- | --- |
| Document ID | 84eefb90-89fc-42e3-a4eb-80df873aeef6 |
| Medical record ID | 38 |
| Appointment ID | 162 |
| Doctor ID | 35 |
| Certificate ID | 1 |
| Document version | 1 |
| Document status | signed |
| PDF size | 34,905 bytes |
| PDF pages | 1 |
| Issuance date | December 7, 2026 |
| Database signing completion | 01:26:43 AM PHT |
| Certificate revoked at verification | No |
| Trust classification | Academic self-signed |
| PNPKI-issued | No |

### Document Number

CLQ-RX-84EEFB9089FC42E3A4EB80DF873AEEF6

### SHA-256 Content Hash

3231adb64df03190d39a54ebce1dad6d2fa4278a0e3848c6a767a333ee90e9bb

### Registered Certificate Fingerprint

3152059442301a8768b9dea84b53b5d4a39819aa262b34158c2f556f93744238

### PDF Signature Verification

The independent CMS verification confirmed that the
embedded signer matched the registered academic certificate.

The signature ByteRange was:

    [0, 16973, 33359, 1546]

The extracted CMS signature contained 1,966 bytes.

Modification of the signed content was rejected during
independent cryptographic verification.

The committed PostgreSQL document metadata and protected
filesystem artifact contained matching SHA-256 hashes.

Exactly one permanent signed document and its corresponding
PDF were confirmed through independent verification.

## 6. Document Issuance Workflow

1. Validate doctor identity and signing authorization.
2. Retrieve finalized clinical prescription information.
3. Generate the signing-ready professional PDF.
4. Begin a READ COMMITTED database transaction.
5. Reserve the document UUID and version.
6. Sign the PDF using the authorized academic certificate.
7. Independently verify the embedded cryptographic signature.
8. Store the verified PDF in protected filesystem storage.
9. Register the signed document metadata.
10. Commit the database transaction.
11. Retrieve and verify the permanent document.

Failed signing attempts were rejected without leaving
incomplete document rows or permanent PDF files.

The issuance implementation preserves files when the
database commit outcome cannot be established, requiring
reconciliation rather than automatic deletion.

## 7. Signed Prescription REST API

Method: GET

Endpoint:

    /documents/prescriptions/:documentId/download

Authentication:

    Authorization: Bearer <access_token>

Authorized role: doctor.

The requesting doctor must own the associated clinical
record. The document must be registered as signed.

Successful retrieval returns the original signed PDF bytes.

The endpoint does not create a new prescription, regenerate
a document, or require the signing certificate passphrase.

### Response Headers

- Content-Type: application/pdf
- Content-Disposition: attachment
- Content-Length
- Cache-Control: private, no-store, max-age=0
- Pragma: no-cache
- X-Content-Type-Options: nosniff
- X-Content-SHA256
- X-Certificate-Revoked
- X-Signature-Trust

### Verified HTTP Responses

| Scenario | Expected and observed status |
| --- | ---: |
| Authorized prescribing doctor | 200 |
| Unauthenticated request | 401 |
| Invalid JWT | 401 |
| Modified JWT signature | 401 |
| Administrator retrieval | 403 |
| Receptionist retrieval | 403 |
| Invalid document UUID | 400 |
| Nonexistent document | 404 |

The authenticated HTTP download returned exactly
34,905 bytes and matched the registered SHA-256 hash.

Repeated retrieval returned identical signed PDF bytes.

## 8. Acceptance Results

| Checkpoint | Passed |
| --- | ---: |
| Extended clinical acceptance checkpoints | 80/80 |
| Certificate lifecycle | 10/10 |
| Certificate validation | 16/16 |
| Signing authorization | 13/13 |
| Professional signing preparation | 11/11 |
| Professional cryptographic signing | 13/13 |
| Runtime privilege verification | 7/7 |
| Document persistence database acceptance | 20/20 |
| Persistence rollback integrity | 3/3 |
| Protected document storage | 14/14 |
| Storage cleanup integrity | 2/2 |
| Issuance failure acceptance | 8/8 |
| Issuance failure database integrity | 3/3 |
| Permanent prescription issuance | 12/12 |
| Final permanent storage verification | 3/3 |
| Signed prescription HTTP acceptance | 25/25 |
| Supplemental retrieval security regression | 9/9 |
| Final prescription source quality | 5/5 |

These results represent cumulative development checkpoints,
not a single simultaneous full-system regression run.

The supplemental retrieval regression used simulated missing
file and integrity failure conditions without modifying the
permanent signed PDF.

Unauthorized actors were rejected before reaching filesystem
storage during the supplemental service-level tests.

## 9. Source Quality Verification

All 49 pending TypeScript source files were included in the
final source quality verification.

- Prettier formatting: PASS
- Strict TypeScript compilation: PASS
- ESLint with zero warnings: PASS
- NestJS build: PASS
- Git whitespace integrity: PASS

Temporary cryptographic diagnostic logging was removed.

## 10. Known Limitations and Remaining Work

The current certificate is self-signed for academic testing.
It is not an official PNPKI-issued certificate.

The prescription is explicitly marked as an academic sample
and is not intended for real medical use.

The registered document number identifies the database
metadata but is not yet embedded into the signed PDF content.

The original permanent signed PDF must not be edited or
resaved because modifications may invalidate its signature.

Document issuance is currently performed through a controlled
internal application workflow. A doctor-facing signing
endpoint and secure production signing credential custody
remain future implementation tasks.

The retrieval endpoint verifies the registered content hash.
It does not independently repeat CMS verification during
every download request.

Additional verification and implementation remain necessary:

- Cross-doctor retrieval using a second doctor fixture.
- Expired JWT retrieval.
- Voided document retrieval.
- Revoked certificate historical retrieval.
- HTTP-level missing and tampered file handling.
- Concurrent document issuance.
- Failure after successful filesystem storage.
- Uncertain database commit outcomes.
- Crash recovery and storage reconciliation.
- Production persistent storage and key custody.
- Trusted cryptographic timestamps.
- Production HTTPS and CORS configuration.
- Rotation of exposed development staff credentials.
- Official PNPKI integration subject to eligibility and access.
- Administrative analytics and audit logging.
- Additional authentication and database security hardening.

PostgreSQL and filesystem persistence are coordinated through
application logic and do not constitute a distributed atomic
transaction.

## 11. Acceptance Conclusion

The academic prescription workflow successfully generated,
cryptographically signed, independently verified, stored,
registered, and retrieved the original signed PDF.

The tested access restrictions, cryptographic verification,
document integrity controls, and error handling performed
as expected in the local development environment.

Task 24 satisfies the tested academic prototype objectives,
subject to the documented security and deployment limitations.
