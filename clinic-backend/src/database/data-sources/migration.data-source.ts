import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { join } from 'node:path';

import { createMigrationDatabaseOptions } from '../../config/database.config';

// IAM entities
import { Role } from '../entities/iam/role.entity';
import { User } from '../entities/iam/user.entity';
import { Permission } from '../entities/iam/permission.entity';
import { RolePermission } from '../entities/iam/role-permission.entity';
import { RefreshSession } from '../entities/iam/refresh-session.entity';
import { MfaCredential } from '../entities/iam/mfa-credential.entity';

// Clinic operations entities
import { Specialty } from '../entities/clinic/specialty.entity';
import { Doctor } from '../entities/clinic/doctor.entity';
import { DoctorSchedule } from '../entities/clinic/doctor-schedule.entity';
import { Patient } from '../entities/clinic/patient.entity';
import { AppointmentStatus } from '../entities/clinic/appointment-status.entity';
import { Appointment } from '../entities/clinic/appointment.entity';

// Clinical entities
import { MedicalRecord } from '../entities/clinical/medical-record.entity';
import { Prescription } from '../entities/clinical/prescription.entity';

// Document entities
import { DoctorCertificateEntity } from '../entities/documents/doctor-certificate.entity';
import { PrescriptionDocumentEntity } from '../entities/documents/prescription-document.entity';
import { PrescriptionDocumentContentEntity } from '../entities/documents/prescription-document-content.entity';

// Audit entities
import { AuditLogEntity } from '../entities/audit/audit-log.entity';
import { AppointmentStatusHistoryEntity } from '../entities/audit/appointment-status-history.entity';

const migrationDataSource = new DataSource({
  ...createMigrationDatabaseOptions(),

  schema: 'iam',

  migrationsTableName: 'typeorm_migrations',

  entities: [
    // IAM schema
    Role,
    User,
    Permission,
    RolePermission,
    RefreshSession,
    MfaCredential,

    // Clinic schema
    Specialty,
    Doctor,
    DoctorSchedule,
    Patient,
    AppointmentStatus,
    Appointment,

    // Clinical schema
    MedicalRecord,
    Prescription,

    // Documents schema
    DoctorCertificateEntity,
    PrescriptionDocumentEntity,
    PrescriptionDocumentContentEntity,

    // Audit schema
    AuditLogEntity,
    AppointmentStatusHistoryEntity,
  ],

  migrations: [join(__dirname, '../migrations/*.{ts,js}')],

  synchronize: false,
  dropSchema: false,
  migrationsRun: false,
  installExtensions: false,
});

export default migrationDataSource;
