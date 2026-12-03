import {
  Entity,
  PrimaryColumn,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';

import { Role } from './role.entity';
import { Permission } from './permission.entity';

@Entity({
  schema: 'iam',
  name: 'role_permissions',
})
export class RolePermission {
  @PrimaryColumn({
    name: 'role_id',
    type: 'integer',
  })
  roleId!: number;

  @PrimaryColumn({
    name: 'permission_id',
    type: 'integer',
  })
  permissionId!: number;

  @ManyToOne(() => Role, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'role_id',
    referencedColumnName: 'roleId',
  })
  role!: Role;

  @ManyToOne(() => Permission, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'permission_id',
    referencedColumnName: 'permissionId',
  })
  permission!: Permission;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamptz',
    default: () => 'CURRENT_TIMESTAMP',
  })
  createdAt!: Date;
}
