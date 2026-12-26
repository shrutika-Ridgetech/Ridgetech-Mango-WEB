import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import vm from "node:vm";
import { JSDOM } from "jsdom";

const root = new URL("../", import.meta.url);
const html = await readFile(new URL("index.html", root), "utf8");
const script = await readFile(new URL("webmcp-tools.js", root), "utf8");

// Exercise the real HTML and module with a simulated registration boundary.
// Prevent external navigation in tests: no appointments or invitations are created.
async function loadSite({ webmcp = true, failRegistration = -1 } = {}) {
  const dom = new JSDOM(html, {
    url: "https://shrutika-ridgetech.github.io/Ridgetech-Mango-WEB/",
    runScripts: "outside-only"
  });
  const tools = new Map();
  const errors = [];
  let abortSignal;
  dom.window.console.error = (...args) => errors.push(args);
  if (webmcp) dom.window.document.modelContext = {
    async registerTool(tool, { signal }) {
      abortSignal = signal;
      if (tools.size === failRegistration) throw new Error("Test registration failure");
      tools.set(tool.name, tool);
    }
  };
  const module = new vm.SourceTextModule(script, { context: dom.getInternalVMContext() });
  await module.link(() => { throw new Error("The tools must not depend on a duplicate consultation module"); });
  await module.evaluate();
  return { dom, tools, errors, abortSignal };
}

test("the six tools retain the published services, integrations and contact data", async (t) => {
  const site = await loadSite();
  t.after(() => site.dom.window.close());
  assert.equal(site.tools.size, 6);
  const services = await site.tools.get("read_services").execute();
  assert.equal(services.services.length, 6);
  assert.equal(services.services[0].name, "Salesforce Implementation");
  const integrations = await site.tools.get("read_integrations").execute();
  assert.ok(integrations.integrations.includes("NetSuite"));
  assert.ok(integrations.integrations.includes("Stripe"));
  assert.equal(new Set(integrations.integrations).size, integrations.integrations.length);
  assert.equal((await site.tools.get("read_industries").execute()).industries.length, 6);
  assert.equal((await site.tools.get("get_contact_options").execute()).email, "hello@ridgetech.io");
});

test("booking options come from the existing Let's Talk link and require no local attendee form", async (t) => {
  const site = await loadSite();
  t.after(() => site.dom.window.close());
  const options = await site.tools.get("get_booking_options").execute();
  assert.equal(options.bookingUrl, site.dom.window.document.getElementById("nav-schedule").href);
  for (const tool of site.tools.values()) {
    assert.equal(Object.keys(tool.inputSchema.properties).length, 0);
    assert.equal(tool.inputSchema.additionalProperties, false);
  }
  assert.equal(site.tools.get("book_appointment").annotations.readOnlyHint, false);
});

test("booking clicks the existing Let's Talk button without claiming a reservation", async (t) => {
  const site = await loadSite();
  t.after(() => site.dom.window.close());
  const clicked = [];
  site.dom.window.document.addEventListener("click", (event) => {
    clicked.push(event.target.id);
    event.preventDefault();
  });
  const result = await site.tools.get("book_appointment").execute({});
  assert.deepEqual(clicked, ["nav-schedule"]);
  assert.equal(result.status, "booking_page_requested");
  assert.equal(result.bookingConfirmed, false);
  assert.equal(result.bookingUrl, site.dom.window.document.getElementById("nav-schedule").href);
  assert.equal(site.dom.window.localStorage.length, 0);
  assert.equal(site.dom.window.sessionStorage.length, 0);
});

test("there is no duplicate consultation form, stylesheet or module reference", async (t) => {
  const site = await loadSite();
  t.after(() => site.dom.window.close());
  const document = site.dom.window.document;
  assert.equal(document.getElementById("consultation"), null);
  assert.equal(document.getElementById("consultation-form"), null);
  assert.equal(document.querySelector('link[href="consultation.css"]'), null);
  assert.doesNotMatch(script, /consultation\.js|consultationSchema|prepareConsultation/);
});

test("missing or unexpected booking links return unavailable without navigation", async (t) => {
  for (const invalidHref of [null, "https://example.com/", "javascript:alert(1)"]) {
    const site = await loadSite();
    t.after(() => site.dom.window.close());
    const document = site.dom.window.document;
    for (const link of document.querySelectorAll("#nav-schedule, #hero-schedule, #cta-schedule")) {
      if (invalidHref === null) link.remove();
      else link.href = invalidHref;
    }
    document.addEventListener("click", () => assert.fail("An unavailable link must not be clicked"));
    assert.equal((await site.tools.get("get_booking_options").execute()).status, "unavailable");
    const result = await site.tools.get("book_appointment").execute({});
    assert.equal(result.status, "unavailable");
    assert.equal(result.bookingConfirmed, false);
  }
});

test("the existing booking links remain usable without WebMCP", async (t) => {
  const site = await loadSite({ webmcp: false });
  t.after(() => site.dom.window.close());
  assert.equal(site.errors.length, 0);
  for (const id of ["nav-schedule", "hero-schedule", "cta-schedule"]) {
    assert.equal(site.dom.window.document.getElementById(id).href, "https://calendar.app.google/HsCMgJDZrYzJUjxv6");
  }
});

test("a registration failure aborts partial registration", async (t) => {
  const site = await loadSite({ failRegistration: 2 });
  t.after(() => site.dom.window.close());
  assert.equal(site.abortSignal.aborted, true);
  assert.equal(site.errors.length, 1);
});
