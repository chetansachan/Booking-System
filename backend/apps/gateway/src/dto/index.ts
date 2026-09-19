import {
  IsEmail,
  IsIn,
  IsInt,
  IsISO8601,
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';
import type { ResourceType } from '@app/contracts';

export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const INSTANT_PATTERN = /(?:Z|[+-]\d{2}:\d{2})$/;

export class RegisterDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  displayName?: string;
}

export class LoginDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @MaxLength(128)
  password!: string;
}

export class RefreshDto {
  @IsOptional()
  @IsString()
  @MinLength(20)
  @MaxLength(500)
  refreshToken?: string;
}

export class CreateBookingDto {
  @IsUUID()
  resourceId!: string;

  @IsISO8601()
  @Matches(INSTANT_PATTERN, { message: 'startAt must include a UTC offset' })
  startAt!: string;

  @IsISO8601()
  @Matches(INSTANT_PATTERN, { message: 'endAt must include a UTC offset' })
  endAt!: string;
}

export class RescheduleBookingDto {
  @IsISO8601()
  @Matches(INSTANT_PATTERN, { message: 'startAt must include a UTC offset' })
  startAt!: string;

  @IsISO8601()
  @Matches(INSTANT_PATTERN, { message: 'endAt must include a UTC offset' })
  endAt!: string;
}

export class CancelBookingDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class AvailabilityRuleInputDto {
  @IsInt()
  @Min(1)
  @Max(7)
  dayOfWeek!: number;

  @Matches(TIME_PATTERN, { message: 'start must be HH:mm' })
  start!: string;

  @Matches(TIME_PATTERN, { message: 'end must be HH:mm' })
  end!: string;
}

export class CreateResourceDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @IsIn(['DOCTOR', 'ROOM', 'STYLIST'])
  type!: ResourceType;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  timezone!: string;

  @IsInt()
  @Min(5)
  @Max(240)
  slotMinutes!: number;

  @IsInt()
  @Min(5)
  @Max(480)
  maxBookingMinutes!: number;

  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AvailabilityRuleInputDto)
  availabilityRules!: AvailabilityRuleInputDto[];
}

export class AvailabilityQueryDto {
  @Matches(DATE_PATTERN, { message: 'date must be YYYY-MM-DD' })
  date!: string;
}

export class UpdateResourceDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsIn(['DOCTOR', 'ROOM', 'STYLIST'])
  type?: ResourceType;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  timezone?: string;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(240)
  slotMinutes?: number;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(480)
  maxBookingMinutes?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AvailabilityRuleInputDto)
  availabilityRules?: AvailabilityRuleInputDto[];
}
