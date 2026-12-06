# Task 25 - Administrative Analytics

## 1. Project Information

- Project: CliniQ - Clinic Appointment and Patient Records System
- Course: ITE 18 - Application Development and Emerging Technologies
- Implementation: Backend Track
- Development branch: dev_duquesa
- Acceptance date: December 7, 2026
- Environment: Local development
- Data classification: Synthetic academic test data

## 2. Objective

Implement administrator-only operational analytics using
actual PostgreSQL data while maintaining restricted access
to confidential clinical, patient, authentication, and
prescription document information.

## 3. Implemented Features

- Database-driven administrative dashboard overview.
- Daily appointment volume reporting.
- Monthly appointment trend reporting.
- Appointment status distribution.
- Doctor workload statistics.
- Medical specialty demand statistics.
- Patient registration trends.
- Zero-filled daily and monthly reporting periods.
- Bounded reporting date ranges.
- Dedicated analytics runtime database connection.
- JWT authentication and administrator-only RBAC.
- Database-level administrator actor validation.
- Parameterized analytics database queries.
- Restricted analytics report allowlist.
- Strict reporting request validation.
- Non-cacheable analytics HTTP responses.

## 4. Database Implementation

The following migrations were introduced:

- 1796573000000-CreateAdministrativeAnalyticsViews
- 1796574000000-GrantAdministrativeAnalyticsAccess

Six aggregate PostgreSQL views were implemented:

| View | Purpose |
| --- | --- |
| analytics.v_daily_appointments | Daily appointment volume |
| analytics.v_monthly_appointments | Monthly appointment trends |
| analytics.v_appointment_status_summary | Status distribution |
| analytics.v_doctor_workload | Doctor workload |
| analytics.v_specialty_demand | Specialty demand |
| analytics.v_patient_registration_trends | Patient registration trends |

The planned security events summary view remains dependent
on the future audit logging implementation.

The restricted database function is:

    clinic_api.get_analytics_report(
        p_actor_id integer,
        p_report text,
        p_from date,
        p_to date
    )

The function returns JSONB aggregate reporting results.

The function uses SECURITY DEFINER with a fixed search_path,
explicit report allowlisting, administrator validation, and
restricted execution privileges.

No direct analytics view or clinical table privileges were
granted to the analytics runtime account.

## 5. Reporting Definitions

| Metric | Definition |
| --- | --- |
| Total appointments | All appointment records |
| Registered patients | Patients who are not soft-deleted |
| Active doctors | Active profiles with active user accounts |
| Completed appointments | Appointments with completed status |
| Daily appointments | Grouped by scheduled date |
| Monthly appointments | Grouped by scheduled month |
| Status distribution | All six appointment statuses |
| Doctor workload | Non-cancelled appointment counts |
| Specialty demand | Non-cancelled appointments per specialty |
| Patient registrations | Non-deleted patients by registration date |

Reporting date calculations use Asia/Manila.

Daily reports include a maximum of 366 calendar days.

Monthly reports include a maximum of 24 calendar months.
Monthly start and end dates must be first-of-month dates.

Reporting periods are inclusive.

The allowed reporting date range is January 1, 1900 through
December 31, 2100.

Missing dates within valid reporting ranges are represented
by zero-count entries.

Overview, appointment status summary, doctor workload, and
specialty demand reports currently represent all-time totals.

## 6. REST API Contract

All endpoints require an authenticated administrator.

| Method | Endpoint |
| --- | --- |
| GET | /analytics/overview |
| GET | /analytics/appointments/daily |
| GET | /analytics/appointments/monthly |
| GET | /analytics/appointments/status-summary |
| GET | /analytics/doctors/workload |
| GET | /analytics/specialties/demand |
| GET | /analytics/patients/registration-trends |

Authentication:

    Authorization: Bearer <access_token>

Successful responses use HTTP 200.

Dated reports require from and to query parameters in
YYYY-MM-DD format.

Example:

    GET /analytics/appointments/daily
        ?from=2026-12-05&to=2026-12-08

Monthly reporting example:

    GET /analytics/appointments/monthly
        ?from=2026-11-01&to=2026-12-01

The administrator overview response uses camelCase fields.

Report collections preserve their documented snake_case
database field names.

Analytics response headers include:

    Cache-Control: private, no-store

## 7. Verified Synthetic Database Results

### Dashboard Overview

    {
      "activeDoctors": 1,
      "totalAppointments": 2,
      "registeredPatients": 3,
      "completedAppointments": 2
    }

### Daily Appointment Volume

| Date | Appointments |
| --- | ---: |
| December 5, 2026 | 0 |
| December 6, 2026 | 0 |
| December 7, 2026 | 2 |
| December 8, 2026 | 0 |

### Monthly Appointment Trends

| Month | Appointments |
| --- | ---: |
| November 2026 | 0 |
| December 2026 | 2 |

### Appointment Status Distribution

| Status | Count |
| --- | ---: |
| Scheduled | 0 |
| Checked In | 0 |
| In Progress | 0 |
| Completed | 2 |
| Cancelled | 0 |
| No Show | 0 |

### Doctor Workload

| Doctor | Specialty | Workload | Completed |
| --- | --- | ---: | ---: |
| Synthetic Doctor | General Medicine | 2 | 2 |

