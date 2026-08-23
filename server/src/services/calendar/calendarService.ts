import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { google } from 'googleapis';
import { prisma } from '../../config/db.js';
import { env } from '../../config/env.js';
import { BadRequestError, ConflictError } from '../../utils/errors.js';

const GOOGLE_SCOPE = 'https://www.googleapis.com/auth/calendar.events';
const STATE_PURPOSE = 'google-calendar-connect';

function encryptionKey(): Buffer {
  return crypto.createHash('sha256').update(env.CALENDAR_ENCRYPTION_KEY).digest();
}

function encrypt(value: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return [iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), encrypted.toString('base64url')].join('.');
}

function decrypt(value: string): string {
  const [ivText, tagText, encryptedText] = value.split('.');
  const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(ivText, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagText, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(encryptedText, 'base64url')), decipher.final()]).toString('utf8');
}

function oauthClient() {
  if (!CalendarService.isConfigured()) {
    throw new ConflictError('CALENDAR_NOT_CONFIGURED', 'Google Calendar is not configured on this server.');
  }
  return new google.auth.OAuth2(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET, env.GOOGLE_REDIRECT_URI);
}

export class CalendarService {
  static isConfigured() {
    return Boolean(
      env.GOOGLE_CLIENT_ID &&
      env.GOOGLE_CLIENT_SECRET &&
      !env.GOOGLE_CLIENT_ID.startsWith('mock-') &&
      !env.GOOGLE_CLIENT_SECRET.startsWith('mock-')
    );
  }

  static getAuthorizationUrl(userId: string) {
    const state = jwt.sign({ userId, purpose: STATE_PURPOSE }, env.JWT_SECRET, { expiresIn: '10m' });
    return oauthClient().generateAuthUrl({
      access_type: 'offline',
      prompt: 'consent',
      scope: [GOOGLE_SCOPE],
      state,
    });
  }

  static async getStatus(userId: string) {
    const connection = await prisma.calendarConnection.findUnique({ where: { userId }, select: { id: true } });
    return { configured: this.isConfigured(), connected: Boolean(connection) };
  }

  static async completeAuthorization(code: string, state: string) {
    let decoded: { userId: string; purpose: string };
    try {
      decoded = jwt.verify(state, env.JWT_SECRET) as { userId: string; purpose: string };
    } catch {
      throw new BadRequestError('CALENDAR_INVALID_STATE', 'The calendar authorization state is invalid or expired.');
    }
    if (decoded.purpose !== STATE_PURPOSE) {
      throw new BadRequestError('CALENDAR_INVALID_STATE', 'The calendar authorization state is invalid.');
    }

    const client = oauthClient();
    const { tokens } = await client.getToken(code);
    if (!tokens.access_token) {
      throw new ConflictError('CALENDAR_AUTH_FAILED', 'Google did not return an access token.');
    }

    await prisma.calendarConnection.upsert({
      where: { userId: decoded.userId },
      update: {
        accessToken: encrypt(tokens.access_token),
        refreshToken: tokens.refresh_token ? encrypt(tokens.refresh_token) : undefined,
        tokenExpiry: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
        scope: tokens.scope,
      },
      create: {
        userId: decoded.userId,
        provider: 'GOOGLE',
        accessToken: encrypt(tokens.access_token),
        refreshToken: tokens.refresh_token ? encrypt(tokens.refresh_token) : null,
        tokenExpiry: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
        scope: tokens.scope,
      },
    });

    return decoded.userId;
  }

  static async disconnect(userId: string) {
    await prisma.calendarConnection.deleteMany({ where: { userId } });
    await prisma.calendarEvent.deleteMany({ where: { userId, provider: 'GOOGLE' } });
  }

  static async getClient(userId: string) {
    const connection = await prisma.calendarConnection.findUnique({ where: { userId } });
    if (!connection) return null;

    const client = oauthClient();
    client.setCredentials({
      access_token: decrypt(connection.accessToken),
      refresh_token: connection.refreshToken ? decrypt(connection.refreshToken) : undefined,
      expiry_date: connection.tokenExpiry?.getTime(),
    });
    return google.calendar({ version: 'v3', auth: client });
  }

  static async syncAppointment(appointmentId: string, action: 'CREATE' | 'UPDATE' | 'DELETE') {
    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: { doctor: { include: { user: true } }, patient: { include: { user: true } } },
    });
    if (!appointment) return;

    const users = [appointment.patient.userId, appointment.doctor.userId];
    for (const userId of users) {
      const calendar = await this.getClient(userId);
      if (!calendar) continue;
      const existing = await prisma.calendarEvent.findUnique({
        where: { appointmentId_userId_provider: { appointmentId, userId, provider: 'GOOGLE' } },
      });

      try {
        if (action === 'DELETE') {
          if (existing) {
            await calendar.events.delete({ calendarId: 'primary', eventId: existing.externalEventId });
            await prisma.calendarEvent.update({ where: { id: existing.id }, data: { status: 'DELETED', lastError: null } });
          }
          continue;
        }

        const event = {
          summary: `HealthMonitor consultation with ${appointment.doctor.name}`,
          description: 'Healthcare appointment scheduled through HealthMonitor.',
          start: { dateTime: `${appointment.appointmentDate.toISOString().slice(0, 10)}T${appointment.startTime}:00`, timeZone: env.CLINIC_TIMEZONE },
          end: { dateTime: `${appointment.appointmentDate.toISOString().slice(0, 10)}T${appointment.endTime}:00`, timeZone: env.CLINIC_TIMEZONE },
        };

        if (existing) {
          await calendar.events.patch({ calendarId: 'primary', eventId: existing.externalEventId, requestBody: event });
          await prisma.calendarEvent.update({ where: { id: existing.id }, data: { status: 'CONFIRMED', lastError: null } });
        } else {
          const created = await calendar.events.insert({ calendarId: 'primary', requestBody: event });
          if (!created.data.id) throw new Error('Google returned no event ID.');
          await prisma.calendarEvent.create({ data: { appointmentId, userId, provider: 'GOOGLE', externalEventId: created.data.id } });
        }
      } catch (error: any) {
        if (existing) {
          await prisma.calendarEvent.update({ where: { id: existing.id }, data: { status: 'FAILED', lastError: error?.message || 'Calendar sync failed.' } });
        } else {
          await prisma.calendarEvent.create({ data: { appointmentId, userId, provider: 'GOOGLE', externalEventId: `pending:${appointmentId}:${userId}`, status: 'FAILED', lastError: error?.message || 'Calendar sync failed.' } });
        }
      }
    }
  }
}
