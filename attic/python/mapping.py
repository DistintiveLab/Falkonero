"""Maps extraction results (from extract.js) to Zotero connector items.

Pure Python, no Falkon/Qt imports, so it can be unit-tested standalone.
"""

import random
import string

_ID_ALPHABET = string.ascii_letters + string.digits


def _random_id(length=8):
    return "".join(random.choice(_ID_ALPHABET) for _ in range(length))


def _first(*values):
    for value in values:
        if value is None:
            continue
        if isinstance(value, str) and not value.strip():
            continue
        return value
    return None


def _as_list(value):
    if value is None:
        return []
    if isinstance(value, list):
        return [v for v in value if v]
    return [value]


def _first_of_list(value):
    items = _as_list(value)
    return items[0] if items else None


def _parse_author(name):
    """Split 'Last, First' into two-field creator; single name stays one-field."""
    name = name.strip()
    if "," in name:
        last, _, first = name.partition(",")
        last, first = last.strip(), first.strip()
        if last and first:
            return {"creatorType": "author", "firstName": first, "lastName": last}
        if last:
            return {"creatorType": "author", "name": last}
    return {"creatorType": "author", "name": name}


def _normalize_author(raw):
    """Accept 'Last, First' string or {'firstName'/'familyName'/'name'} dict."""
    if isinstance(raw, str):
        return _parse_author(raw)
    if isinstance(raw, dict):
        first = raw.get("firstName") or raw.get("givenName")
        last = raw.get("lastName") or raw.get("familyName")
        name = raw.get("name")
        if first and last:
            return {"creatorType": "author", "firstName": first, "lastName": last}
        single = name or last or first
        if single:
            return {"creatorType": "author", "name": single}
    return None


def _decide_item_type(highwire, jsonld):
    jsonld_types = jsonld.get("types") or []
    # Strong journal signal first: a citation_journal_title means an article,
    # even if some JSON-LD block carries an unrelated ISBN.
    if _first_of_list(highwire.get("citation_journal_title")):
        return "journalArticle"
    if _first_of_list(highwire.get("citation_isbn")) or "Book" in jsonld_types:
        return "book"
    if (
        _first_of_list(highwire.get("citation_doi"))
        or jsonld.get("doi")
        or "ScholarlyArticle" in jsonld_types
    ):
        return "journalArticle"
    return "webpage"


def build_item(extraction):
    """Build a Zotero connector item dict from an extract.js result dict.

    Every field of `extraction` is optional; in the worst case this returns
    a webpage item with the document title and URL.
    """
    highwire = extraction.get("highwire") or {}
    dc = extraction.get("dc") or {}
    og = extraction.get("og") or {}
    jsonld = extraction.get("jsonld") or {}

    url = _first(extraction.get("url"), _first_of_list(highwire.get("citation_public_url")), og.get("url"), "")
    item_type = _decide_item_type(highwire, jsonld)

    title = _first(
        _first_of_list(highwire.get("citation_title")),
        jsonld.get("title"),
        _first_of_list(dc.get("title")),
        og.get("title"),
        extraction.get("documentTitle"),
        url,
    )

    item = {
        "id": _random_id(),
        "itemType": item_type,
        "title": title,
        "url": url,
        "accessDate": "CURRENT_TIMESTAMP",
        "tags": [],
    }

    creators = []
    for raw in _as_list(highwire.get("citation_author")):
        creator = _normalize_author(raw)
        if creator:
            creators.append(creator)
    if not creators:
        for raw in _as_list(jsonld.get("authors")):
            creator = _normalize_author(raw)
            if creator:
                creators.append(creator)
    if not creators:
        for raw in _as_list(dc.get("creator")):
            creator = _normalize_author(raw)
            if creator:
                creators.append(creator)
    if creators:
        item["creators"] = creators

    date = _first(
        _first_of_list(highwire.get("citation_publication_date")),
        _first_of_list(highwire.get("citation_date")),
        jsonld.get("datePublished"),
        _first_of_list(dc.get("date")),
    )
    if date:
        item["date"] = date

    doi = _first(_first_of_list(highwire.get("citation_doi")), jsonld.get("doi"))
    if doi:
        item["DOI"] = doi

    description = _first(
        _first_of_list(highwire.get("citation_abstract")),
        jsonld.get("description"),
        _first_of_list(dc.get("description")),
        og.get("description"),
        extraction.get("metaDescription"),
    )
    if description:
        if item_type == "journalArticle":
            item["abstractNote"] = description
        else:
            item["abstractNote"] = description

    language = _first(
        _first_of_list(highwire.get("citation_language")),
        _first_of_list(dc.get("language")),
    )
    if language:
        item["language"] = language

    if item_type == "journalArticle":
        publication = _first(_first_of_list(highwire.get("citation_journal_title")), jsonld.get("publicationTitle"))
        if publication:
            item["publicationTitle"] = publication
        volume = _first_of_list(highwire.get("citation_volume"))
        if volume:
            item["volume"] = volume
        issue = _first_of_list(highwire.get("citation_issue"))
        if issue:
            item["issue"] = issue
        first_page = _first_of_list(highwire.get("citation_firstpage"))
        last_page = _first_of_list(highwire.get("citation_lastpage"))
        if first_page and last_page:
            item["pages"] = "%s-%s" % (first_page, last_page)
        elif first_page:
            item["pages"] = first_page
        issn = _first_of_list(highwire.get("citation_issn"))
        if issn:
            item["ISSN"] = issn

    if item_type == "book":
        publisher = _first(
            _first_of_list(highwire.get("citation_publisher")),
            jsonld.get("publisher"),
            _first_of_list(dc.get("publisher")),
        )
        if publisher:
            item["publisher"] = publisher
        isbn = _first(_first_of_list(highwire.get("citation_isbn")), jsonld.get("isbn"))
        if isbn:
            item["ISBN"] = isbn

    if item_type == "webpage":
        site_name = _first(og.get("site_name"), jsonld.get("publisher"), _first_of_list(dc.get("publisher")))
        if site_name:
            item["websiteTitle"] = site_name

    keywords = _as_list(highwire.get("citation_keywords"))
    if keywords:
        item["tags"] = [{"tag": kw} for kw in keywords]

    pdf_url = _first_of_list(highwire.get("citation_pdf_url"))
    if pdf_url:
        item["attachments"] = [
            {"title": "PDF", "mimeType": "application/pdf", "url": pdf_url}
        ]

    return item


def build_payload(extraction, session_id=None):
    """Build the full saveItems payload for one extraction result."""
    return {
        "sessionID": session_id or _random_id(16),
        "uri": extraction.get("url") or "",
        "items": [build_item(extraction)],
    }
