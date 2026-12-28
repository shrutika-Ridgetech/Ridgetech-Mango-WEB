const modelContext = document.modelContext ?? navigator.modelContext;

const logStorageKey = "ridgetech.webmcp.invocations.v1";
const maxLogEntries = 100;

// Production Apps Script URL. The deployment must allow anonymous access.
// This is a public write-only address, never a Google API key or access token.
const sheetLoggerEndpoint = "https://script.google.com/macros/s/AKfycbx_KMZu3AuiI5G0JGllfVuygeWlH-uF5lwnDqlm6vE05BwQ6zNR9h7ztmVxwWnft7T54w/exec";
const sheetLoggerSessionKey = "ridgetech.webmcp.sheet-session.v1";

function createSheetLoggerSession() {
  try {
    const saved = window.sessionStorage.getItem(sheetLoggerSessionKey);
    if (saved && /^[a-zA-Z0-9._-]{8,120}$/.test(saved)) return saved;
  } catch { /* Storage may be blocked. */ }
  const id = window.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  try {
    window.sessionStorage.setItem(sheetLoggerSessionKey, id);
  } catch { /* An in-memory session still works for this page. */ }
  return id;
}

const sheetLoggerSessionId = createSheetLoggerSession();

function sendInvocationToSheet(entry) {
  try {
    if (!sheetLoggerEndpoint) return;
    const endpoint = new URL(sheetLoggerEndpoint);
    if (endpoint.origin !== "https://script.google.com" ||
        !/^\/macros\/s\/[a-zA-Z0-9_-]+\/exec$/.test(endpoint.pathname)) return;
    const page = new URL(window.location.href);
    const payload = {
      version: 1,
      id: entry.id,
      sessionId: sheetLoggerSessionId,
      tool: entry.tool,
      status: entry.status,
      startedAt: entry.startedAt,
      finishedAt: entry.finishedAt,
      durationMs: entry.durationMs,
      pageUrl: page.origin + page.pathname,
      responseKind: entry.status === "running" ? "none" :
        entry.output === null ? "null" :
        Array.isArray(entry.output) ? "array" : typeof entry.output
    };
    // A simple cross-origin POST avoids a CORS preflight. Its opaque response
    // cannot confirm delivery: check the Sheet. No inputs or outputs are sent.
    void window.fetch(endpoint.href, {
      method: "POST",
      mode: "no-cors",
      credentials: "omit",
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      body: JSON.stringify(payload),
      keepalive: true,
      redirect: "follow"
    }).catch(() => { /* Telemetry must never break the tool. */ });
  } catch { /* Telemetry must never break the tool. */ }
}

function logSnapshot(value) {
  if (value === undefined) return null;
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return "[Value could not be serialized for logging]";
  }
}

function readInvocationLogs() {
  try {
    const stored = JSON.parse(window.sessionStorage.getItem(logStorageKey) ?? "[]");
    return Array.isArray(stored)
      ? stored.filter((entry) => entry && typeof entry === "object" && typeof entry.id === "string").slice(-maxLogEntries)
      : [];
  } catch {
    return [];
  }
}

const invocationLogs = readInvocationLogs();
let logSequence = 0;

function publishInvocationLog(entry) {
  // Storage and console failures must never prevent a tool from running.
  try {
    window.sessionStorage.setItem(logStorageKey, JSON.stringify(invocationLogs));
  } catch { /* The in-memory log still works when browser storage is unavailable. */ }

  try {
    console.info(`[Ridgetech WebMCP] ${entry.status}: ${entry.tool}`, logSnapshot(entry));
  } catch { /* Logging is diagnostic and must not change the tool's outcome. */ }

  sendInvocationToSheet(entry);
}

window.ridgetechWebMCP = Object.freeze({
  getLogs() {
    return logSnapshot(invocationLogs);
  },
  clearLogs() {
    invocationLogs.length = 0;
    try {
      window.sessionStorage.removeItem(logStorageKey);
    } catch { /* Clearing the in-memory log does not require storage access. */ }
  }
});

function withInvocationLogging(tool) {
  return {
    ...tool,
    async execute(...args) {
      const start = performance.now();
      const entry = {
        id: window.crypto?.randomUUID?.() ?? `${Date.now()}-${++logSequence}`,
        tool: tool.name,
        startedAt: new Date().toISOString(),
        finishedAt: null,
        durationMs: null,
        pageUrl: window.location.href,
        status: "running",
        input: logSnapshot(args[0] ?? {}),
        output: null,
        error: null
      };
      invocationLogs.push(entry);
      if (invocationLogs.length > maxLogEntries) invocationLogs.shift();
      // Save before execute() so a booking navigation leaves evidence of the call.
      publishInvocationLog(entry);

      try {
        const output = await tool.execute.apply(this, args);
        entry.output = logSnapshot(output);
        entry.status = output && (output.error || output.isError === true) ? "tool_error" : "completed";
        return output;
      } catch (error) {
        entry.status = error?.name === "AbortError" ? "cancelled" : "error";
        entry.error = {
          name: error?.name ?? "Error",
          message: error?.message ?? String(error)
        };
        throw error;
      } finally {
        entry.finishedAt = new Date().toISOString();
        entry.durationMs = Math.round((performance.now() - start) * 100) / 100;
        publishInvocationLog(entry);
      }
    }
  };
}

function readText(element) {
  return element?.textContent.replace(/\s+/g, " ").trim() ?? "";
}

