# InternQuest

A student-built agent that uses TinyFish to read real career pages, then ranks internships by how well they fit your profile and whether they are really open.

## Setup
1. Python 3.11+. Then: `pip install -r requirements.txt`
2. Get a key at https://agent.tinyfish.ai/api-keys
3. Copy `.env.example` to `.env` and paste the key after `TINYFISH_API_KEY=` (this is the ONLY place the key goes; the browser never sees it).
4. Run `python app.py` and open http://localhost:5000
5. Tests: `python -m unittest discover -s tests`

## Flow
```
Form -> app.py (validate) -> pipeline.py (background thread)
  -> tinyfish search -> career/portal URLs (login sites skipped)
  -> tinyfish agent reads each page in parallel (extraction.py)
  -> verification.py (OPEN/CLOSED/UNVERIFIED) -> matching.py (0-100)
  -> dedupe.py -> fetch checks apply links -> browser polls and shows cards
```

## Files
- `config.py` - limits (companies, pages, listings, concurrency) and the API key.
- `tinyfish_client.py` - the only file that calls TinyFish.
- `extraction.py` - agent goal, JSON schema, cleaning of the answer.
- `verification.py` - open/closed rules in plain code.
- `matching.py` - score arithmetic and breakdown.
- `dedupe.py` - removes duplicate listings.
- `pipeline.py` - runs the search in a background thread.
- `app.py` - Flask routes and input validation.
- `static/` - the responsive internship dashboard (HTML, CSS, JS), including profile preferences, search progress, match insights, filters, and a saved theme preference.
- `tests/test_logic.py` - tests for status, scoring and dedupe.

## Questions a teacher might ask
- **Why not let the AI decide if a job is open?** AI can misread; plain rules with a quoted reason are easy to check.
- **Why a background thread?** An agent run takes up to a minute; the page polls so it never freezes.
- **What if a site fails?** Errors are collected per page and shown; the other pages continue.
- **Why half points for unknown?** Missing info should not punish or reward a listing.
- **How are credits controlled?** The limits in `config.py`.
