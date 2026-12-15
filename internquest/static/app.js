// The dashboard is a presentation layer for the existing profile, search and status APIs.
const $ = (id) => document.getElementById(id);
const form = $("form");
const resultsElement = $("results");
let results = [];
let hasSearched = false;
let isSearching = false;
let activeJobId = null;
let scrollFrame = null;

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

function safeUrl(value) {
  try {
    const url = new URL(String(value || ""));
    return ["http:", "https:"].includes(url.protocol) ? esc(url.href) : "";
  } catch {
    return "";
  }
}

function readStoredValue(key, fallback = "") {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function readSavedProfile() {
  try {
    const profile = JSON.parse(readStoredValue("profile", "{}"));
    return profile && typeof profile === "object" && !Array.isArray(profile) ? profile : {};
  } catch {
    return {};
  }
}

function profileData() {
  return Object.fromEntries(new FormData(form));
}

function storeProfile() {
  try {
    localStorage.setItem("profile", JSON.stringify(profileData()));
    return true;
  } catch {
    return false;
  }
}

function setProfileSummary(profile = profileData()) {
  const name = String(profile.name || "").trim();
  const school = String(profile.college || "").trim();
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  $("sidebar-avatar").textContent = initials || "IQ";
  $("sidebar-name").textContent = name || "Your profile";
  $("sidebar-school").textContent = school || "Add your details";

  const required = ["name", "college", "degree", "branch", "year", "grad_year", "skills"];
  const complete = required.every((key) => String(profile[key] || "").trim());
  $("profile-state").textContent = complete ? "PROFILE READY" : "NOT SET UP";
  $("profile-state").classList.toggle("is-complete", complete);

  const firstName = name.split(/\s+/)[0];
  if (firstName) {
    $("welcome-title").firstChild.nodeValue = "Welcome back, ";
    $("welcome-title").querySelector("span").textContent = `${firstName}.`;
  } else {
    $("welcome-title").firstChild.nodeValue = "Find your next ";
    $("welcome-title").querySelector("span").textContent = "opportunity.";
  }
}

function setSearching(searching) {
  isSearching = searching;
  $("go").disabled = searching;
  $("go").classList.toggle("is-loading", searching);
  $("go").querySelector("span").textContent = searching ? "Searching career pages…" : "Find internships";
  $("activity-progress").hidden = !searching;
  $("activity-state").classList.toggle("running", searching);
}

function setActivityState(label, state = "ready") {
  $("activity-label").textContent = label;
  $("activity-state").classList.remove("running", "complete", "error");
  if (state !== "ready") $("activity-state").classList.add(state);
}

function setMessage(message, kind = "error") {
  $("msg").textContent = message;
  $("msg").classList.toggle("message-note", kind === "note");
}

function getStatusCounts(items) {
  return items.reduce((counts, item) => {
    const status = ["OPEN", "CLOSED", "UNVERIFIED"].includes(item.status) ? item.status : "UNVERIFIED";
    counts[status] += 1;
    return counts;
  }, { OPEN: 0, CLOSED: 0, UNVERIFIED: 0 });
}

function updateDashboard() {
  const counts = getStatusCounts(results);
  const strong = results.filter((item) => Number(item.score) >= 80).length;
  const sourceCount = new Set(results.map((item) => {
    try { return new URL(item.source_url).hostname; } catch { return ""; }
  }).filter(Boolean)).size;
  const scoreGroups = [
    results.filter((item) => Number(item.score) >= 80).length,
    results.filter((item) => Number(item.score) >= 60 && Number(item.score) < 80).length,
    results.filter((item) => Number(item.score) < 60).length,
  ];
  const total = results.length;
  const asPercent = (amount) => total ? (amount / total) * 100 : 0;
  const openEnd = asPercent(counts.OPEN);
  const unverifiedEnd = openEnd + asPercent(counts.UNVERIFIED);

  $("stat-total").textContent = total;
  $("stat-open").textContent = counts.OPEN;
  $("stat-strong").textContent = strong;
  $("stat-sources").textContent = sourceCount;
  $("donut-total").textContent = total;
  $("legend-open").textContent = counts.OPEN;
  $("legend-unverified").textContent = counts.UNVERIFIED;
  $("legend-closed").textContent = counts.CLOSED;
  $("nav-result-count").textContent = total;
  $("status-chart").style.background = total
    ? `conic-gradient(var(--green) 0% ${openEnd}%, var(--amber) ${openEnd}% ${unverifiedEnd}%, var(--subtle) ${unverifiedEnd}% 100%)`
    : "conic-gradient(var(--line-strong) 0% 100%)";
  $("status-chart").setAttribute("aria-label", total
    ? `${counts.OPEN} confirmed open, ${counts.UNVERIFIED} unverified and ${counts.CLOSED} closed internships`
    : "No internship search results yet");

  const maxGroup = Math.max(...scoreGroups, 1);
  ["excellent", "good", "fair"].forEach((group, index) => {
    $(`count-${group}`).textContent = scoreGroups[index];
    $(`bar-${group}`).style.width = `${(scoreGroups[index] / maxGroup) * 100}%`;
  });

}

function getFilteredResults() {
  const query = $("f-search").value.trim().toLowerCase();
  const location = $("f-location").value.trim().toLowerCase();
  const minScore = Math.min(100, Math.max(0, Number($("f-score").value) || 0));
  const status = $("f-status").value;
  const shown = results.filter((item) => {
    const company = String(item.company || "").toLowerCase();
    const title = String(item.title || "").toLowerCase();
    const itemLocation = String(item.location || "").toLowerCase();
    const itemStatus = ["OPEN", "CLOSED", "UNVERIFIED"].includes(item.status) ? item.status : "UNVERIFIED";
    return (!query || company.includes(query) || title.includes(query))
      && (!location || itemLocation.includes(location))
      && Number(item.score) >= minScore
      && (!status || itemStatus === status);
  });
  const sort = $("f-sort").value;
  if (sort === "title") shown.sort((a, b) => String(a.title || "").localeCompare(String(b.title || "")));
  else if (sort === "company") shown.sort((a, b) => String(a.company || "").localeCompare(String(b.company || "")));
  else shown.sort((a, b) => Number(b.score) - Number(a.score));
  return shown;
}

function initials(company) {
  return String(company || "?").trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

function statusLabel(status) {
  return status === "OPEN" ? "Confirmed open" : status === "CLOSED" ? "Closed" : "Unverified";
}

function formatDeadline(deadline) {
  if (!deadline) return "";
  const date = new Date(`${deadline}T00:00:00`);
  if (Number.isNaN(date.getTime())) return String(deadline);
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(date);
}

function scoreDetails(item) {
  const breakdown = Array.isArray(item.breakdown) ? item.breakdown : [];
  const rows = breakdown.map((part) => {
    const got = Number(part.got) || 0;
    const max = Number(part.max) || 0;
    const percent = max > 0 ? Math.min(100, Math.max(0, (got / max) * 100)) : 0;
    return `<li><span><strong>${esc(part.name)}</strong> · ${esc(got)}/${esc(max)}</span><span class="detail-progress"><span style="width:${percent}%"></span></span><span>${esc(part.note)}</span></li>`;
  }).join("");
  return rows ? `<div><strong>Match breakdown</strong><ul>${rows}</ul></div>` : "";
}

function card(item) {
  const score = Math.max(0, Math.min(100, Number(item.score) || 0));
  const status = ["OPEN", "CLOSED", "UNVERIFIED"].includes(item.status) ? item.status : "UNVERIFIED";
  const apply = safeUrl(item.apply_url);
  const source = safeUrl(item.source_url);
  const deadline = formatDeadline(item.deadline);
  const location = String(item.location || "").trim();
  const workMode = String(item.work_mode || "").trim();
  const stipend = String(item.stipend || "").trim();
  const description = String(item.description || "").trim();
  const evidence = String(item.evidence_quote || "").trim();
  const sourceTag = String(item.source_tag || "").trim();
  const metadata = [
    location && `<span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>${esc(location)}</span>`,
    workMode && `<span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h18M12 3v18M5.6 5.6l12.8 12.8m0-12.8L5.6 18.4"/></svg>${esc(workMode)}</span>`,
    stipend && `<span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5v19m5-15h-7a3 3 0 0 0 0 6h4a3 3 0 0 1 0 6H6"/></svg>${esc(stipend)}</span>`,
    deadline && `<span><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="16" rx="2"/><path d="M7.5 3v4m9-4v4M3.5 10h17"/></svg>Deadline ${esc(deadline)}</span>`,
  ].filter(Boolean).join("");
  const actions = [
    apply && `<a class="card-action apply-action" href="${apply}" target="_blank" rel="noopener noreferrer">Apply now <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6m-10 4L20 4M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6"/></svg></a>`,
    source && `<a class="card-action" href="${source}" target="_blank" rel="noopener noreferrer">View listing <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6m-10 4L20 4M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6"/></svg></a>`,
  ].filter(Boolean).join("");
  const details = [
    scoreDetails(item),
    (evidence || item.open_quote || item.closed_quote || item.status_reason) && `<div><strong>Page evidence</strong>${evidence ? `<blockquote>${esc(evidence)}</blockquote>` : ""}${item.status_reason ? `<p>${esc(item.status_reason)}</p>` : ""}${item.open_quote ? `<blockquote>Open: ${esc(item.open_quote)}</blockquote>` : ""}${item.closed_quote ? `<blockquote>Closed: ${esc(item.closed_quote)}</blockquote>` : ""}</div>`,
  ].filter(Boolean).join("");

  return `<article class="opportunity-card">
    <div class="company-mark" aria-hidden="true">${esc(initials(item.company))}</div>
    <div class="opportunity-main">
      <h3>${esc(item.title || "Internship opportunity")}</h3>
      <div class="opportunity-company">${esc(item.company || "Company not listed")}${sourceTag ? ` <span class="source-badge">${esc(sourceTag)}</span>` : ""}</div>
      ${metadata ? `<div class="opportunity-meta">${metadata}</div>` : ""}
      ${description ? `<p class="opportunity-description">${esc(description)}</p>` : ""}
      ${actions ? `<div class="opportunity-actions">${actions}</div>` : ""}
      ${details ? `<details class="card-details"><summary>Why this match · Page evidence</summary><div class="card-details-content">${details}</div></details>` : ""}
    </div>
    <div class="opportunity-aside">
      <span class="match-score"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z"/></svg>${score}%</span>
      <span class="status-badge ${status.toLowerCase()}">${statusLabel(status)}</span>
    </div>
  </article>`;
}

function render() {
  const shown = getFilteredResults();
  const activeFilters = $("f-search").value.trim() || $("f-location").value.trim() || $("f-status").value || Number($("f-score").value) > 0;
  const caption = hasSearched
    ? `${results.length} ${results.length === 1 ? "opportunity" : "opportunities"} found${activeFilters ? ` · ${shown.length} match your filters` : ""}`
    : isSearching ? "Reading career pages for opportunities that match your profile." : "Run a search to see matched opportunities.";
  $("results-caption").textContent = caption;
  $("result-total").textContent = `${shown.length} ${shown.length === 1 ? "result" : "results"}`;
  document.querySelectorAll("[data-filter-status]").forEach((button) => {
    button.setAttribute("aria-pressed", String($("f-status").value === button.dataset.filterStatus));
  });
  document.querySelectorAll("[data-min-score]").forEach((button) => {
    button.setAttribute("aria-pressed", String(Number($("f-score").value) > 0 && $("f-score").value === button.dataset.minScore));
  });

  if (shown.length) {
    resultsElement.innerHTML = shown.map(card).join("");
  } else if (activeFilters && results.length) {
    resultsElement.innerHTML = '<div class="no-results"><strong>No opportunities match those filters</strong><span>Try a different search term or clear some filters.</span></div>';
  } else if (isSearching) {
    resultsElement.innerHTML = '<div class="empty-state surface"><span class="empty-icon"><span class="button-spinner" style="display:inline-block"></span></span><h3>Finding relevant internships…</h3><p>We’re reading career pages and checking application details. This can take a little while.</p></div>';
  } else if (hasSearched) {
    resultsElement.innerHTML = '<div class="empty-state surface"><span class="empty-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/></svg></span><h3>No opportunities found yet</h3><p>Try adding a preferred role, broadening your location, or choosing a different search strategy.</p><a class="text-link" href="#profile">Adjust your search <span aria-hidden="true">→</span></a></div>';
  } else {
    resultsElement.innerHTML = '<div class="empty-state surface"><span class="empty-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5M8 10.8h5.6"/></svg></span><h3>Your next opportunity starts here</h3><p>Complete your profile and run a search to find real internships matched to you.</p><a class="text-link" href="#profile">Set up your profile <span aria-hidden="true">→</span></a></div>';
  }
  updateDashboard();
}

function showJobStatus(status) {
  $("log").innerHTML = status.log?.length
    ? status.log.map((line) => `<li>${esc(line)}</li>`).join("")
    : '<li class="log-empty">Connecting to the search service…</li>';
  $("log").scrollTop = $("log").scrollHeight;

  const errors = Array.isArray(status.errors) ? status.errors : [];
  $("errbox").hidden = !errors.length;
  $("errors").innerHTML = errors.map((item) => `<li>${esc(item.url)}: ${esc(item.error)}</li>`).join("");
}

async function poll(jobId, retries = 0) {
  if (jobId !== activeJobId) return;
  try {
    const response = await fetch(`/api/status/${encodeURIComponent(jobId)}`);
    const status = await response.json();
    if (!response.ok) throw new Error(status.error || "Could not read search progress.");
    showJobStatus(status);
    if (!status.done) {
      window.setTimeout(() => poll(jobId), 2000);
      return;
    }

    results = Array.isArray(status.results) ? status.results : [];
    hasSearched = true;
    activeJobId = null;
    setSearching(false);
    setActivityState(status.errors?.length && !results.length ? "Search encountered an error" : "Search complete", status.errors?.length && !results.length ? "error" : "complete");
    render();
  } catch (error) {
    if (retries < 2) {
      setActivityState("Connection interrupted · retrying", "running");
      window.setTimeout(() => poll(jobId, retries + 1), 2000);
      return;
    }
    activeJobId = null;
    setSearching(false);
    setActivityState("Could not retrieve search status", "error");
    setMessage(error instanceof Error ? error.message : "Could not retrieve search status. Please try again.");
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  setMessage("");
  if (!form.reportValidity()) return;

  const data = profileData();
  const saved = storeProfile();
  setProfileSummary(data);
  $("errbox").hidden = true;
  results = [];
  hasSearched = false;
  showJobStatus({ log: [], errors: [] });
  setActivityState("Preparing your search", "running");
  setSearching(true);
  render();

  try {
    const response = await fetch("/api/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || "The search could not be started.");
    if (!body.job_id) throw new Error("The search service did not return a job ID.");
    if (!saved) setMessage("Your profile could not be saved in this browser, but the search is still running.", "note");
    activeJobId = body.job_id;
    await poll(activeJobId);
  } catch (error) {
    activeJobId = null;
    setSearching(false);
    setActivityState("Search could not start", "error");
    setMessage(error instanceof Error ? error.message : "Could not connect to the search service. Please try again.");
  }
});

for (const [key, value] of Object.entries(readSavedProfile())) {
  if (form.elements[key]) form.elements[key].value = value;
}
setProfileSummary();

form.addEventListener("input", () => {
  setProfileSummary();
  if (storeProfile()) setMessage("");
});
form.addEventListener("change", (event) => {
  if (event.target.name === "mode") {
    $("companies-field").querySelector(".field-hint").textContent = event.target.value === "discover"
      ? "Optional"
      : "Required for this search";
  }
});
if (form.elements.mode.value !== "discover") {
  $("companies-field").querySelector(".field-hint").textContent = "Required for this search";
}

["f-search", "f-location", "f-score"].forEach((id) => $(id).addEventListener("input", render));
["f-status", "f-sort"].forEach((id) => $(id).addEventListener("change", render));
$("clear-filters").addEventListener("click", () => {
  $("f-search").value = "";
  $("f-location").value = "";
  $("f-score").value = "0";
  $("f-status").value = "";
  $("f-sort").value = "score";
  render();
});

$("status-legend").addEventListener("click", (event) => {
  const button = event.target.closest("[data-filter-status]");
  if (!button) return;
  $("f-status").value = $("f-status").value === button.dataset.filterStatus ? "" : button.dataset.filterStatus;
  render();
  $("discover").scrollIntoView({ behavior: "smooth", block: "start" });
});
$("score-bars").addEventListener("click", (event) => {
  const button = event.target.closest("[data-min-score]");
  if (!button) return;
  $("f-score").value = $("f-score").value === button.dataset.minScore ? "0" : button.dataset.minScore;
  render();
  $("discover").scrollIntoView({ behavior: "smooth", block: "start" });
});

const sunIcon = '<svg class="theme-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.5"/><path d="M12 2.5v2m0 15v2m9.5-9.5h-2m-15 0h-2m16.2-6.7-1.4 1.4M6.7 17.3l-1.4 1.4m13.4 0-1.4-1.4M6.7 6.7 5.3 5.3"/></svg>';
const moonIcon = '<svg class="theme-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.2 15.1A8.5 8.5 0 0 1 8.9 3.8 8.5 8.5 0 1 0 20.2 15.1Z"/></svg>';

function setTheme(theme) {
  const value = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = value;
  $("theme-toggle").setAttribute("aria-label", `Switch to ${value === "dark" ? "light" : "dark"} theme`);
  $("theme-toggle").querySelector(".theme-icon").outerHTML = value === "dark" ? sunIcon : moonIcon;
  $("theme-label").textContent = value === "dark" ? "Light appearance" : "Dark appearance";
  try { localStorage.setItem("theme", value); } catch { /* Theme remains available for this visit. */ }
}

setTheme(readStoredValue("theme", "dark"));
$("theme-toggle").addEventListener("click", () => {
  setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
});

const sidebar = $("sidebar");
const menuToggle = $("menu-toggle");
const navOverlay = $("nav-overlay");

function closeMobileNav() {
  sidebar.classList.remove("is-open");
  navOverlay.classList.remove("is-visible");
  menuToggle.setAttribute("aria-expanded", "false");
  menuToggle.setAttribute("aria-label", "Open navigation");
}

menuToggle.addEventListener("click", () => {
  const open = !sidebar.classList.contains("is-open");
  sidebar.classList.toggle("is-open", open);
  navOverlay.classList.toggle("is-visible", open);
  menuToggle.setAttribute("aria-expanded", String(open));
  menuToggle.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
});
navOverlay.addEventListener("click", closeMobileNav);
document.querySelectorAll(".nav-link, .brand, .text-link, .welcome-row > a, .topbar-button").forEach((link) => {
  link.addEventListener("click", closeMobileNav);
});

function updateActiveNavigation() {
  if (scrollFrame !== null) return;
  scrollFrame = window.requestAnimationFrame(() => {
    scrollFrame = null;
    const sections = ["overview", "activity", "discover", "profile"]
      .map((id) => ({ id, element: $(id) }))
      .filter(({ element }) => element);
    const active = sections.reduce((current, section) => {
      return section.element.getBoundingClientRect().top <= 130 ? section.id : current;
    }, "overview");
    document.querySelectorAll("[data-nav]").forEach((link) => {
      const selected = link.dataset.nav === active;
      link.classList.toggle("active", selected);
      if (selected) $("breadcrumbs").querySelector("strong").textContent = link.querySelector("span").textContent;
    });
  });
}

window.addEventListener("scroll", updateActiveNavigation, { passive: true });
document.querySelectorAll("[data-nav]").forEach((link) => {
  link.addEventListener("click", () => {
    const label = link.querySelector("span").textContent;
    $("breadcrumbs").querySelector("strong").textContent = label;
  });
});

render();
