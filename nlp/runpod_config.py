"""
nlp/runpod_config.py

Single place to update RunPod URLs — TCP mapping changes if the pod restarts,
so keeping this in one file means only one edit per session instead of two.

URLs are read from .env file so they're never hardcoded in source code.
Update CLASSIFY_URL and SUMMARIZE_URL in .env after every pod restart.
"""

import os
from dotenv import load_dotenv

load_dotenv()

CLASSIFY_URL = os.getenv("CLASSIFY_URL")
SUMMARIZE_URL = os.getenv("SUMMARIZE_URL")