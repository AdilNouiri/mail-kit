const form = document.getElementById("rescan-form");
const button = document.getElementById("rescan");
const status = document.getElementById("rescan-status");

function fail(message) {
  if (status) {
    status.textContent = message;
    status.classList.remove("hidden");
  }
  if (button) button.disabled = false;
}

if (form && button) {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    button.disabled = true;
    status?.classList.add("hidden");
    try {
      const response = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!response.ok) {
        let message = `Rescan failed (${response.status}).`;
        try {
          const body = await response.json();
          if (body?.error?.message) message = body.error.message;
        } catch {}
        fail(message);
        return;
      }
      location.reload();
    } catch {
      fail("Rescan failed: the studio did not answer.");
    }
  });
}
