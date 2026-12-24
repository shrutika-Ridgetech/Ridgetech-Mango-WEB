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

`webmcp-tools.js` registers five tools in browsers that expose `document.modelContext` or the older
`navigator.modelContext` API. The first four are read-only: each reads the current public page and
returns a source URL. `book_appointment` opens the Google Calendar booking page from the page's
"Schedule time with us" link in a new tab; the visitor picks a time and confirms there. If the
browser blocks the new tab, the tool returns the booking link instead.

| Tool | Example question |
| --- | --- |
| `read_services` | What Salesforce and AI services does Ridgetech offer? |
| `read_integrations` | Does Ridgetech list NetSuite and Stripe integrations? |
| `read_industries` | What does Ridgetech offer logistics companies? |
| `get_contact_options` | How can I contact Ridgetech or schedule a consultation? |
| `book_appointment` | Book a consultation with Ridgetech. |

Enable WebMCP in a supported Chrome build, open the site, then use DevTools → Application → WebMCP.
Each tool accepts `{}`. Run a tool and inspect the returned fields and source URL. A compatible
browser agent can also discover these tools and use their results to answer the example questions.

Chrome setup and testing documentation is at https://developer.chrome.com/docs/ai/webmcp and
https://developer.chrome.com/docs/devtools/application/webmcp.
