// Sends a lead form to Splander Hub (POST /api/forms/<key>), which stores it as a lead of Splander Jobs.
// Hub refuses any field the form doesn't declare, so only the inputs named in `data-fields` are sent, plus the page,
// the referrer and the campaign tags that the script in Base.astro kept for the visit.

type Lead = Record<string, string>;

function campaignTags(): Lead {
  const tags: Lead = {};
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem("hub_campaign") || "{}");
    if (saved && typeof saved === "object") {
      for (const [key, value] of Object.entries(saved)) if (typeof value === "string") tags[key] = value;
    }
  } catch {
    // Storage is blocked or unreadable: the form still sends, without the tags.
  }
  return tags;
}

function wire(form: HTMLFormElement) {
  const status = form.querySelector<HTMLElement>("[data-status]")!;
  const button = form.querySelector<HTMLButtonElement>("button[type=submit]")!;
  const { endpoint = "", fields = "", success = "" } = form.dataset;
  // The same id when the visitor retries, so Hub stores the submission once.
  let submissionId = crypto.randomUUID();

  const say = (text: string, tone: "good" | "bad" | "quiet") => {
    status.textContent = text;
    status.className = `text-sm ${tone === "good" ? "text-green-800" : tone === "bad" ? "text-red-700" : "text-zinc-600"}`;
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const body: Lead = {
      submission_id: submissionId,
      page: location.href.slice(0, 2000),
      referrer: document.referrer.slice(0, 2000),
      ...campaignTags(),
    };
    for (const name of fields.split(" ")) {
      const input = form.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement;
      const value = input.value.trim();
      if (value) body[name] = value;
      else if (input.required) {
        // The browser accepts a field of spaces; Hub doesn't.
        say("Please fill in every required field.", "bad");
        input.focus();
        return;
      }
    }

    button.disabled = true;
    say("Sending…", "quiet");
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        form.reset();
        submissionId = crypto.randomUUID();
        say(success, "good");
      } else if (res.status === 400) {
        say("Please check your email address and try again.", "bad");
      } else {
        throw new Error(`Hub answered ${res.status}`);
      }
    } catch {
      say("That didn't go through. Please try again, or email dev@splander.com.", "bad");
    } finally {
      button.disabled = false;
    }
  });
}

document.querySelectorAll<HTMLFormElement>("form[data-hub-form]").forEach(wire);
