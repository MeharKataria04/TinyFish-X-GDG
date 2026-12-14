// Frontend: sends the profile, polls progress, draws result cards.
const $ = (id) => document.getElementById(id);
let results = [];

// Escape text before it goes into HTML so a page can't inject code.
function esc(t) {
  return String(t ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
// Only allow http(s) links in buttons.
function safeUrl(u) { return /^https?:\/\//i.test(u || "") ? esc(u) : ""; }

// Remember the profile in this browser only.
const saved = JSON.parse(localStorage.getItem("profile") || "{}");
for (const [k, v] of Object.entries(saved)) if ($("form").elements[k]) $("form").elements[k].value = v;

$("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData($("form")));
  localStorage.setItem("profile", JSON.stringify(data));
  $("msg").textContent = ""; $("go").disabled = true;
  const res = await fetch("/api/search", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(data)});
  const body = await res.json();
  if (!res.ok) { $("msg").textContent = body.error; $("go").disabled = false; return; }
  poll(body.job_id);
});

async function poll(id) {
  const s = await (await fetch("/api/status/" + id)).json();
  $("log").innerHTML = s.log.map((l) => `<li>${esc(l)}</li>`).join("") || "<li>Starting...</li>";
  if (!s.done) return setTimeout(() => poll(id), 2000);
  results = s.results; $("go").disabled = false;
  $("errbox").hidden = !s.errors.length;
  $("errors").innerHTML = s.errors.map((x) => `<li>${esc(x.url)}: ${esc(x.error)}</li>`).join("");
  render();
}

function render() {
  const c = $("f-company").value.toLowerCase(), l = $("f-location").value.toLowerCase();
  const min = +$("f-score").value || 0, st = $("f-status").value;
  const shown = results.filter((i) => i.company.toLowerCase().includes(c) && (i.location || "").toLowerCase().includes(l) && i.score >= min && (!st || i.status === st));
  $("results").innerHTML = shown.length ? shown.map(card).join("") : '<div class="panel">No relevant internships found. Try broader roles or locations, or another search mode.</div>';
}

function card(i) {
  const rows = i.breakdown.map((b) => `<li>${esc(b.name)}: ${b.got}/${b.max} - ${esc(b.note)}</li>`).join("");
  const apply = safeUrl(i.apply_url), src = safeUrl(i.source_url);
  return `<article class="panel card"><div class="ring" style="--s:${+i.score}"><b>${+i.score}</b></div><div>
    <h3>${esc(i.title)}</h3><div class="meta">${esc(i.company)} ${i.location ? "- " + esc(i.location) : ""} ${i.stipend ? "- " + esc(i.stipend) : ""}</div>
    <p><span class="tag ${esc(i.status)}">${esc(i.status)}</span><span class="tag src">${esc(i.source_tag)}</span>${esc(i.status_reason)}</p>
    <p>${esc(i.why)}</p>
    <details><summary>Score breakdown</summary><ul>${rows}</ul></details>
    <details><summary>Source evidence</summary><blockquote>${esc(i.evidence_quote)}</blockquote>${i.open_quote ? `<blockquote>Open: ${esc(i.open_quote)}</blockquote>` : ""}${i.closed_quote ? `<blockquote>Closed: ${esc(i.closed_quote)}</blockquote>` : ""}</details>
    <div class="actions">${apply ? `<a class="apply" href="${apply}" target="_blank" rel="noopener">Apply Now</a>` : ""}${src ? `<a href="${src}" target="_blank" rel="noopener">View source page</a>` : ""}</div></div></article>`;
}
["f-company", "f-location", "f-score", "f-status"].forEach((id) => $(id).addEventListener("input", render));
