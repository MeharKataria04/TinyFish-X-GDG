"""The ONLY file that talks to TinyFish (search, browser agent, fetch)."""
from tinyfish import TinyFish, RunStatus
import config


def _client():
    # The SDK reads TINYFISH_API_KEY from the environment (loaded from .env).
    return TinyFish()


def _get(obj, name, default=None):
    # SDK responses may be objects or dicts; this reads both the same way.
    if isinstance(obj, dict):
        return obj.get(name, default)
    return getattr(obj, name, default)


def search(query):
    """Return a list of {title, url, snippet} for a web search."""
    response = _client().search.query(query, location="US", language="en")
    items = []
    for r in _get(response, "results", []) or []:
        items.append({"title": _get(r, "title", ""), "url": _get(r, "url", ""),
                      "snippet": _get(r, "snippet", "")})
    return items


def run_agent(goal, url, schema):
    """Let the browser agent open `url`, follow the goal, return structured JSON."""
    result = _client().agent.run(goal=goal, url=url, output_schema=schema)
    # COMPLETED only means the run ended, so also check that data came back.
    if _get(result, "status") != RunStatus.COMPLETED:
        raise RuntimeError(str(_get(result, "error", "agent run did not complete")))
    data = _get(result, "result")
    if not isinstance(data, dict):
        raise RuntimeError("agent returned no structured data")
    return data


def links_that_load(urls):
    """Return the set of URLs that fetched without an error."""
    urls = [u for u in urls if u][:10]
    if not urls:
        return set()
    response = _client().fetch.get_contents(urls=urls)
    return {_get(r, "url") for r in (_get(response, "results", []) or [])}
