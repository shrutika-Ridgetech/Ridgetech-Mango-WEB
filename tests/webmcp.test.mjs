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
async function loadSite({ webmcp = true, failRegistration = -1, storedLogs, storageUnavailable = false, consoleUnavailable = false } = {}) {
  const dom = new JSDOM(html, {
    url: "https://shrutika-ridgetech.github.io/Ridgetech-Mango-WEB/",
    runScripts: "outside-only"
  });
  const tools = new Map();
  const errors = [];
  const consoleLogs = [];
  let abortSignal;
  dom.window.console.error = (...args) => errors.push(args);
  dom.window.console.info = (...args) => {
    if (consoleUnavailable) throw new Error("Console unavailable");
    consoleLogs.push(args);
  };
  if (storedLogs !== undefined) {
    dom.window.sessionStorage.setItem("ridgetech.webmcp.invocations.v1", storedLogs);
  }
  if (storageUnavailable) Object.defineProperty(dom.window, "sessionStorage", {
    get() { throw new Error("Storage unavailable"); }
  });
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
  return { dom, tools, errors, consoleLogs, abortSignal };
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
  assert.equal(site.dom.window.ridgetechWebMCP.getLogs()[0].tool, "book_appointment");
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

test("only an executed tool creates a log; ordinary link clicks do not", async (t) => {
  const site = await loadSite();
  t.after(() => site.dom.window.close());
  const { window } = site.dom;
  assert.equal(window.ridgetechWebMCP.getLogs().length, 0);
  window.document.addEventListener("click", (event) => event.preventDefault());
  window.document.getElementById("nav-schedule").click();
  assert.equal(window.ridgetechWebMCP.getLogs().length, 0);
  await site.tools.get("read_services").execute({});
  assert.equal(window.ridgetechWebMCP.getLogs().length, 1);
});

test("logs snapshot inputs and outputs with timestamps, duration and call ID", async (t) => {
  const site = await loadSite();
  t.after(() => site.dom.window.close());
  // The simulated callback boundary tests instrumentation directly; the native
  // browser would reject extra arguments against these tools' empty schemas.
  const input = { test: { value: "original" } };
  const output = await site.tools.get("read_services").execute(input);
  input.test.value = "changed";
  output.services[0].name = "changed";
  const [entry] = site.dom.window.ridgetechWebMCP.getLogs();
  assert.equal(entry.tool, "read_services");
  assert.equal(entry.status, "completed");
  assert.equal(entry.input.test.value, "original");
  assert.equal(entry.output.services[0].name, "Salesforce Implementation");
  assert.ok(entry.id);
  assert.ok(Number.isFinite(Date.parse(entry.startedAt)));
  assert.ok(Number.isFinite(Date.parse(entry.finishedAt)));
  assert.ok(entry.durationMs >= 0);
  assert.equal(site.consoleLogs.length, 2);
  assert.equal(site.consoleLogs[0][1].status, "running");
  assert.equal(site.consoleLogs[1][1].status, "completed");
  entry.input.test.value = "tampered";
  assert.equal(site.dom.window.ridgetechWebMCP.getLogs()[0].input.test.value, "original");
});

test("a booking call is persisted before its existing link is clicked", async (t) => {
  const site = await loadSite();
  t.after(() => site.dom.window.close());
  let sawRunningCall = false;
  site.dom.window.document.addEventListener("click", (event) => {
    event.preventDefault();
    const stored = JSON.parse(site.dom.window.sessionStorage.getItem("ridgetech.webmcp.invocations.v1"));
    sawRunningCall = stored[0].tool === "book_appointment" && stored[0].status === "running";
  });
  const output = await site.tools.get("book_appointment").execute({});
  assert.equal(sawRunningCall, true);
  assert.equal(output.bookingConfirmed, false);
  const stored = JSON.parse(site.dom.window.sessionStorage.getItem("ridgetech.webmcp.invocations.v1"));
  assert.equal(stored[0].status, "completed");
  assert.equal(stored[0].output.bookingConfirmed, false);
});

test("returned tool errors and thrown exceptions are recorded without changing results", async (t) => {
  const site = await loadSite();
  t.after(() => site.dom.window.close());
  for (const link of site.dom.window.document.querySelectorAll("#nav-schedule, #hero-schedule, #cta-schedule")) link.remove();
  const output = await site.tools.get("book_appointment").execute({});
  assert.equal(output.status, "unavailable");
  assert.equal(site.dom.window.ridgetechWebMCP.getLogs()[0].status, "tool_error");
  const failure = new Error("Test read failure");
  site.dom.window.document.querySelectorAll = () => { throw failure; };
  await assert.rejects(site.tools.get("read_services").execute({}), (error) => error === failure);
  const entry = site.dom.window.ridgetechWebMCP.getLogs()[1];
  assert.equal(entry.status, "error");
  assert.equal(entry.error.message, "Test read failure");
  assert.ok(entry.finishedAt);
});

test("tab history restores after reload, stays bounded, and can be cleared", async (t) => {
  const first = await loadSite();
  t.after(() => first.dom.window.close());
  await first.tools.get("read_services").execute({});
  const storedLogs = first.dom.window.sessionStorage.getItem("ridgetech.webmcp.invocations.v1");
  const reloaded = await loadSite({ storedLogs });
  t.after(() => reloaded.dom.window.close());
  assert.equal(reloaded.dom.window.ridgetechWebMCP.getLogs()[0].tool, "read_services");
  for (let i = 0; i < 105; i++) await reloaded.tools.get("get_booking_options").execute({});
  assert.equal(reloaded.dom.window.ridgetechWebMCP.getLogs().length, 100);
  reloaded.dom.window.ridgetechWebMCP.clearLogs();
  assert.equal(reloaded.dom.window.ridgetechWebMCP.getLogs().length, 0);
  assert.equal(reloaded.dom.window.sessionStorage.getItem("ridgetech.webmcp.invocations.v1"), null);
});

test("blocked storage, broken console and corrupt saved logs do not break tools", async (t) => {
  for (const options of [{ storageUnavailable: true, consoleUnavailable: true }, { storedLogs: "not JSON" }]) {
    const site = await loadSite(options);
    t.after(() => site.dom.window.close());
    const output = await site.tools.get("read_services").execute({});
    assert.equal(output.services.length, 6);
    assert.equal(site.dom.window.ridgetechWebMCP.getLogs()[0].status, "completed");
    site.dom.window.ridgetechWebMCP.clearLogs();
    assert.equal(site.dom.window.ridgetechWebMCP.getLogs().length, 0);
  }
});
