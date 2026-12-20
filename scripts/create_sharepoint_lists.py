"""Create and validate the Assessment Hub SharePoint lists.

Usage (from the project root):
    python scripts/create_sharepoint_lists.py --dry-run   # show the plan, change nothing
    python scripts/create_sharepoint_lists.py             # create what is missing, then validate
    python scripts/create_sharepoint_lists.py --verify    # validate only, change nothing

Safe to run repeatedly. Existing lists, columns and items are never deleted or
altered; differences from the schema are reported instead.

Exit codes: 0 = success, 1 = validation found problems,
            2 = configuration error, 3 = sign-in, permission or API error.
"""

from __future__ import annotations

import argparse
import logging
import sys
import time
from datetime import datetime
from pathlib import Path

import msal
import requests

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from config.settings import LISTS, LOG_DIR, ConfigError, Settings, load_settings  # noqa: E402

GRAPH = "https://graph.microsoft.com/v1.0"
MAX_TRIES = 5
TYPE_KEYS = (
    "text", "choice", "number", "boolean", "dateTime", "currency", "calculated",
    "lookup", "personOrGroup", "hyperlinkOrPicture", "term", "thumbnail",
)

PERMISSION_HELP = (
    "In Entra admin center > App registrations > your app > API permissions, add the Microsoft Graph "
    "APPLICATION permission Sites.Manage.All, then select 'Grant admin consent'. "
    "If the app uses Sites.Selected instead, it needs the 'manage' or 'fullcontrol' role on this site."
)
AUTH_HELP = {
    "AADSTS7000215": "The client secret is wrong. Copy the secret's Value (not its Secret ID) into CLIENT_SECRET.",
    "AADSTS7000222": "The client secret has expired. Create a new one and update CLIENT_SECRET.",
    "AADSTS700016": "No app with this CLIENT_ID exists in the tenant. Check CLIENT_ID and TENANT_ID.",
    "AADSTS90002": "The tenant was not found. Check TENANT_ID.",
}

log = logging.getLogger("provision")


class ProvisioningError(Exception):
    """A sign-in, permission or API failure, with guidance for fixing it."""


def setup_logging() -> Path:
    LOG_DIR.mkdir(exist_ok=True)
    path = LOG_DIR / f"provision_{datetime.now():%Y%m%d_%H%M%S}.log"
    log.setLevel(logging.INFO)
    file_handler = logging.FileHandler(path, encoding="utf-8")
    file_handler.setFormatter(logging.Formatter("%(asctime)s  %(levelname)-7s  %(message)s"))
    console = logging.StreamHandler(sys.stdout)
    console.setFormatter(logging.Formatter("%(levelname)-7s  %(message)s"))
    log.addHandler(file_handler)
    log.addHandler(console)
    return path


def get_token(settings: Settings) -> str:
    try:
        app = msal.ConfidentialClientApplication(
            settings.client_id,
            authority=f"https://login.microsoftonline.com/{settings.tenant_id}",
            client_credential=settings.client_secret,
        )
        result = app.acquire_token_for_client(scopes=["https://graph.microsoft.com/.default"])
    except ValueError as exc:  # MSAL raises this when the tenant cannot be resolved
        raise ProvisioningError(f"Sign-in failed: {exc}\nHow to fix: check TENANT_ID.") from exc
    except requests.RequestException as exc:
        raise ProvisioningError(f"Could not reach Microsoft sign-in: {exc}") from exc

    if "access_token" in result:
        return result["access_token"]

    detail = result.get("error_description") or result.get("error") or "unknown error"
    fix = next(
        (text for code, text in AUTH_HELP.items() if f"{code}:" in detail),
        "Check TENANT_ID, CLIENT_ID and CLIENT_SECRET.",
    )
    raise ProvisioningError(f"Sign-in failed: {detail.splitlines()[0]}\nHow to fix: {fix}")


