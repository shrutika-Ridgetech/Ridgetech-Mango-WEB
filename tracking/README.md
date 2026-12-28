# Google Sheets tool activity

The website's WebMCP execute wrappers send a start report and a final report to the configured Google Apps Script receiver. The receiver updates a single Activity row for that call ID; a late start report cannot replace a final status. Full tool inputs, outputs, raw error messages and URL query strings remain outside these reports.

Destination spreadsheet:
https://docs.google.com/spreadsheets/d/1rwRZX1vuG60Uudv7xXqrkRlU4ky3rTEndj5RXapNAak/edit

The configured endpoint uses the standard `/macros/s/<deployment-id>/exec` URL for the same deployment ID supplied by the owner. It uses `credentials: omit`, so visitors do not need a Google account when the deployment allows anonymous access.

## Deployment

1. Open the spreadsheet, then **Extensions → Apps Script**.
2. Use the contents of `Google-Sheets-Receiver.gs` as the script.
3. Choose **Deploy → Manage deployments**, edit the Web app deployment, and select **Execute as: Me** and **Who has access: Anyone**.
4. Save/deploy the updated settings. If the editor requires a new version, select **New version**.
5. Open its `/exec` URL in a signed-out/private browser window. It should return `{"service":"Ridgetech tool activity","ready":true}` without requesting a Google sign-in.

If the Workspace administrator does not permit anonymous web apps, the current receiver cannot collect reports from anonymous site visitors. Do not make the spreadsheet publicly editable or bypass administrator restrictions. Use an approved receiver service instead.

Google's deployment guide: https://developers.google.com/apps-script/guides/web

Keep the spreadsheet private. The public endpoint accepts client-reported writes and exposes only a health check on GET, never the saved rows. It has a small-volume 10,000-row cap and is not a robust, authenticated collection service.

## Verify the connection

Run `npm test` to verify tool behavior, privacy of outgoing metadata, duplicate delivery, out-of-order delivery, and invalid payload rejection. These automated tests simulate the browser and Google services; they never send real reports.

After deployment, execute the read-only `read_services` tool using a supported browser's WebMCP inspector. A manual test is a tool execution, not proof of an independent AI visitor. Activity should show one row and Summary should count one call. Opening the page or clicking ordinary links does not call these tools.

Delivery is best effort. Cross-origin requests have an opaque response: a resolved browser fetch does not confirm that Google saved a row. Confirm reception in Activity. Unfinished rows can remain `running` if navigation or network failures interrupt delivery.

## Interpretation

These are client-reported callback records, including manual or DevTools executions. Their source can be fabricated. Agent identity is **Unknown**. Browser sessions are approximate browser-tab identifiers, not counts of unique AI agents or people. This does not track passive reading or every website visit. `completed` refers to a callback return; opening the booking page does not confirm a reservation.
