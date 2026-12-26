#!/usr/bin/env python3
"""Download JMA tide tables without changing their local tide-table datums.

Run annually when the next year's predictions are published, then rebuild and
publish the static site. Existing annual tables keep historical pages available
without CORS, runtime credentials, a proxy, or a tide service subscription.
"""

import argparse
import calendar
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.request import urlopen

STATIONS = ("CS", "ZF", "MR")  # Choshi fishing port, Katsuura, Mera
BASE = "https://www.data.jma.go.jp/kaiyou/data/db/tide/suisan/txt"


def validate(text, year, station):
    days = set()
    for line in text.splitlines():
        if len(line) != 136 or line[78:80] != station:
            raise ValueError(f"Unexpected row in {year}/{station}")
        if int(line[72:74]) != year % 100:
            raise ValueError("Unexpected year")
        current = date(year, int(line[74:76]), int(line[76:78]))
        if current in days:
            raise ValueError("Duplicate date")
        days.add(current)
        for offset in range(0, 72, 3):
            if not -500 <= int(line[offset:offset + 3]) <= 500:
                raise ValueError("Missing or unexpected hourly tide height")
        for offset in range(80, 136, 7):
            h, m, cm = int(line[offset:offset + 2]), int(line[offset + 2:offset + 4]), int(line[offset + 4:offset + 7])
            if (h, m, cm) != (99, 99, 999) and not (0 <= h < 24 and 0 <= m < 60 and -500 <= cm <= 500):
                raise ValueError("Unexpected high/low water entry")
    expected = {date(year, 1, 1) + timedelta(days=i) for i in range(366 if calendar.isleap(year) else 365)}
    if days != expected:
        raise ValueError(f"Incomplete annual table: {len(days)} days")


def main():
    current_year = datetime.now(timezone(timedelta(hours=9))).year
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--years", nargs="+", type=int, default=[current_year, current_year + 1])
    parser.add_argument("--output", type=Path, default=Path(__file__).resolve().parents[1] / "rawsite" / "tides")
    args = parser.parse_args()

    def download(pair):
        year, station = pair
        with urlopen(f"{BASE}/{year}/{station}.txt", timeout=30) as response:
            text = response.read().decode("ascii")
        validate(text, year, station)
        target = args.output / str(year) / f"{station}.txt"
        target.parent.mkdir(parents=True, exist_ok=True)
        temporary = target.with_suffix(".tmp")
        temporary.write_text(text, encoding="ascii")
        temporary.replace(target)
        return f"{year}/{station}: complete annual table"

    with ThreadPoolExecutor(max_workers=3) as pool:
        for result in pool.map(download, [(year, station) for year in args.years for station in STATIONS]):
            print(result)


if __name__ == "__main__":
    main()
