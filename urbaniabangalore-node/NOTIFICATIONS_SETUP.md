# New-booking alerts (WhatsApp + email)

When a customer sends a quote request, the owner is alerted on every channel that is configured.
Alerts always also show in Admin > Overview > New requests.

## Email (needs SMTP details)
Set in `.env`, then restart the server:
```
SMTP_HOST=smtp-relay.brevo.com      # example: Brevo free plan (300 mails/day)
SMTP_PORT=587
SMTP_USER=<your SMTP login>
SMTP_PASS=<your SMTP key>
SMTP_FROM=<a sender address you verified with the provider>
ADMIN_NOTIFY_EMAIL=ish@winsobusiness.com     # test address; use the owner's later
```
Gmail also works with an App Password (Google Account > Security > 2-Step Verification > App passwords):
`SMTP_HOST=smtp.gmail.com`, `SMTP_USER=<gmail>`, `SMTP_PASS=<16-char app password>`.

## WhatsApp, free and automatic for the owner (CallMeBot)
1. From the owner's phone, save the number shown at https://www.callmebot.com/blog/free-api-whatsapp-messages/
2. Send it the message shown on that page ("I allow callmebot to send me messages"). It replies with an API key.
3. In `.env`: `WHATSAPP_PROVIDER=callmebot`, `CALLMEBOT_APIKEY=<key>`, `ADMIN_WHATSAPP=91XXXXXXXXXX` (the same phone). Restart.
Note: CallMeBot can only message the phone that registered, so it is for owner alerts. Customer messages stay
one-tap links in the admin panel. The booking text passes through CallMeBot's servers.

## WhatsApp, automatic for everyone (production)
Use the WhatsApp Cloud API: `WHATSAPP_PROVIDER=meta`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TOKEN`.
Needs a Meta Business account, a dedicated number and approved message templates.

## Test it
`POST /api/admin/notifications/test` (admin login) sends a test on each channel and says what worked.
