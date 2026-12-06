import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { UsersService } from './users.service';
import { MailService } from '../mail/mail.service';
import { SessionsService } from './sessions.service';
import type { CreateUserInput, UpdateUserInput } from './users.service';
import { CurrentUser, Roles } from './auth.decorators';
import type { AuthUser } from './auth.decorators';

// Users of the current company. The guard guarantees companyId is set here.
@Roles('admin')
@Controller('users')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly sessions: SessionsService,
    private readonly mail: MailService,
  ) {}

  @Get() findAll(@CurrentUser() actor: AuthUser) {
    return this.usersService.findAll(actor.companyId!);
  }

  /** Whether the server can send emails (else the website opens the manager's own email program). */
  @Get('email-status') emailStatus() {
    return { available: this.mail.available };
  }

  @Post() create(
    @CurrentUser() actor: AuthUser,
    @Body() body: CreateUserInput,
  ) {
    return this.usersService.create(actor.companyId!, body ?? {});
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @CurrentUser() actor: AuthUser,
    @Body() body: UpdateUserInput,
  ) {
    return this.usersService.update(id, actor.companyId!, actor.id, body ?? {});
  }

  @Post(':id/password')
  @HttpCode(204)
  async resetPassword(
    @Param('id') id: string,
    @CurrentUser() actor: AuthUser,
    @Body() body: { password?: string },
  ) {
    await this.usersService.setPassword(id, body?.password, actor.companyId!);
    // Whoever knew the old password is signed out everywhere.
    await this.sessions.revokeAllForUser(id, 'password_reset', { by: actor.id });
  }

  /**
   * Emails a message (the sign-in details) to the account's own address. The
   * address is the account's, never one sent by the browser. The text holds a
   * password, so it is not written to the activity log.
   */
  @Post(':id/email')
  @HttpCode(204)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async email(
    @Param('id') id: string,
    @CurrentUser() actor: AuthUser,
    @Body() body: { subject?: unknown; text?: unknown },
  ) {
    const { subject, text } = body ?? {};
    if (
      typeof subject !== 'string' ||
      typeof text !== 'string' ||
      !subject.trim() ||
      !text.trim()
    ) {
      throw new BadRequestException('Write a subject and a message');
    }
    if (subject.length > 200 || text.length > 5000) {
      throw new BadRequestException('The message is too long');
    }
    const to = await this.usersService.emailOf(id, actor.companyId!);
    await this.mail.send(to, subject.trim(), text);
  }

  /** Archives the account of someone who left: signed out everywhere, kept in the activity log. */
  @Patch(':id/archive')
  async archive(@Param('id') id: string, @CurrentUser() actor: AuthUser) {
    const user = await this.usersService.update(
      id,
      actor.companyId!,
      actor.id,
      { archived: true },
    );
    await this.sessions.revokeAllForUser(id, 'account_disabled', { by: actor.id });
    return user;
  }

  /** Brings an archived account back: it can sign in again. */
  @Patch(':id/restore')
  restore(@Param('id') id: string, @CurrentUser() actor: AuthUser) {
    return this.usersService.update(id, actor.companyId!, actor.id, {
      archived: false,
    });
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id') id: string, @CurrentUser() actor: AuthUser) {
    await this.usersService.remove(id, actor.companyId!, actor.id);
  }
}
