import { IsString, IsDateString, Matches } from 'class-validator';

export class RescheduleAppointmentDto {
  @IsString()
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})$/)
  scheduledAt!: string;
}
