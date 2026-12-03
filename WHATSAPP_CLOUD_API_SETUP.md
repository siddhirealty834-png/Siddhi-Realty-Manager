# Siddhi Realty — WhatsApp Cloud API setup

The Marketing Center WhatsApp sender uses Meta's official WhatsApp Cloud API. It sends **approved message templates only** from the server; tokens are never sent to the browser.

## Netlify environment variables

Add these under Site configuration → Environment variables, then trigger a fresh deploy:

- `WHATSAPP_PHONE_NUMBER_ID`: the production phone number ID shown by Meta for the registered business number (not the phone number itself).
- `WHATSAPP_ACCESS_TOKEN`: a long-lived System User access token with the WhatsApp Business Messaging permission for the correct WhatsApp Business Account.
- `WHATSAPP_API_VERSION`: optional; defaults to `v25.0`.

Existing server variables are also required:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY` (or the existing public-key fallback in the functions)

Do not put the access token in HTML, GitHub, chat, or browser local storage. If a token has been exposed, revoke it and create a replacement.

## Meta setup

1. Complete the WhatsApp Business Platform onboarding for the intended business portfolio.
2. Confirm the number onboarding method. If the number is currently active in WhatsApp Business App, use Meta's supported coexistence onboarding if the account/number is eligible. Do not use the ordinary number migration flow unless you intentionally want to move the number off the app.
3. Finish business verification and add a payment method if Meta requires it for production messaging.
4. Create and get approval for a WhatsApp message template (for example, a property enquiry / listing update template). Use the exact approved template name and language code in the Marketing Center.
5. Collect and retain clear opt-in from each recipient before sending marketing messages. Outside the customer-service window, use an approved template. Respect opt-outs and WhatsApp messaging limits.

## Marketing Center

- The WhatsApp status card checks the production phone number ID and token server-side.
- The sender can select a property from the existing `properties` table, fill approved-template body parameters, and optionally attach the first public property photo when the approved template has an IMAGE header.
- The sender submits one approved template message at a time.
- The sender requires an explicit opt-in confirmation and accepts body parameters in order, one per line.
- A successful API response means Meta accepted the message for delivery; it is not a guarantee that the recipient's device received/read it.

## Endpoints

- `GET /.netlify/functions/whatsapp-status`
- `POST /.netlify/functions/whatsapp-send-template`

Both endpoints require a signed-in, authorized Siddhi Realty team account.
