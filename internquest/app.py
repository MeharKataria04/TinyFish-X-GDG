"""Flask server: serves the page and two small JSON endpoints."""
from flask import Flask, jsonify, request
import config, pipeline

app = Flask(__name__, static_folder="static", static_url_path="")


def _list(text):
    return [x.strip() for x in str(text or "").split(",") if x.strip()]


def validate(d):
    """Return (profile, error). Checks inputs before we spend any credits."""
    p = {k: str(d.get(k, "")).strip() for k in ["name", "college", "degree", "branch", "work_mode"]}
    p.update(skills=_list(d.get("skills")), roles=_list(d.get("roles")),
             locations=_list(d.get("locations")), companies=_list(d.get("companies")))
    try:
        p["year"], p["grad_year"] = int(d.get("year")), int(d.get("grad_year"))
    except (TypeError, ValueError):
        return None, "Year of study and graduation year must be numbers."
    if not all([p["name"], p["college"], p["degree"], p["branch"]]) or not p["skills"]:
        return None, "Fill in name, college, degree, branch and at least one skill."
    if not 2024 <= p["grad_year"] <= 2035:
        return None, "Graduation year looks wrong."
    return p, None


@app.post("/api/search")
def search():
    if not config.API_KEY:
        return jsonify(error="Add TINYFISH_API_KEY to your .env file first."), 400
    data = request.get_json(force=True)
    profile, error = validate(data)
    mode = data.get("mode", "discover")
    if mode in ("targets", "hybrid") and profile and not profile["companies"]:
        error = "Add at least one target company for this mode."
    if error:
        return jsonify(error=error), 400
    return jsonify(job_id=pipeline.start(profile, mode))


@app.get("/api/status/<job_id>")
def status(job_id):
    return jsonify(pipeline.JOBS.get(job_id) or {"done": True, "log": [], "results": [], "errors": []})


@app.get("/")
def home():
    return app.send_static_file("index.html")


if __name__ == "__main__":
    app.run(debug=False, port=5000)
