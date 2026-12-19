import time
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from http.client import HTTPException
from typing import Tuple
from urllib.error import URLError
from urllib.request import Request, urlopen


TIME_SOURCES = (
    "https://www.google.com/generate_204",
    "https://www.cloudflare.com/",
    "https://www.microsoft.com/",
)
REQUEST_TIMEOUT_SECONDS = 8


def fetch_https_time() -> Tuple[datetime, float]:
    errors = []
    for url in TIME_SOURCES:
        try:
            request = Request(
                url,
                method="HEAD",
                headers={"User-Agent": "ISDLabAttendance/1.0"},
            )
            with urlopen(request, timeout=REQUEST_TIMEOUT_SECONDS) as response:
                received_monotonic = time.monotonic()
                date_header = response.headers.get("Date")
            if not date_header:
                raise ValueError("HTTPS response did not include a Date header")

            trusted_time = parsedate_to_datetime(date_header)
            if trusted_time.tzinfo is None:
                trusted_time = trusted_time.replace(tzinfo=timezone.utc)
            return trusted_time.astimezone(timezone.utc), received_monotonic
        except (HTTPException, OSError, URLError, ValueError) as error:
            errors.append(f"{url}: {error}")

    raise RuntimeError(
        "Could not obtain time from any HTTPS source: " + "; ".join(errors)
    )


def set_system_time(target_time: datetime) -> None:
    import subprocess

    timestamp = target_time.timestamp()
    subprocess.run(
        ["date", "-u", "--set", f"@{timestamp:.6f}"],
        check=True,
        capture_output=True,
        text=True,
        timeout=10,
    )
