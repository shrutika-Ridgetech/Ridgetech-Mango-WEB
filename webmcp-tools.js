import { consultationSchema, getBookingOptions, prepareConsultation } from "./consultation.js";

const modelContext = document.modelContext ?? navigator.modelContext;

function readText(element) {
  return element?.textContent.replace(/\s+/g, " ").trim() ?? "";
}

function sourceUrl(fragment = "") {
  return new URL(fragment, window.location.href).href;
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
    title: "Read consultation booking requirements",
    description: "Read the required consultation details and Google Calendar booking link. Explains that live slots and final confirmation are handled on Google's booking page, not by this tool.",
    async execute() {
      return { ...getBookingOptions(), sourceUrl: sourceUrl("#consultation") };
    }
  },
  {
    name: "book_appointment",
    title: "Prepare a consultation with Ridgetech",
    description: "Prepare the visitor's consultation details in the page's review form when asked to book a meeting. Ask for missing required fields. The preferred time is not a verified slot. This tool neither sends the details nor reserves a meeting; the visitor must complete Google's booking page.",
    inputSchema: consultationSchema,
    annotations: { readOnlyHint: false },
    async execute(input) {
      return prepareConsultation(input);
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
        ...tool
      }, { signal: registration.signal });
    }
  } catch (error) {
    registration.abort();
    console.error("Ridgetech WebMCP registration failed.", error);
  }
}