### Specialty Demand

| Specialty | Active doctors | Appointments |
| --- | ---: | ---: |
| General Medicine | 1 | 2 |
| Pediatrics | 0 | 0 |
| Internal Medicine | 0 | 0 |

### Patient Registration Trends

| Date | Registered patients |
| --- | ---: |
| December 5, 2026 | 1 |
| December 6, 2026 | 2 |
| December 7, 2026 | 0 |

These results were obtained from actual PostgreSQL and
authenticated HTTP responses using synthetic development
records.

They are not fabricated dashboard statistics or real-world
clinic performance measurements.

## 8. Runtime Database Privileges

| Runtime account | Expected | Actual |
| --- | ---: | ---: |
| AUTH | 7 | 7 |
| OPS | 13 | 13 |
| CLINICAL | 12 | 12 |
| DOCUMENT | 6 | 6 |
| AUDIT_WRITER | 0 | 0 |
| AUDIT_READER | 0 | 0 |
| ANALYTICS | 2 | 2 |
| Total | 40 | 40 |

Runtime privilege verification: 7/7 PASS.

Unexpected privileges: 0.

Missing privileges: 0.

The analytics runtime account received only:

- USAGE on schema clinic_api.
- EXECUTE on the restricted analytics reporting function.

Five independent runtime database connection services
were successfully initialized by the NestJS application.

## 9. Security Acceptance

The following access restrictions were tested:

- Authorized administrator reporting.
- Unauthenticated request rejection.
- Doctor analytics access rejection.
- Receptionist analytics access rejection.
- Invalid JWT rejection.
- Tampered JWT rejection.
- Unsupported report rejection.
- Invalid reporting date rejection.
- Reversed reporting range rejection.
- Oversized reporting range rejection.
- Invalid monthly reporting boundaries.
- Unexpected query parameter rejection.
- Application actor-ID injection rejection.
- Duplicate reporting parameter rejection.
- SQL-like invalid date rejection.
- Direct analytics view access denial.
- Direct patient table access denial.
- Direct medical record access denial.
- Direct IAM table access denial.
- Prohibited confidential response field inspection.

No direct access to clinical records is required by the
administrator analytics module.

## 10. Acceptance Results

| Checkpoint | Result |
| --- | --- |
| Analytics view acceptance | 10/10 PASS |
| Restricted analytics acceptance | 20/20 PASS |
| Analytics HTTP smoke test | 7/7 PASS |
| Analytics HTTP security acceptance | 52/52 PASS |
| Runtime privilege verification | 7/7 PASS |
| Final analytics source and security | 6/6 PASS |
| Permanent signed prescription integrity | PASS |

These results are cumulative development checkpoints.
They do not represent independent or non-overlapping test
counts from a single simultaneous full-system regression.

The HTTP acceptance suite is available at:

    src/analytics/tests/analytics-http.acceptance.ts

The test suite uses the existing synthetic database records
as its expected reporting baseline.

Changes to the synthetic data may require updating the
expected baseline values.

## 11. Source Quality

- Prettier formatting: PASS
- Strict TypeScript compilation: PASS
- ESLint with zero warnings: PASS
- NestJS build: PASS
- Runtime privilege regression: PASS
- Git whitespace verification: PASS

Applied database migrations: 26.

Pending database migrations: 0.

Registered database entities remain unchanged because the
analytics module uses PostgreSQL views and restricted
database functions.

## 12. Previous Document Evidence Preservation

The previously issued permanent academic prescription was
independently verified after analytics implementation.

Document ID:

    84eefb90-89fc-42e3-a4eb-80df873aeef6

SHA-256:

    3231adb64df03190d39a54ebce1dad6d2fa4278a0e3848c6a767a333ee90e9bb

The original permanently signed PDF remains unchanged.

## 13. Known Limitations

- Analytics currently uses synthetic development data.
- Doctor workload measures appointment counts rather than
  actual consultation duration or working hours.
- Non-cancelled workload counts include no-show appointments.
- Specialty demand reflects current doctor specialty assignments.
- Patient registration trends exclude soft-deleted patients.
- Some reporting endpoints currently provide all-time totals.
- Frontend dashboard integration remains pending.
- Security event reporting depends on audit logging.
- Production performance and query scalability remain untested.
- Full per-row runtime response validation remains pending.
- Expired JWT and inactive administrator scenarios require
  additional acceptance coverage.
- Database failure simulation remains pending.
- Confidential field inspection is not a comprehensive
  data leakage audit.

Database actor validation depends on the application supplying
the authenticated actor identity. A compromised analytics
runtime credential could supply a known administrator ID.

Further database trust-boundary hardening and production
credential protection are required.

The tested analytics access restrictions do not constitute
a complete security certification of the application.

## 14. Acceptance Conclusion

The administrator analytics module successfully retrieves
aggregate operational statistics through restricted
PostgreSQL functions and seven authenticated REST endpoints.

The tested reporting calculations, date validation,
authorization controls, runtime privilege restrictions,
and source quality checks performed as expected in the
local academic development environment.

Task 25 satisfies the tested administrative analytics
prototype objectives, subject to the stated limitations
and future frontend integration.
