import { Transform } from 'class-transformer';

import {
  IsString,
  IsDateString,
  Matches,
  MinLength,
  MaxLength,
  ValidateIf,
} from 'class-validator';

function Trim() {
  return Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );
}

export class CreatePatientDto {
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  firstName!: string;

  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  lastName!: string;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  dateOfBirth!: string;

  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(30)
  gender!: string;

  @ValidateIf((_, value: unknown) => value !== undefined && value !== null)
  @Trim()
  @IsString()
  @Matches(/^[+0-9() -]{7,30}$/)
  phone?: string | null;

  @ValidateIf((_, value: unknown) => value !== undefined && value !== null)
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  address?: string | null;
}

export class UpdatePatientDto {
  @ValidateIf((_, value: unknown) => value !== undefined)
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  firstName?: string;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  lastName?: string;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  dateOfBirth?: string;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(30)
  gender?: string;

  @ValidateIf((_, value: unknown) => value !== undefined && value !== null)
  @Trim()
  @IsString()
  @Matches(/^[+0-9() -]{7,30}$/)
  phone?: string | null;

  @ValidateIf((_, value: unknown) => value !== undefined && value !== null)
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  address?: string | null;
}
