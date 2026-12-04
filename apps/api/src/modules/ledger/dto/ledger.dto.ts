import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsNumber,
  IsEnum,
  IsArray,
  ValidateNested,
  ArrayMinSize,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { LedgerEntryType } from '@omniclaim/database';

export class ReverseJournalEntryDto {
  @ApiProperty({ example: 'Duplicate claim settlement posted in error; reversing original voucher.' })
  @IsString()
  @IsNotEmpty()
  reason: string;
}

export class BalancedJournalLineDto {
  @ApiPropertyOptional({ example: 'account-uuid' })
  @IsOptional()
  @IsString()
  accountId?: string;

  @ApiPropertyOptional({ example: '5001', description: 'Account number or account name fallback' })
  @IsOptional()
  @IsString()
  account?: string;

  @ApiProperty({ enum: LedgerEntryType, example: 'DEBIT' })
  @IsEnum(LedgerEntryType)
  type: LedgerEntryType;

  @ApiProperty({ example: 250.0 })
  @IsNumber()
  @Min(0.01)
  amount: number;
}

export class CreateBalancedAdjustmentDto {
  @ApiPropertyOptional({ example: 'CLM-202611-8401' })
  @IsOptional()
  @IsString()
  claimNumber?: string;

  @ApiPropertyOptional({ example: 'claim-uuid' })
  @IsOptional()
  @IsString()
  claimId?: string;

  @ApiPropertyOptional({ example: 'original-journal-uuid' })
  @IsOptional()
  @IsString()
  adjustedFromJournalId?: string;

  @ApiProperty({ example: 'Balanced supplemental repair adjustment for deductible correction' })
  @IsString()
  @IsNotEmpty()
  description: string;

  @ApiProperty({ type: [BalancedJournalLineDto] })
  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => BalancedJournalLineDto)
  lines: BalancedJournalLineDto[];
}
