# Configuration

Set secrets with `npx wrangler secret put <NAME> -c wrangler.selfhost.local.jsonc` from the `api/`
folder. For local development, put them in `api/.dev.vars`. Never commit either.

Everything here is optional. A feature without its keys stays off.

| Feature | Variables | Notes |
| --- | --- | --- |
| Email | `RESEND_API_KEY`, `EMAIL_FROM` | `EMAIL_FROM` must use a domain verified in Resend. |
| AI website generation | `DEEPSEEK_API_KEY` | Paid by you to DeepSeek. |
| AI assistant | `ANTHROPIC_API_KEY` | Paid by you to Anthropic. |
| Google Calendar | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | See below. |
| Review requests by SMS | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | All three are required. |

## Google Calendar

1. In Google Cloud Console, enable the Google Calendar API and create an OAuth client of type
   **Web application**.
2. Add this redirect URI, using your own address, and save the same value as `GOOGLE_REDIRECT_URI`:
   `https://leadreev-selfhost.<your-name>.workers.dev/backend/api/google/callback`
3. While the consent screen is in **Testing** mode, add your Google account as a test user.

## Deployment mode

| Variable | Where | Meaning |
| --- | --- | --- |
| `SELF_HOSTED=1` | API | One address for app and API, cookies limited to that address, no plan limits |
| `NEXT_PUBLIC_SELF_HOSTED=1` | App build | Links stay on your address instead of leadreev.com |
| `NEXT_PUBLIC_API_BASE=/backend` | App build | The app calls the API through its own address |

`scripts/self-host.mjs` sets all three. Analytics is off in self-hosted builds.
