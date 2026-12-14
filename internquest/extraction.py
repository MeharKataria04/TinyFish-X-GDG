"""Tells the agent what to extract (goal + JSON schema) and cleans its answer."""
import config

_TEXT = {"type": "string"}
SCHEMA = {
    "type": "object",
    "properties": {"internships": {"type": "array", "items": {
        "type": "object",
        "properties": {k: _TEXT for k in [
            "title", "company", "location", "work_mode", "required_skills",
            "eligibility", "graduation_year_requirement", "deadline", "stipend",
            "apply_url", "source_url", "description", "evidence_quote",
            "open_quote", "closed_quote"]},
        "required": ["title", "company", "evidence_quote"]}}},
    "required": ["internships"],
}


def build_goal(url):
    return (
        f"You are on {url}. Find software/tech internship listings. Open each "
        f"individual listing (up to {config.MAX_LISTINGS_PER_PAGE}) and follow "
        "pagination if needed. Do not log in. For each, extract the fields. "
        "Leave a field empty if the page does not say it - never guess. "
        "deadline must be YYYY-MM-DD. required_skills is comma separated. "
        "evidence_quote: a short EXACT quote from the listing. open_quote: an "
        "exact quote showing applications are open (empty if none). closed_quote: "
        "an exact quote showing it is closed/expired (empty if none). "
        "apply_url is the official apply link; source_url is the listing page."
    )


def clean(raw, page_url):
    """Keep only listings with a title, company and evidence quote."""
    good = []
    for item in raw.get("internships", []):
        item = {k: str(v or "").strip() for k, v in item.items()}
        if not (item.get("title") and item.get("company") and item.get("evidence_quote")):
            continue
        item["source_url"] = item.get("source_url") or page_url
        good.append(item)
    return good
