"""Minimal client for the Zotero desktop local connector server.

No Falkon/Qt imports here on purpose: this module must stay importable
standalone so it can be unit-tested outside the browser.
"""

import json
import urllib.error
import urllib.request

CONNECTOR_BASE_URL = "http://127.0.0.1:23119/connector/"
DEFAULT_TIMEOUT = 10

_HEADERS = {
    "Content-Type": "application/json",
    "X-Zotero-Connector-API-Version": "3",
    "Zotero-Allowed-Request": "true",
}


class ZoteroError(Exception):
    """Base error for connector communication problems."""


class ZoteroUnavailableError(ZoteroError):
    """Zotero desktop is not reachable (connection refused, timeout, ...)."""


class ZoteroRequestError(ZoteroError):
    """Zotero answered with an HTTP error; carries the server's message."""

    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def _post(endpoint, payload, timeout=DEFAULT_TIMEOUT):
    url = CONNECTOR_BASE_URL + endpoint
    body = json.dumps(payload).encode("utf-8")
    # Deliberately no Origin header and no browser-like User-Agent:
    # Zotero's connector server silently drops browser-looking requests.
    request = urllib.request.Request(url, data=body, headers=_HEADERS, method="POST")
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            raw = response.read()
            status = response.status
            version = response.headers.get("X-Zotero-Version")
    except urllib.error.HTTPError as exc:
        message = "Erro HTTP %s do Zotero" % exc.code
        try:
            detail = json.loads(exc.read().decode("utf-8", "replace"))
            if isinstance(detail, dict) and detail.get("error"):
                message = str(detail["error"])
        except Exception:
            pass
        raise ZoteroRequestError(exc.code, message) from exc
    except (urllib.error.URLError, OSError) as exc:
        raise ZoteroUnavailableError(
            "Não foi possível conectar ao Zotero: %s" % exc
        ) from exc

    if raw:
        try:
            return status, json.loads(raw.decode("utf-8", "replace")), version
        except ValueError:
            return status, None, version
    return status, None, version


def ping(timeout=DEFAULT_TIMEOUT):
    """Check that Zotero desktop is running. Returns the desktop version string."""
    status, _data, version = _post("ping", {}, timeout=timeout)
    if status != 200:
        raise ZoteroRequestError(status, "Resposta inesperada do Zotero (%s)" % status)
    return version


def save_items(items, uri, session_id, timeout=DEFAULT_TIMEOUT):
    """Save items via POST /connector/saveItems. Returns the HTTP status (201 on success)."""
    payload = {"sessionID": session_id, "uri": uri, "items": items}
    status, _data, _version = _post("saveItems", payload, timeout=timeout)
    return status
