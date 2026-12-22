import { Body, Controller, Delete, Get, Header, Param, Post } from '@nestjs/common';
import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { ExtractionService } from './extraction.service';
import { WEB_PAGE } from './web-page';

class ExtractDto {
  @IsString() @IsNotEmpty() @MaxLength(10000) text: string;
  /** Omit or "auto" to let the agent decide from what was said. */
  @IsOptional() @IsIn(['auto', 'consultation', 'shipment']) schema?: 'auto' | 'consultation' | 'shipment';
  @IsOptional() @IsString() sessionId?: string;
}

@Controller()
export class ExtractionController {
  constructor(private readonly svc: ExtractionService) {}

  @Get()
  @Header('content-type', 'text/html; charset=utf-8')
  page() {
    return WEB_PAGE;
  }

  @Get('status')
  status() {
    return { mode: this.svc.mode };
  }

  @Post('extract')
  extract(@Body() dto: ExtractDto) {
    return this.svc.extract(dto.text, dto.schema ?? 'auto', dto.sessionId);
  }

  @Get('sessions/:id')
  get(@Param('id') id: string) {
    return this.svc.get(id);
  }

  @Delete('sessions/:id')
  reset(@Param('id') id: string) {
    return this.svc.reset(id);
  }
}
