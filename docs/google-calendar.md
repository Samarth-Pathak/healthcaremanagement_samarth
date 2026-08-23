# Healthcare Appointment & Follow-Up Manager: Google Calendar Integration Guide

## 1. Overview
The platform provides two-way Google Calendar synchronization for both patients and doctors using Google OAuth 2.0.

```
[User] -> Click "Connect Google Calendar" -> Google Consent Screen
                                                      |
                                                      v
[Express Backend] <- Exchange Code for Tokens <- Redirect with Auth Code
        |
        v
[Encrypt Tokens with AES-256-GCM] -> Store in `CalendarConnection` Table
        |
        v
[BullMQ Calendar Worker] -> Sync Appointment Events to Google Calendar
```

---

## 2. Google Cloud Console Setup

Calendar connection will not work with the placeholder values in `server/.env` such as `mock-google-client-id`. Create real OAuth credentials and replace `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` before testing the Connect Calendar button.

1. Open [Google Cloud Console](https://console.cloud.google.com/).
2. Create a new project: `HealthMonitor Calendar Sync`.
3. Enable the **Google Calendar API**.
4. Configure the **OAuth Consent Screen**:
   - User Type: External / Internal (Testing)
   - Add Test Users (emails of testing accounts)
   - Required Scopes: `https://www.googleapis.com/auth/calendar.events`
5. Create **OAuth 2.0 Client ID**:
   - Application Type: Web Application
   - Authorized JavaScript Origins: `http://localhost:5173` (Client)
   - Authorized Redirect URIs: `http://localhost:5000/api/calendar/callback`
6. Copy the **Client ID** and **Client Secret** into your `.env` file.

---

## 3. Token Encryption & Security
- Access tokens and refresh tokens are encrypted at rest using AES-256-GCM using `CALENDAR_ENCRYPTION_KEY` before saving to PostgreSQL.
- Refresh tokens are used automatically to regenerate access tokens when `tokenExpiry` is within 5 minutes.

---

## 4. Lifecycle Event Management

### On Appointment Booked
The `calendar-queue` worker calls `calendar.events.insert`:
- Summary: `Medical Consultation: Dr. {DoctorName} with {PatientName}`
- Start & End: Appointment ISO timestamps
- Description: `Healthcare appointment scheduled via HealthMonitor.`
- Saves Google Event ID into `CalendarEvent.externalEventId`.

### On Appointment Rescheduled
The worker calls `calendar.events.patch` with updated start/end times.

### On Appointment Cancelled
The worker calls `calendar.events.delete` to remove the event from Google Calendar.
