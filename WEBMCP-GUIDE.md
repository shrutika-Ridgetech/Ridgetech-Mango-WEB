# Tools for an agent-friendly marketing website

WebMCP is an interaction interface on an open page. It does not automatically make ordinary
ChatGPT or Claude web searches discover the business, connect an MCP server or call website tools.
The visiting browser and its agent must support WebMCP and expose the page's tools to the model.
See the [Chrome overview and limitations](https://developer.chrome.com/docs/ai/webmcp).

## Browser actions and tool calls

A browser agent can read a page, identify fields and buttons, type details and click through a
booking flow. A tool publishes an explicit operation, its allowed inputs and a structured result.
The agent can map a request directly to that operation. This can reduce interaction steps and
misinterpretation, but the implementation still needs correct data and a working booking system.

For Ridgetech's present implementation:

1. A compatible client visits the site and discovers the registered tools.
2. It calls `get_booking_options` to find the existing Google booking page.
3. It calls `book_appointment` with `{}`, which clicks the existing Let's Talk link.
4. On Google's page, a capable browser agent can read the live slots, ask for any missing visitor
   details and fill the existing contact form using browser interaction.
5. The visitor or an authorized agent completes the Book action there and checks Google's
   confirmation. The Ridgetech tool itself does not reserve a time.

There is no duplicate consultation form or local contact-details schema. A tool should wrap the
existing operation it actually performs. Opening a booking page needs no attendee inputs; entering
a reservation through a future scheduling API would need a schema for that API operation.

Google's page has a different origin. Ridgetech's page JavaScript cannot directly inspect or fill
its fields. An embedded Google page does not remove this boundary. A browser agent that can
operate across page navigation can continue with normal browser actions.
See [the browser same-origin policy](https://developer.mozilla.org/en-US/docs/Web/Security/Same-origin_policy).

## Useful additions, in order

| Purpose | Example tool | Inputs | Data/action required |
| --- | --- | --- | --- |
| Explain services | `read_services` (implemented) | None | Published service descriptions and source URL |
| Explain integrations | `read_integrations` (implemented) | None | Published platform list; do not infer certifications or support guarantees |
| Explain industry work | `read_industries` (implemented) | None | Published industry descriptions |
| Find contact details | `get_contact_options` (implemented) | None | Public email and scheduler link |
| Open the existing booking flow | `get_booking_options`, `book_appointment` (implemented) | None | The existing Let's Talk link; choose times and complete the contact form on Google |
| Find proof of expertise | `search_case_studies` | Service, industry or problem | Approved case studies with source URLs, dates and verified outcomes |
| Answer product/service questions | `search_faq` | Question or topic | Maintained FAQ content; return no result when an answer is unavailable |
| Explain pricing | `read_pricing` | Service or package | Approved prices, currency, conditions and effective date; avoid invented quotes |
| Request an estimate | `request_quote` | Contact details, scope and constraints | A real CRM/intake endpoint; return a request ID after saving |
| Find appointments | `get_available_slots` | Date range and time zone | A scheduling backend returning live available slots and stable slot IDs |
| Confirm appointment | `confirm_booking` | Slot ID, attendee details, request ID | A backend that checks availability and prevents duplicate bookings; return confirmation ID |
| Manage an appointment | `reschedule_booking`, `cancel_booking` | Authorized booking reference and requested change | Identity checks and scheduling backend; do not expose appointments through guessable IDs |

Avoid registering many overlapping tools. Add a tool when it has a clear user task, useful source
data or a real action, and a result that the agent can verify. Published facts should agree with
the human-facing website. A description helps tool selection; it is not the tool's factual answer.

## Building the marketing product

Evaluate two outcomes separately: whether models find and accurately describe a company, and
whether a visiting agent completes a task using its tools. Publishing WebMCP tools alone does
not establish search discoverability. Preserve accessible, crawlable service content and stable
service URLs as part of the website itself.

For interaction tests, record the prompt, client/browser version, tools discovered, actual tool
calls, arguments, output and final task outcome. Use cases with missing data, invalid inputs,
unavailable services and failed backend responses alongside happy paths. Compare equivalent
tasks with tools enabled and disabled: completion rate, incorrect confirmations, number of
browser actions and elapsed time. Do not count a fluent answer as evidence of a successful call.

## Read these documents

1. [WebMCP overview, limitations and demos](https://developer.chrome.com/docs/ai/webmcp)
2. [Imperative API: registration, schemas and annotations](https://developer.chrome.com/docs/ai/webmcp/imperative-api)
3. [Chrome DevTools: inspect and invoke tools](https://developer.chrome.com/docs/devtools/application/webmcp)
4. [JSON Schema: define and validate tool inputs](https://json-schema.org/learn/getting-started-step-by-step)
5. [MCP architecture: connected client/server tools](https://modelcontextprotocol.io/docs/learn/architecture)
6. [Google Calendar appointment schedule settings and booking questions](https://support.google.com/calendar/answer/10729749)

WebMCP's page registration and a remote MCP server are separate integration paths. Read the MCP
architecture guide if you also want a connected integration that works without an open page.
