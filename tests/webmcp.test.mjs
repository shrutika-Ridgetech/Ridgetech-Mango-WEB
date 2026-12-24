import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import vm from "node:vm";
import { JSDOM } from "jsdom";

const root = new URL("../", import.meta.url);
const html = await readFile(new URL("index.html", root), "utf8");
const example = {
  full_name: "Example Visitor",
  company: "Example Company",
  email: "visitor@example.com",
  phone: "+1 303 555 0123",
  preferred_date: "2099-01-15",
  preferred_time: "14:30",
  time_zone: "America/Denver"
};

// Load the real HTML and ES modules. Only the experimental browser registration
// boundary is simulated; these tests do not claim native Chrome integration.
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
  const context = dom.getInternalVMContext();
  const modules = new Map();
  async function loadModule(url) {
    if (modules.has(url.href)) return modules.get(url.href);
    const module = new vm.SourceTextModule(await readFile(url, "utf8"), {
      context, identifier: url.href
    });
    modules.set(url.href, module);
    await module.link((specifier, referencing) => loadModule(new URL(specifier, referencing.identifier)));
    return module;
  }
  const module = await loadModule(new URL("webmcp-tools.js", root));
  await module.evaluate();
  return { dom, tools, errors, abortSignal, consultation: modules.get(new URL("consultation.js", root).href).namespace };
}

test("the six registered tools retain published service, integration and contact data", async (t) => {
  const site = await loadSite();
  t.after(() => site.dom.window.close());
  assert.equal(site.tools.size, 6);
  const services = await site.tools.get("read_services").execute();
  assert.equal(services.services.length, 6);
  assert.equal(services.services[0].name, "Salesforce Implementation");
  assert.equal(services.sourceUrl.endsWith("#solutions"), true);
  const integrations = await site.tools.get("read_integrations").execute();
  assert.ok(integrations.integrations.includes("NetSuite"));
  assert.ok(integrations.integrations.includes("Stripe"));
  assert.equal(new Set(integrations.integrations).size, integrations.integrations.length);
  assert.equal((await site.tools.get("read_industries").execute()).industries.length, 6);
  assert.equal((await site.tools.get("get_contact_options").execute()).email, "hello@ridgetech.io");
});

test("booking options advertise the hosted scheduler and actual required schema", async (t) => {
  const site = await loadSite();
  t.after(() => site.dom.window.close());
  const options = await site.tools.get("get_booking_options").execute();
  const booking = site.tools.get("book_appointment");
  assert.equal(options.directBookingSupported, false);
  assert.equal(options.liveSlotsAvailableInTool, false);
  assert.deepEqual(Array.from(booking.inputSchema.required), Object.keys(example));
  assert.equal(booking.inputSchema.additionalProperties, false);
  assert.equal(booking.annotations.readOnlyHint, false);
});

test("a tool call populates the visible review without booking, navigating, or storing details", async (t) => {
  const site = await loadSite();
  t.after(() => site.dom.window.close());
  site.dom.window.open = () => assert.fail("A review must not open a tab");
  site.dom.window.fetch = () => assert.fail("A review must not transmit contact details");
  const result = await site.tools.get("book_appointment").execute(example);
  const document = site.dom.window.document;
  assert.equal(result.status, "requires_scheduler_confirmation");
  assert.equal(result.bookingConfirmed, false);
  assert.equal(result.availabilityChecked, false);
  assert.equal(result.detailsSent, false);
  assert.equal(result.request.phone, "+13035550123");
  assert.equal(document.getElementById("consultation-details").open, true);
  assert.equal(document.getElementById("consultation-review").hidden, false);
  assert.match(document.getElementById("consultation-summary").textContent, /Example Visitor/);
  assert.equal(document.getElementById("consultation-form").elements.namedItem("email").value, example.email);
  const target = new URL(document.getElementById("consultation-continue").href);
  assert.equal(target.hostname, "calendar.app.google");
  assert.equal(target.search, "");
  assert.equal(target.hash, "");
  assert.equal(site.dom.window.localStorage.length, 0);
  assert.equal(site.dom.window.sessionStorage.length, 0);
});

test("invalid or missing fields return errors without preparing a booking", async (t) => {
  const site = await loadSite();
  t.after(() => site.dom.window.close());
  const book = site.tools.get("book_appointment");
  for (const input of [null, {}, { ...example, email: "invalid" },
    { ...example, preferred_date: "2099-02-30" }, { ...example, preferred_time: "25:00" },
    { ...example, time_zone: "Denver" }, { ...example, phone: "3035550123" },
    { ...example, preferred_date: "2020-01-01" }, { ...example, unexpected: true }]) {
    const result = await book.execute(input);
    assert.equal(result.status, "invalid_input");
    assert.equal(result.bookingConfirmed, false);
    assert.ok(Object.keys(result.errors).length);
  }
  assert.equal(site.dom.window.document.getElementById("consultation-review").hidden, true);
});

test("future-time validation follows the supplied time zone at a date boundary", async (t) => {
  const site = await loadSite();
  t.after(() => site.dom.window.close());
  const now = new Date("2026-12-24T01:00:00Z");
  const input = { ...example, preferred_date: "2026-12-23", preferred_time: "20:00", time_zone: "America/Denver" };
  assert.ok(site.consultation.validateConsultation(input, now).values);
  assert.ok(site.consultation.validateConsultation({ ...input, time_zone: "Asia/Kolkata" }, now).errors.preferred_date);
});

test("manual form review works without WebMCP and editing invalidates the old review", async (t) => {
  const site = await loadSite({ webmcp: false });
  t.after(() => site.dom.window.close());
  const document = site.dom.window.document;
  const form = document.getElementById("consultation-form");
  for (const [key, value] of Object.entries(example)) form.elements.namedItem(key).value = value;
  form.dispatchEvent(new site.dom.window.Event("submit", { cancelable: true }));
  assert.equal(document.getElementById("consultation-review").hidden, false);
  assert.equal(document.getElementById("consultation-prepare").disabled, false);
  form.elements.namedItem("email").value = "changed@example.com";
  form.elements.namedItem("email").dispatchEvent(new site.dom.window.Event("input", { bubbles: true }));
  assert.equal(document.getElementById("consultation-review").hidden, true);
});

test("user-supplied markup stays plain text in the review", async (t) => {
  const site = await loadSite();
  t.after(() => site.dom.window.close());
  await site.tools.get("book_appointment").execute({ ...example, full_name: '<img src=x onerror="alert(1)">' });
  const summary = site.dom.window.document.getElementById("consultation-summary");
  assert.equal(summary.querySelector("img"), null);
  assert.match(summary.textContent, /<img/);
});

test("an unavailable or unexpected scheduler URL never produces a prepared review", async (t) => {
  const site = await loadSite();
  t.after(() => site.dom.window.close());
  for (const link of site.dom.window.document.querySelectorAll("#hero-schedule, #cta-schedule, #nav-schedule")) {
    link.href = "https://example.com/";
  }
  assert.equal((await site.tools.get("book_appointment").execute(example)).status, "unavailable");
});

test("a registration failure aborts partial tool registration", async (t) => {
  const site = await loadSite({ failRegistration: 2 });
  t.after(() => site.dom.window.close());
  assert.equal(site.abortSignal.aborted, true);
  assert.equal(site.errors.length, 1);
});
