"""The whole search: find pages -> agent reads them -> verify -> score -> rank."""
import threading, uuid
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlparse
import config, tinyfish_client as tf
from extraction import SCHEMA, build_goal, clean
from verification import get_status
from matching import score
from dedupe import remove_duplicates

JOBS = {}  # job_id -> {"log": [], "done": bool, "results": [], "errors": []}


def start(profile, mode):
    """Start a background thread so the browser can poll for progress."""
    job_id = uuid.uuid4().hex
    JOBS[job_id] = {"log": [], "done": False, "results": [], "errors": []}
    threading.Thread(target=_run, args=(job_id, profile, mode), daemon=True).start()
    return job_id


def _allowed(url):
    return url and not any(b in urlparse(url).netloc for b in config.BLOCKED_SITES)


def _find_pages(profile, mode, job):
    """Return a list of (url, source_tag). Target companies come first."""
    pages = []
    if mode in ("targets", "hybrid"):
        for company in profile["companies"][:config.MAX_COMPANIES]:
            try:
                hits = [h for h in tf.search(f"{company} official careers internships 2026") if _allowed(h["url"])]
                if hits:
                    pages.append((hits[0]["url"], "target company"))
                    job["log"].append(f"Found careers page for {company}.")
                else:
                    job["log"].append(f"No careers page found for {company}.")
            except Exception as e:
                job["errors"].append({"url": company, "error": str(e)})
    if mode in ("discover", "hybrid"):
        for role in profile["roles"][:2] or ["software engineering"]:
            where = profile["locations"][0] if profile["locations"] else ""
            try:
                for h in tf.search(f"{role} internship 2026 {where} apply careers"):
                    if _allowed(h["url"]) and all(h["url"] != p[0] for p in pages):
                        pages.append((h["url"], "search"))
            except Exception as e:
                job["errors"].append({"url": role, "error": str(e)})
    return pages[:config.MAX_PAGES]


def _read_page(url, tag, profile, job):
    """One agent run. Errors are saved, never raised, so other pages continue."""
    job["log"].append(f"Opening {url}")
    try:
        found = clean(tf.run_agent(build_goal(url), url, SCHEMA), url)
    except Exception as e:
        job["errors"].append({"url": url, "error": str(e)})
        return []
    for item in found:
        item["source_tag"] = tag
        item["status"], item["status_reason"] = get_status(item)
        item["score"], item["breakdown"], item["why"] = score(item, profile)
    job["log"].append(f"Read {len(found)} listing(s) from {url}")
    return found


def _run(job_id, profile, mode):
    job = JOBS[job_id]
    try:
        pages = _find_pages(profile, mode, job)
        job["log"].append(f"Reading {len(pages)} page(s)...")
        with ThreadPoolExecutor(max_workers=config.MAX_CONCURRENT_RUNS) as pool:
            batches = pool.map(lambda p: _read_page(p[0], p[1], profile, job), pages)
            items = [i for batch in batches for i in batch]
        items = remove_duplicates(sorted(items, key=lambda i: -i["score"]))
        try:  # check apply links in one batch; failure here is not fatal
            ok = tf.links_that_load([i.get("apply_url") for i in items])
            for i in items:
                i["apply_link_loads"] = i.get("apply_url") in ok
        except Exception as e:
            job["errors"].append({"url": "apply-link check", "error": str(e)})
        job["results"] = items
        job["log"].append("Done.")
    except Exception as e:
        job["errors"].append({"url": "search", "error": str(e)})
    job["done"] = True
