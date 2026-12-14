"""Decides OPEN / CLOSED / UNVERIFIED with plain rules (no AI)."""
from datetime import date


def get_status(item, today=None):
    """Return (status, reason). A page merely existing never means OPEN."""
    today = today or date.today()
    deadline = None
    try:
        deadline = date.fromisoformat(item.get("deadline", ""))
    except ValueError:
        pass
    if item.get("closed_quote"):
        return "CLOSED", "Page says: " + item["closed_quote"]
    if deadline and deadline < today:
        return "CLOSED", f"Deadline {deadline} has passed."
    if deadline:  # deadline is today or later
        return "OPEN", f"Deadline {deadline} is still ahead."
    if item.get("open_quote"):
        return "OPEN", "Page says: " + item["open_quote"]
    return "UNVERIFIED", "No deadline or open/closed statement found on the page."
