"""Removes duplicate listings (same company+title, or same apply link)."""


def remove_duplicates(items):
    seen_names, seen_links, unique = set(), set(), []
    for item in items:
        name = (item["company"].lower(), item["title"].lower())
        link = item.get("apply_url", "").lower().rstrip("/")
        if name in seen_names or (link and link in seen_links):
            continue
        seen_names.add(name)
        if link:
            seen_links.add(link)
        unique.append(item)
    return unique
