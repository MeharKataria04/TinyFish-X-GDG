"""Match score 0-100 using plain arithmetic. Unknown = half points (neutral)."""
WEIGHTS = {"Skills": 40, "Role": 20, "Degree/branch": 15,
           "Graduation year": 15, "Location": 5, "Work mode": 5}


def _words(text):
    return [w.strip().lower() for w in text.split(",") if w.strip()]


def score(item, profile):
    """Return (total, breakdown, why_text). breakdown = list of dicts."""
    pts = {}
    notes = {}
    # Skills: share of the listing's skills the student has.
    need = _words(item.get("required_skills", ""))
    have = [s.lower() for s in profile["skills"]]
    if need:
        hit = [n for n in need if any(h in n or n in h for h in have)]
        pts["Skills"] = WEIGHTS["Skills"] * len(hit) / len(need)
        notes["Skills"] = f"You have {len(hit)} of {len(need)} listed skills."
    # Role: any preferred role word appears in the title.
    title = item["title"].lower()
    if profile["roles"]:
        ok = any(r.lower() in title for r in profile["roles"])
        pts["Role"] = WEIGHTS["Role"] if ok else 0
        notes["Role"] = "Title fits a preferred role." if ok else "Title is not a preferred role."
    # Degree/branch: eligibility text mentions them (or says any).
    elig = item.get("eligibility", "").lower()
    if elig:
        ok = (profile["branch"].lower() in elig or profile["degree"].lower() in elig
              or "any" in elig)
        pts["Degree/branch"] = WEIGHTS["Degree/branch"] if ok else 0
        notes["Degree/branch"] = "Eligibility fits your degree." if ok else "Eligibility does not mention your degree/branch."
    # Graduation year.
    gy = item.get("graduation_year_requirement", "")
    if gy:
        ok = str(profile["grad_year"]) in gy
        pts["Graduation year"] = WEIGHTS["Graduation year"] if ok else 0
        notes["Graduation year"] = "Your graduation year is accepted." if ok else f"Asks for: {gy}."
    # Location.
    loc = item.get("location", "").lower()
    if loc and profile["locations"]:
        ok = "remote" in loc or any(p.lower() in loc for p in profile["locations"])
        pts["Location"] = WEIGHTS["Location"] if ok else 0
        notes["Location"] = "Location fits." if ok else f"Location is {item['location']}."
    # Work mode.
    mode = item.get("work_mode", "").lower()
    if mode:
        ok = profile["work_mode"].lower() in mode
        pts["Work mode"] = WEIGHTS["Work mode"] if ok else 0
        notes["Work mode"] = "Work mode fits." if ok else f"Work mode is {item['work_mode']}."
    breakdown, total = [], 0
    for name, most in WEIGHTS.items():
        got = pts.get(name, most / 2)  # not stated -> neutral half points
        notes.setdefault(name, "Not stated on the page (neutral).")
        total += got
        breakdown.append({"name": name, "got": round(got, 1), "max": most, "note": notes[name]})
    good = [b["note"] for b in breakdown if b["got"] >= b["max"] * 0.99 and "Not stated" not in b["note"]]
    bad = [b["note"] for b in breakdown if b["got"] == 0]
    why = "Why it matches: " + (" ".join(good) or "nothing confirmed yet.")
    if bad:
        why += " Why not: " + " ".join(bad)
    return round(total), breakdown, why
