import { IsOptional, IsString, Matches } from 'class-validator';

export class AuditPaginationDto {
  @IsOptional()
  @IsString()
  @Matches(/^[1-9][0-9]{0,2}$/)
  limit?: string;

  @IsOptional()
  @IsString()
  @Matches(/^(0|[1-9][0-9]{0,5})$/)
  offset?: string;
}
