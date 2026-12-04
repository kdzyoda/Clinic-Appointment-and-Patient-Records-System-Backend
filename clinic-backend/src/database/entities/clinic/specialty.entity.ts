import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Check,
} from 'typeorm';

@Entity({
  schema: 'clinic',
  name: 'specialties',
})
@Check('ck_specialties_name_not_blank', 'length(btrim("name")) > 0')
export class Specialty {
  @PrimaryGeneratedColumn('identity', {
    name: 'specialty_id',
    type: 'integer',
    generatedIdentity: 'ALWAYS',
  })
  specialtyId!: number;

  @Column({
    name: 'name',
    type: 'varchar',
    length: 100,
    unique: true,
  })
  name!: string;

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
