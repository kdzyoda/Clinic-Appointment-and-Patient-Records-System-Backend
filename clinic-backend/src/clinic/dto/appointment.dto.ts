import { Transform } from 'class-transformer';

import {
  IsInt,
  Min,
  Max,
  IsString,
  IsDateString,
  Matches,
  MinLength,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class CreateAppointmentDto {
  @IsInt()
  @Min(1)
  @Max(2147483647)
  patientId!: number;

  @IsInt()
  @Min(1)
  @Max(2147483647)
  doctorId!: number;

  @IsString()
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})$/)
  scheduledAt!: string;

  @ValidateIf((_, value: unknown) => value !== undefined && value !== null)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  reason?: string | null;
}
