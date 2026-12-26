const modelContext = document.modelContext ?? navigator.modelContext;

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
        ...tool
      }, { signal: registration.signal });
    }
  } catch (error) {
    registration.abort();
    console.error("Ridgetech WebMCP registration failed.", error);
  }
}
