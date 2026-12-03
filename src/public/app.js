const loginLink = document.querySelector("#login-link");
const heroLogin = document.querySelector("#hero-login");
const logoutButton = document.querySelector("#logout-button");
const accountLabel = document.querySelector("#account-label");
const verifyButton = document.querySelector("#verify-button");
const verifyState = document.querySelector("#verify-state");
const verifyMessage = document.querySelector("#verify-message");
const unlockForm = document.querySelector("#staff-unlock-form");
const embedForm = document.querySelector("#embed-form");
const staffMessage = document.querySelector("#staff-message");
const toast = document.querySelector("#toast");
let csrfToken = null;
let toastTimer;

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 3200);
}

function setMessage(element, message, isError = false) {
  element.textContent = message;
  element.classList.toggle("error", isError);
}

async function request(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
      ...(options.headers || {}),
    },
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Something went wrong.");
  return result;
}

function showSignedIn(user) {
  loginLink.classList.add("hidden");
  heroLogin.classList.add("hidden");
  logoutButton.classList.remove("hidden");
  accountLabel.textContent = `Connected as ${user.username}`;
  verifyButton.disabled = false;
  verifyState.classList.add("ready");
  verifyState.querySelector("span:last-child").textContent = "Discord account connected";
}

async function loadDashboard() {
  const response = await fetch("/api/me");
  const data = await response.json();
  csrfToken = data.csrfToken;
  if (data.user) showSignedIn(data.user);
  if (data.staffUnlocked) {
    unlockForm.classList.add("hidden");
    embedForm.classList.remove("hidden");
  }
}

verifyButton.addEventListener("click", async () => {
  verifyButton.disabled = true;
  setMessage(verifyMessage, "");
  try {
    const result = await request("/api/verify", { method: "POST" });
    verifyState.classList.remove("ready");
    verifyState.classList.add("verified");
    verifyState.querySelector("span:last-child").textContent = "Verified · member role granted";
    setMessage(verifyMessage, result.message);
    showToast("You’re verified. Welcome to the community!");
  } catch (error) {
    setMessage(verifyMessage, error.message, true);
    verifyButton.disabled = false;
  }
});

unlockForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setMessage(staffMessage, "");
  const code = new FormData(unlockForm).get("code");
  try {
    await request("/api/staff/unlock", { method: "POST", body: JSON.stringify({ code }) });
    unlockForm.reset();
    unlockForm.classList.add("hidden");
    embedForm.classList.remove("hidden");
    showToast("Staff panel unlocked for 30 minutes.");
  } catch (error) {
    setMessage(staffMessage, error.message, true);
  }
});

embedForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setMessage(staffMessage, "");
  const values = Object.fromEntries(new FormData(embedForm));
  try {
    const result = await request("/api/staff/embed", { method: "POST", body: JSON.stringify(values) });
    setMessage(staffMessage, result.message);
    showToast(result.message);
  } catch (error) {
    setMessage(staffMessage, error.message, true);
  }
});

document.querySelector("#staff-lock-button").addEventListener("click", async () => {
  try {
    await request("/api/staff/lock", { method: "POST" });
    embedForm.reset();
    embedForm.classList.add("hidden");
    unlockForm.classList.remove("hidden");
    showToast("Staff panel locked.");
  } catch (error) {
    setMessage(staffMessage, error.message, true);
  }
});

logoutButton.addEventListener("click", async () => {
  try {
    await request("/auth/logout", { method: "POST" });
    window.location.reload();
  } catch (error) {
    showToast(error.message);
  }
});

loadDashboard().catch((error) => showToast(error.message));
