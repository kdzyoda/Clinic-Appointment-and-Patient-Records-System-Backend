import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

@Entity({
  schema: 'iam',
  name: 'permissions',
})
export class Permission {
  @PrimaryGeneratedColumn('identity', {
    name: 'permission_id',
    type: 'integer',
    generatedIdentity: 'ALWAYS',
  })
  permissionId!: number;

  @Column({
    name: 'code',
    type: 'varchar',
    length: 100,
    unique: true,
  })
  code!: string;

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
}