class GraphClient:
    def __init__(self, token: str):
        self.session = requests.Session()
        self.session.headers["Authorization"] = f"Bearer {token}"

    def request(self, method: str, path: str, body: dict | None = None) -> dict:
        url = path if path.startswith("https://") else GRAPH + path
        for attempt in range(1, MAX_TRIES + 1):
            try:
                response = self.session.request(method, url, json=body, timeout=60)
            except requests.RequestException as exc:
                # A write may have reached the server, so only reads are repeated here.
                if method == "GET" and attempt < MAX_TRIES:
                    time.sleep(2**attempt)
                    continue
                raise ProvisioningError(
                    f"{method} {path} failed: {exc}\nHow to fix: check the network, then run the script again."
                ) from exc

            if response.status_code in (429, 503) and attempt < MAX_TRIES:
                retry_after = response.headers.get("Retry-After", "")
                delay = int(retry_after) if retry_after.isdigit() else 2**attempt
                log.warning("Microsoft Graph is throttling requests; retrying in %s s.", delay)
                time.sleep(delay)
                continue
            break

        if response.ok:
            return response.json() if response.content else {}

        try:
            error = response.json().get("error", {})
            detail = f"{error.get('code')}: {error.get('message')}"
        except (ValueError, AttributeError):
            detail = response.reason
        message = f"{method} {path} returned HTTP {response.status_code} ({detail})"
        if response.status_code in (401, 403):
            message += f"\nHow to fix: {PERMISSION_HELP}"
        elif response.status_code == 404:
            message += "\nHow to fix: check SHAREPOINT_SITE_URL and that the site still exists."
        raise ProvisioningError(message)

    def get_all(self, path: str) -> list[dict]:
        items, url = [], path
        while url:
            page = self.request("GET", url)
            items += page.get("value", [])
            url = page.get("@odata.nextLink")
        return items


def find_lists(graph: GraphClient, site_id: str) -> dict[str, dict]:
    """Return the existing target lists, keyed by schema name."""
    existing = graph.get_all(f"/sites/{site_id}/lists?$select=id,name,displayName,webUrl,list")
    found = {}
    for title in LISTS:
        for item in existing:
            if title.casefold() in (item.get("displayName", "").casefold(), item.get("name", "").casefold()):
                template = item.get("list", {}).get("template", "genericList")
                if template != "genericList":
                    raise ProvisioningError(
                        f"'{title}' already exists but is a {template}, not a list.\n"
                        "How to fix: rename that item in SharePoint, then run the script again."
                    )
                found[title] = item
                break
    return found


def find_column(columns: list[dict], name: str) -> dict | None:
    """Match on internal name first, then display name, so a manual column is not duplicated."""
    for key in ("name", "displayName"):
        for column in columns:
            if column.get(key, "").casefold() == name.casefold():
                return column
    return None


def create_list(graph: GraphClient, site_id: str, title: str) -> dict:
    created = graph.request("POST", f"/sites/{site_id}/lists", {
        "displayName": title,
        "description": LISTS[title]["description"],
        "list": {"template": "genericList"},
    })
    log.info("[%s] list created", title)

    # Every list has a built-in Title column that is required by default. The
    # schema has its own keys, so make Title optional on lists created here.
    columns_path = f"/sites/{site_id}/lists/{created['id']}/columns"
    try:
        title_column = find_column(graph.get_all(columns_path), "Title")
        if title_column and title_column.get("required"):
            graph.request("PATCH", f"{columns_path}/{title_column['id']}", {"required": False})
    except ProvisioningError as exc:
        log.warning("[%s] Title is still required, so the app must fill it in. %s", title, exc)
    return created


def provision(graph: GraphClient, site_id: str, dry_run: bool) -> tuple[int, int]:
    """Create missing lists and columns. Returns (lists, columns) created or planned."""
    verb = "would be created" if dry_run else "created"
    existing = find_lists(graph, site_id)
    lists_added = columns_added = 0

    for title, spec in LISTS.items():
        target = existing.get(title)
        if target:
            log.info("[%s] list already exists", title)
        else:
            lists_added += 1
            if dry_run:
                log.info("[%s] list would be created", title)
            else:
                target = create_list(graph, site_id, title)

        columns = graph.get_all(f"/sites/{site_id}/lists/{target['id']}/columns") if target else []
        for column in spec["columns"]:
            if find_column(columns, column["name"]):
                log.info("  already exists: %s", column["name"])
                continue
            if not dry_run:
                graph.request("POST", f"/sites/{site_id}/lists/{target['id']}/columns", column)
            columns_added += 1
            log.info("  %s: %s", verb, describe_column(column))

    return lists_added, columns_added


def column_type(column: dict) -> str:
    kind = next((key for key in TYPE_KEYS if key in column), "unknown")
    if kind == "text" and column["text"].get("allowMultipleLines"):
        return "multi-line text"
    return kind


