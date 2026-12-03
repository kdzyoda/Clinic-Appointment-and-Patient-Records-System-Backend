import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Check,
} from 'typeorm';

export enum ApplicationRole {
  ADMIN = 'admin',
  DOCTOR = 'doctor',
  RECEPTIONIST = 'receptionist',
}

@Entity({
  schema: 'iam',
  name: 'roles',
})
@Check('ck_roles_name', `"name" IN ('admin', 'doctor', 'receptionist')`)
export class Role {
  @PrimaryGeneratedColumn('identity', {
    name: 'role_id',
    type: 'integer',
    generatedIdentity: 'ALWAYS',
  })
  roleId!: number;

  @Column({
    name: 'name',
    type: 'varchar',
    length: 30,
    unique: true,
  })
  name!: ApplicationRole;

  @Column({
    name: 'description',
    type: 'text',
    nullable: true,
  })
  description!: string | null;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamptz',
    default: () => 'CURRENT_TIMESTAMP',
  })
  createdAt!: Date;

  @UpdateDateColumn({
    name: 'updated_at',
    type: 'timestamptz',
    default: () => 'CURRENT_TIMESTAMP',
  })
  updatedAt!: Date;
}
