// The public site uses Google's hosted scheduler, not a direct booking API.
// Keep the review in memory and never put contact details in a URL or storage.
const fieldLabels = {
  full_name: "Full name",
  company: "Company",
  email: "Email address",
  phone: "Phone number",
  preferred_date: "Preferred date",
  preferred_time: "Preferred time",
  time_zone: "Time zone"
};

export const consultationSchema = {
  type: "object",
  properties: {
    full_name: { type: "string", minLength: 2, maxLength: 120, description: "The visitor's full name." },
    company: { type: "string", minLength: 1, maxLength: 160, description: "The visitor's company." },
    email: { type: "string", format: "email", maxLength: 254, description: "The visitor's email address." },
    phone: { type: "string", minLength: 8, maxLength: 32, description: "Phone number with country code, for example +1 303 555 0123." },
    preferred_date: { type: "string", format: "date", description: "Preferred future date, YYYY-MM-DD. A preference, not a verified available slot." },
    preferred_time: { type: "string", pattern: "^([01][0-9]|2[0-3]):[0-5][0-9]$", description: "Preferred local time on preferred_date, in 24-hour HH:mm format." },
    time_zone: { type: "string", maxLength: 100, description: "IANA time zone for the preferred date and time, for example America/Denver or Asia/Kolkata." }
  },
  required: Object.keys(fieldLabels),
  additionalProperties: false
};

function localDateTime(now, timeZone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(now).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function validateConsultation(input, now = new Date()) {
  const errors = {};
  const values = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { errors: { input: "Provide the consultation fields as an object." } };
  }
  if (Object.keys(input).some((key) => !Object.hasOwn(fieldLabels, key))) {
    errors.input = "Only the documented consultation fields are accepted.";
  }
  for (const [key, label] of Object.entries(fieldLabels)) {
    values[key] = typeof input[key] === "string" ? input[key].trim() : "";
    if (!values[key]) errors[key] = `${label} is required.`;
    const limits = consultationSchema.properties[key];
    if (values[key] && ((limits.minLength && values[key].length < limits.minLength)
      || (limits.maxLength && values[key].length > limits.maxLength))) {
      errors[key] = `${label} has an invalid length.`;
    }
  }
  if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
    errors.email = "Enter a valid email address.";
  }
  if (values.phone) {
    const normalized = values.phone.replace(/[ ()-]/g, "");
    if (!/^\+[1-9]\d{6,14}$/.test(normalized)) {
      errors.phone = "Include the country code, for example +1 303 555 0123.";
    } else values.phone = normalized;
  }
  if (values.preferred_date) {
    const date = new Date(`${values.preferred_date}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(values.preferred_date)
      || Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== values.preferred_date) {
      errors.preferred_date = "Enter a real date in YYYY-MM-DD format.";
    }
  }
  if (values.preferred_time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(values.preferred_time)) {
    errors.preferred_time = "Use 24-hour HH:mm format, for example 14:30.";
  }
  if (values.time_zone) {
    try {
      const nowInZone = localDateTime(now, values.time_zone);
      if (!errors.preferred_date && !errors.preferred_time && values.preferred_date && values.preferred_time
        && `${values.preferred_date}T${values.preferred_time}` <= nowInZone) {
        errors.preferred_date = "Choose a future date and time in the selected time zone.";
      }
    } catch {
      errors.time_zone = "Use an IANA time zone, for example America/Denver or Asia/Kolkata.";
    }
  }
  return Object.keys(errors).length ? { errors } : { values };
}

function bookingUrl() {
  try {
    const url = new URL(document.querySelector("#hero-schedule, #cta-schedule, #nav-schedule")?.href ?? "");
    if (url.protocol === "https:" && ["calendar.app.google", "calendar.google.com"].includes(url.hostname)) {
      return url.href;
    }
  } catch { /* Report an unavailable link rather than navigating somewhere unexpected. */ }
  return null;
}

export function getBookingOptions() {
  const url = bookingUrl();
  return {
    company: "Ridgetech",
    status: url ? "hosted_scheduler" : "unavailable",
    bookingUrl: url,
    requiredFields: Object.entries(fieldLabels).map(([name, label]) => ({ name, label })),
    directBookingSupported: false,
    liveSlotsAvailableInTool: false,
    nextStep: "Prepare the visitor's details with book_appointment, then select an available time and confirm on Google's booking page. Preferences do not reserve a slot."
  };
}

export function prepareConsultation(input) {
  const result = validateConsultation(input);
  if (result.errors) {
    return { status: "invalid_input", bookingConfirmed: false, errors: result.errors };
  }
  const url = bookingUrl();
  const form = document.getElementById("consultation-form");
  const details = document.getElementById("consultation-details");
  const summary = document.getElementById("consultation-summary");
  const review = document.getElementById("consultation-review");
  const continueLink = document.getElementById("consultation-continue");
  if (!url || !form || !details || !summary || !review || !continueLink) {
    return { status: "unavailable", bookingConfirmed: false, error: "The consultation review or Google booking link is unavailable." };
  }
  summary.replaceChildren();
  for (const [key, label] of Object.entries(fieldLabels)) {
    form.elements.namedItem(key).value = result.values[key];
    const term = document.createElement("dt");
    const definition = document.createElement("dd");
    term.textContent = label;
    definition.textContent = result.values[key];
    summary.append(term, definition);
  }
  continueLink.href = url;
  details.open = true;
  review.hidden = false;
  document.getElementById("consultation-status").textContent = "Your details are ready to review. No appointment has been booked and no details have been sent.";
  details.scrollIntoView?.({ block: "start" });
  return {
    company: "Ridgetech",
    status: "requires_scheduler_confirmation",
    bookingConfirmed: false,
    availabilityChecked: false,
    detailsSent: false,
    request: result.values,
    bookingUrl: url,
    reviewUrl: new URL("#consultation", window.location.href).href,
    nextStep: "Review the details on the page, then open Google Calendar, choose a live available slot, enter the requested details there and confirm. The preferred date and time have not been checked or reserved."
  };
}

const form = document.getElementById("consultation-form");
if (form) {
  form.elements.namedItem("time_zone").value = Intl.DateTimeFormat().resolvedOptions().timeZone;
  document.getElementById("consultation-prepare").disabled = false;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const result = prepareConsultation(Object.fromEntries(new FormData(form)));
    if (result.status === "invalid_input" || result.status === "unavailable") {
      document.getElementById("consultation-review").hidden = true;
      document.getElementById("consultation-status").textContent = result.errors
        ? Object.values(result.errors).join(" ") : result.error;
    }
  });
  form.addEventListener("input", () => {
    document.getElementById("consultation-review").hidden = true;
    document.getElementById("consultation-status").textContent = "Review the updated details before continuing to Google Calendar.";
  });
}