def describe_column(column: dict) -> str:
    """One aligned line with the column's name, type and settings."""
    settings = [
        label
        for key, label in (("required", "required"), ("enforceUniqueValues", "unique"), ("indexed", "indexed"))
        if column[key]
    ]
    if "defaultValue" in column:
        value = column["defaultValue"]["value"]
        if "boolean" in column:
            value = "Yes" if value == "1" else "No"
        settings.append(f"default={value}")
    if "choice" in column:
        settings.append("choices=" + " | ".join(column["choice"]["choices"]))
    return f"{column['name']:<21} {column_type(column):<16} {', '.join(settings)}".rstrip()


def compare_column(expected: dict, actual: dict) -> list[str]:
    """Describe each difference between the schema and the column in SharePoint."""
    if column_type(actual) != column_type(expected):
        return [f"type is {column_type(actual)}, expected {column_type(expected)}"]

    problems = []
    if actual.get("name") != expected["name"]:
        problems.append(f"internal name is {actual.get('name')}")
    for key in ("required", "indexed", "enforceUniqueValues"):
        if bool(actual.get(key)) != expected[key]:
            problems.append(f"{key} is {bool(actual.get(key))}, expected {expected[key]}")

    if "defaultValue" in expected:
        wanted = expected["defaultValue"]["value"]
        current = (actual.get("defaultValue") or {}).get("value")
        if current != wanted:
            problems.append(f"default is {current!r}, expected {wanted!r}")

    if "choice" in expected and actual["choice"].get("choices") != expected["choice"]["choices"]:
        problems.append(f"choices are {actual['choice'].get('choices')}")
    return problems


def validate(graph: GraphClient, site_id: str) -> int:
    """Read everything back from SharePoint and report. Returns the number of problems."""
    existing = find_lists(graph, site_id)
    total = 0
    log.info("")
    log.info("VALIDATION REPORT (read back from SharePoint)")
    log.info("=" * 78)

    for title, spec in LISTS.items():
        target = existing.get(title)
        if not target:
            log.error("[FAIL] %s: list not found", title)
            total += 1
            continue

        log.info("%s  %s", title, target.get("webUrl", ""))
        columns = graph.get_all(f"/sites/{site_id}/lists/{target['id']}/columns")
        failed = 0
        for expected in spec["columns"]:
            actual = find_column(columns, expected["name"])
            problems = compare_column(expected, actual) if actual else ["column not found"]
            if problems:
                failed += 1
                log.error("  [FAIL] %-21s %s", expected["name"], "; ".join(problems))
                continue
            log.info("  [ OK ] %s", describe_column(expected))

        count = len(spec["columns"])
        log.info("  %d of %d columns match", count - failed, count)
        log.info("-" * 78)
        total += failed
    return total


def run(dry_run: bool, verify_only: bool = False) -> int:
    settings = load_settings()
    log.info("Configuration is valid")
    log.info("Schema:")
    for title, spec in LISTS.items():
        log.info("  %s: %d columns", title, len(spec["columns"]))
    log.info("  Total: %d custom columns", sum(len(spec["columns"]) for spec in LISTS.values()))
    graph = GraphClient(get_token(settings))
    log.info("Signed in to Microsoft Graph")
    site = graph.request("GET", f"/sites/{settings.site_host}:{settings.site_path or '/'}")
    log.info("Connected to site '%s' (%s)", site.get("displayName"), site.get("webUrl"))

    if verify_only:
        log.info("VERIFY ONLY: reading from SharePoint, nothing will be created or changed")
        lists_added = columns_added = 0
    else:
        lists_added, columns_added = provision(graph, site["id"], dry_run)
    if dry_run:
        log.info("DRY RUN: %d lists and %d columns would be created. Nothing was changed.",
                 lists_added, columns_added)
        return 0

    problems = validate(graph, site["id"])
    log.info("Created in this run: %d lists, %d columns", lists_added, columns_added)
    if problems:
        log.error("RESULT: FAILED, %d problem(s) listed above. Existing columns are never altered; "
                  "correct them in SharePoint list settings.", problems)
        return 1
    log.info("RESULT: SUCCESS, all %d lists verified in SharePoint", len(LISTS))
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Create and validate the Assessment Hub SharePoint lists.")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--dry-run", action="store_true", help="show what would be created without changing anything")
    mode.add_argument("--verify", action="store_true", help="validate the existing lists without changing anything")
    args = parser.parse_args()

    log_path = setup_logging()
    try:
        return run(args.dry_run, args.verify)
    except ConfigError as exc:
        log.error("%s", exc)
        return 2
    except ProvisioningError as exc:
        log.error("%s", exc)
        return 3
    except Exception:
        log.exception("Unexpected error")
        return 3
    finally:
        log.info("Log file: %s", log_path)


if __name__ == "__main__":
    sys.exit(main())
