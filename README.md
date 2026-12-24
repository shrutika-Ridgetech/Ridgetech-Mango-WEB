# Ridgetech website with the Mango Agentforce chatbot

A static copy of the public Ridgetech website (www.ridgetech.io) with the Mango Agentforce chatbot
added. It is served by GitHub Pages at https://shrutika-ridgetech.github.io/Ridgetech-Mango-WEB/.

## What comes from where

- **Website** (`index.html`, `privacy.html`, `terms.html`, `sms-terms.html`, `assets/`, `fonts/`,
  `marketing-assets/`, `icon.png`): the built output of `apps/web` in the private
  `RidgetechAdmin/ridgetech-portal` repository (`public/marketing-pages`, `public/marketing-assets`,
  `public/assets`, `public/fonts`, `app/icon.png`). Paths were made relative so the site works under the
  GitHub Pages subpath.
- **Mango chatbot**: the Salesforce Embedded Messaging deployment `Ridgetech_Mango`, at the end of
  `index.html`, with its chat-window styles in the `<style>` block in the `<head>`.

## Updating the website

Edit the website in `ridgetech-portal` (`apps/web/marketing`), build it there, then copy the new
output here, make the paths relative again, and keep the Mango block, consultation section,
`consultation.css` stylesheet and `webmcp-tools.js` script reference in `index.html`.
Keep `consultation.js`, which is imported by `webmcp-tools.js`.

## WebMCP testing

`webmcp-tools.js` registers six tools in browsers that expose `document.modelContext` or the older
`navigator.modelContext` API. The first four read the current public page and return a source URL.
`get_booking_options` explains the booking requirements and hosted-scheduler capabilities.
`book_appointment` fills a visible consultation review with the visitor's contact information and
preferred time. It does **not** send the details, check live availability or reserve a meeting.
The visitor follows the Google Calendar link, selects an available time, enters the requested
details there and confirms. This also works through the on-page form without WebMCP.

| Tool | Example question |
| --- | --- |
| `read_services` | What Salesforce and AI services does Ridgetech offer? |
| `read_integrations` | Does Ridgetech list NetSuite and Stripe integrations? |
| `read_industries` | What does Ridgetech offer logistics companies? |
| `get_contact_options` | How can I contact Ridgetech or schedule a consultation? |
| `get_booking_options` | What information do you need to prepare a consultation? Can this tool reserve a slot? |
| `book_appointment` | Prepare a consultation for Example Visitor at Example Company, visitor@example.com, +1 303 555 0123, on January 15, 2099 at 14:30 in America/Denver. |

Enable WebMCP in a supported Chrome build, open the site, then use DevTools → Application → WebMCP.
The five read-only tools accept `{}`. Select `book_appointment` and supply the following input
(replace the sample date with your preferred future date):

```json
{
  "full_name": "Example Visitor",
  "company": "Example Company",
  "email": "visitor@example.com",
  "phone": "+1 303 555 0123",
  "preferred_date": "2099-01-15",
  "preferred_time": "14:30",
  "time_zone": "America/Denver"
}
```

All seven fields are required. Names and contact fields have length limits; phone numbers need a
country code. The date must be real, the time must use 24-hour `HH:mm` format, and the time zone
must be an IANA identifier. The preferred local date/time must be in the future. This validation
does not check Google's availability or resolve daylight-saving-time ambiguity: the preference
is only a request for the later scheduling step.

Expected response: `status: "requires_scheduler_confirmation"`, `bookingConfirmed: false`,
`availabilityChecked: false`, `detailsSent: false`, plus the normalized request and booking link.
The review opens on the page. Neither running the tool nor reviewing the form books anything.
Do not report an appointment as confirmed based on this response.

Try an invalid email, a missing company, an impossible date, a past time or an invalid time zone.
Expect `status: "invalid_input"` and field errors. A browser may reject schema-invalid arguments
before execution. Edit a field after a successful review; the old review should disappear until
you review again. Check DevTools' invocation log for the exact input and output; an agent saying
it called a tool is not execution evidence.

Contact details are held in the current page only: no local/session storage, URL parameters,
analytics calls or backend submissions are added by the consultation code. They are returned to
the calling agent and displayed for review. Google's booking form is separate, so details need
to be entered there. Configure company and phone questions on that booking form if required.

### Automated checks

With Node.js 26 or later, run `npm ci` and `npm test`. The tests load the actual HTML and ES modules
in jsdom, simulate WebMCP registration, and exercise successful review, invalid inputs, time-zone
validation, manual form use, text escaping and unavailable links. They do not verify Chrome's
native WebMCP implementation or a particular ChatGPT/Claude browser integration.

### Direct booking later

Actual `get_available_slots` and `confirm_booking` tools need a server and scheduling-provider API.
Use the same backend for the normal UI and the tools. Return provider-issued slot IDs, recheck
availability on booking, prevent duplicate requests, and return a real provider booking ID only
after successful confirmation. Keep calendar credentials on the server. A static GitHub Pages
site and a public Google booking URL alone do not provide this backend.

Suggested tools and documentation are in [WEBMCP-GUIDE.md](WEBMCP-GUIDE.md).

Chrome setup and testing documentation is at https://developer.chrome.com/docs/ai/webmcp and
https://developer.chrome.com/docs/devtools/application/webmcp.
