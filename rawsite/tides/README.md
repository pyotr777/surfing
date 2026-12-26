# Tide predictions

Unmodified JMA annual astronomical tide predictions for Choshi fishing port (CS),
Katsuura (ZF), and Mera (MR). Heights are centimetres above each station's local
tide-table datum, not global mean sea level and not measured water levels.
All times are JST. The display converts centimetres to metres.

Source: https://www.data.jma.go.jp/kaiyou/db/tide/suisan/index.php
Format: https://www.data.jma.go.jp/kaiyou/db/tide/suisan/readme.html
Original files: https://www.data.jma.go.jp/kaiyou/data/db/tide/suisan/txt/YEAR/STATION.txt
Terms: https://www.jma.go.jp/jma/kishou/info/coment.html

The site interpolates hourly values and published high/low-water points. The
nearest of these three reference stations is labelled explicitly in the UI.
Local beach conditions and weather-driven changes may differ from predictions.

Refresh current and next year with `python3 tools/update_tides.py`, or select
years with `--years 2022 2023 2024 2025 2026 2027`. Rebuild the site afterwards.
