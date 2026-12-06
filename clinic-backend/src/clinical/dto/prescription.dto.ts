import { Transform } from 'class-transformer';

import {
  IsString,
  IsOptional,
  MinLength,
  MaxLength,
  ValidateIf,
} from 'class-validator';

function trimValue({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class CreatePrescriptionDto {
  @Transform(trimValue)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  medicationName!: string;

  @Transform(trimValue)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  dosage!: string;

  @Transform(trimValue)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  frequency!: string;

  @Transform(trimValue)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  duration!: string;

  @Transform(trimValue)
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  instructions?: string | null;

  @Transform(trimValue)
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  quantity?: string | null;
}

export class UpdatePrescriptionDto {
  @ValidateIf((_, value: unknown) => value !== undefined)
  @Transform(trimValue)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  medicationName?: string;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @Transform(trimValue)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  dosage?: string;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @Transform(trimValue)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  frequency?: string;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @Transform(trimValue)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  duration?: string;

  @Transform(trimValue)
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  instructions?: string | null;

  @Transform(trimValue)
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  quantity?: string | null;
}
