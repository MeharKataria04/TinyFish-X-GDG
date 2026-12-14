"""Settings in one place. Lower the limits to spend fewer TinyFish credits."""
import os
from dotenv import load_dotenv

load_dotenv()  # reads the .env file so the key never appears in code
API_KEY = os.getenv("TINYFISH_API_KEY", "")

MAX_COMPANIES = 5            # target companies searched per run
MAX_PAGES = 6                # career pages/portals opened per run
MAX_LISTINGS_PER_PAGE = 5    # internships the agent opens on one page
MAX_CONCURRENT_RUNS = 3      # agent runs at the same time
# These sites need a login, so we never visit them.
BLOCKED_SITES = ["linkedin.com", "glassdoor.com", "indeed.com", "facebook.com"]