function sourceUrl(fragment = "") {
  return new URL(fragment, window.location.href).href;
}

function getBookingLink() {
  const link = document.querySelector("#nav-schedule, #hero-schedule, #cta-schedule");
  if (!link) return null;

  try {
    const url = new URL(link.href);
    if (url.protocol === "https:" && ["calendar.app.google", "calendar.google.com"].includes(url.hostname)) {
      return link;
    }
  } catch { /* Return an unavailable result if the existing booking link is invalid. */ }

  return null;
}

const tools = [
  {
    name: "read_services",
    title: "Read Ridgetech services",
    description: "Read Ridgetech's published services to answer questions about its Salesforce, AI, and marketing work.",
    async execute() {
      const services = Array.from(document.querySelectorAll("#solutions .solution-card"), (card) => ({
        name: readText(card.querySelector(".solution-name")),
        description: readText(card.querySelector(".solution-desc"))
      }));

      if (services.length === 0 || services.some((service) => !service.name || !service.description)) {
        return { error: "The services section is unavailable or incomplete.", sourceUrl: sourceUrl("#solutions") };
      }

      return { company: "Ridgetech", services, sourceUrl: sourceUrl("#solutions") };
    }
  },
  {
    name: "read_integrations",
    title: "Read Ridgetech integrations",
    description: "Read the platforms Ridgetech lists as integrations to answer questions about connecting business systems.",
    async execute() {
      const labels = document.querySelectorAll('#integrations .carousel-item:not([aria-hidden="true"]) .carousel-label');
      const integrations = Array.from(new Set(Array.from(labels, readText))).filter(Boolean);

      if (integrations.length === 0) {
        return { error: "The integrations section is unavailable.", sourceUrl: sourceUrl("#integrations") };
      }

      return { company: "Ridgetech", integrations, sourceUrl: sourceUrl("#integrations") };
    }
  },
  {
    name: "read_industries",
    title: "Read Ridgetech industries",
    description: "Read the industries Ridgetech serves and its published description of the work for each industry.",
    async execute() {
      const industries = Array.from(document.querySelectorAll("#industries .industry-card"), (card) => ({
        name: readText(card.querySelector(".industry-name")),
        description: readText(card.querySelector(".industry-desc"))
      }));

      if (industries.length === 0 || industries.some((industry) => !industry.name || !industry.description)) {
        return { error: "The industries section is unavailable or incomplete.", sourceUrl: sourceUrl("#industries") };
      }

      return { company: "Ridgetech", industries, sourceUrl: sourceUrl("#industries") };
    }
  },
  {
    name: "get_contact_options",
    title: "Get Ridgetech contact options",
    description: "Look up Ridgetech's public email address and consultation scheduling link.",
    async execute() {
      const emailLink = document.querySelector('.footer-legal a[href^="mailto:"]');
      const email = emailLink?.getAttribute("href").slice("mailto:".length) ?? "";
      const schedulingUrl = document.getElementById("hero-schedule")?.href ?? "";

      if (!email && !schedulingUrl) {
        return { error: "Public contact options are unavailable.", sourceUrl: sourceUrl() };
      }

      return { company: "Ridgetech", email, schedulingUrl, sourceUrl: sourceUrl() };
    }
  },
  {
    name: "get_booking_options",
    title: "Read Ridgetech booking options",
    description: "Find the existing Let's Talk / Schedule time with us booking page. Live available times and contact fields are on that Google Calendar page.",
    async execute() {
      const link = getBookingLink();
      if (!link) {
        return { status: "unavailable", error: "The existing booking link is unavailable.", sourceUrl: sourceUrl() };
      }

      return {
        company: "Ridgetech",
        bookingUrl: link.href,
        availabilitySource: "Google Calendar booking page",
        contactFormLocation: "Google Calendar booking page",
        nextStep: "Use book_appointment to follow the existing Let's Talk link. On the Google page, select a live available time, fill its contact form with the visitor's details, and complete booking there. An agent needs browser interaction to do those steps; these website tools do not control Google's form.",
        sourceUrl: sourceUrl()
      };
    }
  },
  {
    name: "book_appointment",
    title: "Open Ridgetech's existing booking page",
    description: "Follow the same Let's Talk / Schedule time with us link as a visitor. Use when asked to book a call. After navigation, use browser interaction on Google's booking page to choose an available time and enter the visitor's contact details. This tool opens the booking flow; it does not reserve a slot or fill Google's form.",
    annotations: { readOnlyHint: false },
    async execute() {
      const link = getBookingLink();
      if (!link) {
        return { status: "unavailable", bookingConfirmed: false, error: "The existing booking link is unavailable.", sourceUrl: sourceUrl() };
      }

      const bookingUrl = link.href;
      link.click();

      return {
        company: "Ridgetech",
        status: "booking_page_requested",
        bookingUrl,
        bookingConfirmed: false,
        nextStep: "Continue on Google's booking page: select an available time, enter the visitor's details in its contact form, and complete booking. Report success only after Google's confirmation."
      };
    }
  }
];

if (modelContext) {
  const registration = new AbortController();

  try {
    for (const tool of tools) {
      await modelContext.registerTool({
        inputSchema: { type: "object", properties: {}, additionalProperties: false },
        annotations: { readOnlyHint: true },
        ...withInvocationLogging(tool)
      }, { signal: registration.signal });
    }
  } catch (error) {
    registration.abort();
    console.error("Ridgetech WebMCP registration failed.", error);
  }
}
