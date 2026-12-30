# /// script
# requires-python = ">=3.12"
# dependencies = ["beautifulsoup4==4.15.0", "requests==2.34.2"]
# ///
"""Read Placer County's public Building index by parcel and by street number.

Run uv run scripts/permits.py. Review the local index before changing the snapshot.
No page HTML, contact fields, project names or unredacted scope text are retained.
"""

import hashlib
import json
import re
from pathlib import Path
from urllib.parse import urljoin, urlsplit

import requests
from bs4 import BeautifulSoup

URL = "https://aca-prod.accela.com/PLACERCO/Cap/CapHome.aspx?module=Building&TabName=Building"
P = "ctl00$PlaceHolderMain$generalSearchForm$"


def submit(session, page, event, inputs):
    form = page.find("form")
    url = urljoin(URL, form["action"])
    assert urlsplit(url).netloc == urlsplit(URL).netloc
    data = {}
    for el in form.select("input[name],select[name],textarea[name]"):
        kind = el.get("type")
        if kind in ("image", "button", "submit") or (
            kind in ("checkbox", "radio") and "checked" not in el.attrs
        ):
            continue
        option = (
            (el.find("option", selected=True) or el.find("option"))
            if el.name == "select"
            else el
        )
        if option:
            data[el["name"]] = option.get("value", "")
    data.update(inputs)
    r = session.post(
        url,
        data=dict(data, __EVENTTARGET=event, __EVENTARGUMENT=""),
        headers={"Referer": URL},
        timeout=40,
    )
    r.raise_for_status()
    return BeautifulSoup(r.content, "html.parser")


def search(query):
    with requests.Session() as session:
        response = session.get(URL, timeout=40)
        response.raise_for_status()
        page = BeautifulSoup(response.content, "html.parser")
        inputs = {P + "txtGSParcelNo": query}
        if " " in query:
            number, name = query.split(" ", 1)
            inputs = {
                P + "txtGSNumber$ChildControl0": number,
                P + "txtGSStreetName": name,
            }
        event = "ctl00$PlaceHolderMain$btnNewSearch"
        results = {}
        for number in range(1, 11):
            page = submit(session, page, event, inputs)
            found = 0
            for a in page.select('a[href*="CapDetail.aspx"]'):
                row = a.find_parent("tr")
                if not row:
                    continue
                cells = [
                    c.get_text(" ", strip=True)
                    for c in row.find_all("td", recursive=False)
                ]
                assert len(cells) >= 7 and re.fullmatch(r"\d\d/\d\d/\d{4}", cells[1])
                record = cells[2]
                assert record not in results and record == a.get_text(strip=True)
                address = cells[5].split(",")[0]
                assert re.fullmatch(r"\d+ [A-Z0-9 ]+", address)
                assert "OLYMPIC VALLEY" in cells[5]
                results[record] = {
                    "indexDate": None if cells[1] == "01/01/1900" else cells[1],
                    "address": address,
                    "status": cells[6],
                    "link": urljoin(URL, a["href"].split("&IsTo")[0]),
                }
                found += 1
            if not found:
                raise ValueError("No visible permit rows. Review public search form.")
            more = next(
                (
                    a
                    for a in page.select('a[href*="gdvPermitList"]')
                    if a.get_text(strip=True) == str(number + 1)
                ),
                None,
            )
            if not more:
                return results
            event = re.search(r"__doPostBack\('([^']+)'", more["href"])[1]
        raise RuntimeError("Unexpected page count")


if __name__ == "__main__":
    index = {"portal": URL, "queries": {}, "records": {}}
    for query in [
        "096-630-017-000",
        "155 PAINTED ROCK",
        "096-230-036-000",
        "3041 RIVER",
    ]:
        rows = search(query)
        print(query, len(rows), flush=True)
        index["queries"][query] = list(rows)
        for key, item in rows.items():
            assert index["records"].setdefault(key, item) == item
    out = Path("work/permit-index.json")
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(index, indent=2) + "\n")
    print(out, hashlib.sha256(out.read_bytes()).hexdigest())
    ref = Path("surveys/permit-index.json")
    if ref.exists() and ref.read_bytes() != out.read_bytes():
        raise SystemExit("Review the live index against surveys/permit-index.json")
