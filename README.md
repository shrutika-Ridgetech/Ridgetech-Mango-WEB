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
output here, make the paths relative again, and keep the Mango block and `webmcp-tools.js` script
reference in `index.html`.

## WebMCP testing

`webmcp-tools.js` registers six tools in supported browsers. The four information tools read the
current public page. `get_booking_options` returns the existing Google booking link and explains
where to select times and enter contact details. `book_appointment` clicks the existing
“Let's Talk” link, following the same flow as the “Schedule time with us” buttons.

There is no separate consultation form. All six tools accept `{}`. Contact details and appointment
times are entered on Google's existing booking page, which owns its live availability and booking
form. The website does not collect these details again or try to prefill a cross-origin form.

| Tool | Example question |
| --- | --- |
| `read_services` | What Salesforce and AI services does Ridgetech offer? |
| `read_integrations` | Does Ridgetech list NetSuite and Stripe integrations? |
| `read_industries` | What does Ridgetech offer logistics companies? |
| `get_contact_options` | How can I contact Ridgetech? |
| `get_booking_options` | Where can I select a time and enter my booking details? |
| `book_appointment` | Open Ridgetech's existing booking flow so I can book a call. |

Enable WebMCP in a supported Chrome build, open the site, then use DevTools → Application → WebMCP.
Run `get_booking_options` with `{}` and inspect the returned Google booking URL. Run
`book_appointment` with `{}`; it should follow the existing Let's Talk link rather than display
another form. A navigation can cause the browser's tool API to return `null`; inspect the resulting
page to verify that Google's scheduler opened.

After navigation, these Ridgetech tools unload. A capable browser agent can continue by reading
Google's page, selecting a live slot and filling the form shown there. This is browser interaction,
not a successful reservation by the Ridgetech WebMCP tool. Only report a booking as successful after
Google displays confirmation. Do not make real test bookings or send invitations without approval.

The tool returns `bookingConfirmed: false` if a result is delivered before navigation. It does not
check availability, submit Google's form, or transfer contact information. JavaScript on the
Ridgetech domain cannot directly control Google's cross-origin page. An API-backed reservation
tool remains a separate possible integration.

With Node.js 26 or later, run `npm ci` and `npm test`. The tests simulate WebMCP registration in jsdom
and verify the real page's booking-link delegation, missing or invalid links, existing information
tools and absence of the duplicate form. They do not verify a particular ChatGPT/Claude browser
integration or create appointments.

## Actual tool-call logs

Every registered tool's `execute()` callback is wrapped with logging. Open DevTools → Console and
filter for `[Ridgetech WebMCP]`. Each call prints a starting record and a final record, including a
unique ID, tool name, actual input and output snapshots, status, timestamps, duration and page URL.
`completed` means the callback returned; it does not mean a consultation was booked. Returned
error payloads use `tool_error`, exceptions use `error`, and an AbortError uses `cancelled`.

To inspect or clear the stored history in that page's Console:

```js
window.ridgetechWebMCP.getLogs()
window.ridgetechWebMCP.clearLogs()
```

The latest 100 calls are kept in this tab's session storage and restored when Ridgetech reloads.
Enable Console's **Preserve log** before testing `book_appointment`, because it navigates to Google.
Google's page cannot read Ridgetech's stored history; return to Ridgetech in the same tab to inspect
it. If the page unloads before a callback finishes, its saved entry can remain `running`; that is
evidence of a started call, not a successful result. If storage is blocked, in-memory logging still
works until the page unloads. The full input/output history stays in the browser. A separate Google Sheets logger sends only tool name, status, timing, page path, call ID, browser session ID and response kind to the configured receiver; it never sends input/output snapshots or raw error messages. See [Google Sheets tracking](tracking/README.md) for deployment and verification.

These records prove that the tool callback ran, not which client invoked it. WebMCP does not give
this wrapper a verified ChatGPT/Claude identity. DevTools manual runs also create records, while
ordinary link clicks, DOM reading and browser typing do not. Schema-invalid calls rejected by the
browser before `execute()` are also outside this wrapper; inspect DevTools' native WebMCP panel
for those. Correlate the timestamp and tool name with the agent's activity in the same browser/tab.
Logs from an agent running in a separate browser will not appear in your local browser.

See [WEBMCP-GUIDE.md](WEBMCP-GUIDE.md),
[Chrome setup](https://developer.chrome.com/docs/ai/webmcp) and
[DevTools testing](https://developer.chrome.com/docs/devtools/application/webmcp).
