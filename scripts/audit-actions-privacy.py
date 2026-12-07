"""Read-only scan of GitHub Actions archives; only report counts and run IDs."""
import concurrent.futures
import io
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from collections import Counter

BASE = os.environ.get("GITHUB_API_URL", "https://api.github.com") + "/repos/" + os.environ["GITHUB_REPOSITORY"]
TOKEN = os.environ["GH_TOKEN"]
MAX_ARCHIVE = 32 * 1024 * 1024
MAX_FILE = 8 * 1024 * 1024
MAX_TOTAL = 96 * 1024 * 1024
PATTERNS = {
    "private_key": rb"-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----\s+[A-Za-z0-9+/=\r\n]{70,}",
    "github_token": rb"\b(?:gh[pousr]_|github_pat_)[A-Za-z0-9_]{20,}",
    "supabase_secret": rb"\bsb_secret_[A-Za-z0-9_-]{20,}",
    "aws_access_id": rb"\b(?:AKIA|ASIA)[A-Z0-9]{16}\b",
    "credential_assignment": rb"""(?im)^\s*(?:SUPABASE_SERVICE_ROLE_KEY|TURNSTILE_SECRET_KEY|STUDENT_BROKER_KEY|MOBILE_PUSH_DISPATCH_TOKEN|FCM_SERVICE_ACCOUNT_BASE64|R2_SECRET_ACCESS_KEY|SMTP_PASSWORD)\s*[:=]\s*['"]?([A-Za-z0-9_./+=-]{24,})""",
    "possible_student_id": rb"(?i)\b(?:CSC|BBA|BSCS|BSAI|BSSE|BSIT)-\d{2}[FS]-\d{3,5}\b",
    "possible_national_id": rb"\b\d{5}-\d{7}-\d\b",
    "signed_resource_url": rb"(?i)(?:x-amz-signature=|[?&]token=)[a-f0-9_-]{40,}",
}
PATH_RISK = re.compile(r"(?i)(?:^|/)(?:\.env(?:\.[^/]+)?|(?:[^/]*(?:roster|student[_ -]?card|receipt)[^/]*)\.(?:xlsx?|csv|pdf|png|jpe?g|webp)|[^/]+\.(?:pem|p12|jks|keystore|dump))$")
FIXTURE = re.compile(rb"(?i)(?:example|placeholder|fake|dummy|fixture|synthetic|changeme|replace|redacted|process\.env)")
MASK = re.compile(rb"\x1b\[[0-9;]*m")
JWT = re.compile(rb"\beyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{20,}\b")


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def fetch(path, limit=MAX_ARCHIVE):
    request = urllib.request.Request(BASE + path, headers={
        "Authorization": "Bearer " + TOKEN,
        "Accept": "application/vnd.github+json",
    })
    try:
        response = urllib.request.build_opener(NoRedirect).open(request, timeout=25)
    except urllib.error.HTTPError as err:
        if err.code not in (301, 302, 303, 307, 308):
            return err.code, b""
        target = err.headers.get("Location", "")
        if urllib.parse.urlparse(target).scheme != "https":
            return 400, b""
        try:
            response = urllib.request.urlopen(target, timeout=35)
        except urllib.error.HTTPError as signed_error:
            return signed_error.code, b""
    with response:
        data = response.read(limit + 1)
        return (413, b"") if len(data) > limit else (response.status, data)


def paginate(path, key):
    page = 1
    while True:
        status, raw = fetch(f"{path}?per_page=100&page={page}")
        if status != 200:
            raise RuntimeError(f"List {key} stopped at page {page}, HTTP {status}")
        batch = json.loads(raw)[key]
        yield from batch
        if len(batch) < 100:
            return
        page += 1


def inspect(raw, stats, depth=0):
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        if sum(i.file_size for i in archive.infolist()) > MAX_TOTAL:
            stats["archive_uncompressed_limit"] += 1
            return
        for info in archive.infolist():
            if info.is_dir():
                continue
            if PATH_RISK.search(info.filename) and not re.search(r"\.env\.(example|template|sample)$", info.filename):
                stats["sensitive_filename"] += 1
            if info.file_size > MAX_FILE:
                stats["member_size_limit"] += 1
                continue
            data = archive.read(info)
            if depth == 0 and info.filename.lower().endswith(".zip"):
                if zipfile.is_zipfile(io.BytesIO(data)):
                    inspect(data, stats, 1)
                    continue
            if b"\x00" in data[:8192]:
                stats["binary_members"] += 1
                continue
            stats["text_members"] += 1
            data = MASK.sub(b"", data)
            for name, pattern in PATTERNS.items():
                for match in re.finditer(pattern, data):
                    if name == "credential_assignment":
                        value = match.group(1)
                        if FIXTURE.search(value) or len(set(value)) < 8:
                            continue
                    stats[name] += 1
            for match in JWT.finditer(data):
                try:
                    import base64
                    payload = match.group().split(b".")[1]
                    claims = json.loads(base64.urlsafe_b64decode(payload + b"=" * (-len(payload) % 4)))
                    if claims.get("role") in ("service_role", "authenticated"):
                        stats["privileged_or_session_jwt"] += 1
                except (ValueError, UnicodeError, AttributeError):
                    continue


def scan(item):
    kind, ident, path = item
    stats = Counter()
    try:
        status, raw = fetch(path)
        stats[f"http_{status}"] += 1
        if status == 200:
            inspect(raw, stats)
    except (OSError, ValueError, zipfile.BadZipFile, RuntimeError):
        stats["scan_error"] += 1
    return kind, ident, stats


runs = [r for r in paginate("/actions/runs", "workflow_runs")
        if r["updated_at"] >= "2026-12-07T15:24:00Z"]
artifacts = [a for a in paginate("/actions/artifacts", "artifacts")
             if a["created_at"] >= "2026-12-07T15:24:00Z"]
queues = [
    ("logs", item["id"], f"/actions/runs/{item['id']}/logs")
    for item in runs if item["status"] == "completed"
]
queues += [
    ("artifact", item["id"], f"/actions/artifacts/{item['id']}/zip")
    for item in artifacts if not item["expired"]
]
print(json.dumps({"inventory": {
    "runs": len(runs),
    "incomplete_runs": sum(r["status"] != "completed" for r in runs),
    "incomplete_ids": [r["id"] for r in runs if r["status"] != "completed"],
    "artifacts": len(artifacts),
    "expired_artifacts": sum(a["expired"] for a in artifacts),
}}), flush=True)
totals = {"logs": Counter(), "artifact": Counter()}
with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
    for kind, ident, stats in pool.map(scan, queues):
        totals[kind].update(stats)
        reported = {key: count for key, count in stats.items()
                    if key not in {"http_200", "http_404", "http_410", "text_members"}}
        if reported:
            print(json.dumps({"kind": kind, "id": ident, "flags": reported}), flush=True)
print(json.dumps({"totals": {kind: dict(counts) for kind, counts in totals.items()}}), flush=True)
