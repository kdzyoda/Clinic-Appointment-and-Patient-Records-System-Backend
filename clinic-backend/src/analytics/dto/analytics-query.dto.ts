import { IsDateString, IsString, Matches } from 'class-validator';

export class EmptyAnalyticsQueryDto {}

export class AnalyticsDateRangeDto {
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({
    strict: true,
    strictSeparator: true,
  })
  from!: string;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({
    strict: true,
    strictSeparator: true,
  })
  to!: string;
}
