// QML-side helpers for the Zotero Saver plugin: connector HTTP client and
// extraction-metadata -> Zotero item mapping.
// Must stay ES5-compatible (QML JS engine): var/function only, no arrows,
// no template literals, no const/let.
// Pure mapping functions are exported for node-based tests at the bottom.

var CONNECTOR_BASE_URL = 'http://127.0.0.1:23119/connector/'

var ID_ALPHABET = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'

function randomId(length) {
    var id = ''
    for (var i = 0; i < length; ++i) {
        id += ID_ALPHABET.charAt(Math.floor(Math.random() * ID_ALPHABET.length))
    }
    return id
}

// ---------------------------------------------------------------------------
// HTTP client (XMLHttpRequest is available in the QML JS engine; there is no
// CORS enforcement there, so custom headers work against the connector).
// callback(error, status, body): error is null on success, otherwise
// {network: true} for connection failures (Zotero not running) or
// {network: false, message: '...'} for HTTP errors.
// ---------------------------------------------------------------------------

function post(endpoint, payload, callback) {
    var xhr = new XMLHttpRequest()
    xhr.open('POST', CONNECTOR_BASE_URL + endpoint)
    // No Origin header and no browser-like User-Agent: Zotero's connector
    // server silently drops browser-looking requests.
    xhr.setRequestHeader('Content-Type', 'application/json')
    xhr.setRequestHeader('X-Zotero-Connector-API-Version', '3')
    xhr.setRequestHeader('Zotero-Allowed-Request', 'true')
    xhr.onreadystatechange = function() {
        if (xhr.readyState !== 4) {
            return
        }
        if (xhr.status === 0) {
            callback({ network: true, message: 'connection failed' }, 0, null)
            return
        }
        var body = null
        try {
            body = JSON.parse(xhr.responseText)
        } catch (e) {
            body = null
        }
        if (xhr.status >= 400) {
            var message = 'Erro HTTP ' + xhr.status + ' do Zotero'
            if (body && body.error) {
                message = String(body.error)
            }
            callback({ network: false, message: message }, xhr.status, body)
            return
        }
        callback(null, xhr.status, body)
    }
    xhr.send(JSON.stringify(payload))
}

function ping(callback) {
    post('ping', {}, function(err, status, body) {
        callback(err)
    })
}

function detect(uri, html, cookie, callback) {
    post('detect', { uri: uri, html: html, cookie: cookie }, function(err, status, body) {
        if (err) {
            callback(err, null)
            return
        }
        var translators = (body && body.length !== undefined) ? body : []
        callback(null, translators)
    })
}

function checkSaved(err, status, callback) {
    if (err) {
        callback(err)
        return
    }
    if (status !== 200 && status !== 201) {
        callback({ network: false, message: 'Resposta inesperada do Zotero (HTTP ' + status + ').' })
        return
    }
    callback(null)
}

function saveItems(payload, callback) {
    post('saveItems', payload, function(err, status, body) {
        checkSaved(err, status, callback)
    })
}

function saveSnapshot(payload, callback) {
    post('saveSnapshot', payload, function(err, status, body) {
        checkSaved(err, status, callback)
    })
}

// ---------------------------------------------------------------------------
// Mapping: extraction result (from extract.js) -> Zotero connector item.
// Every field of the extraction is optional; worst case this yields a
// webpage item with the document title and URL.
// ---------------------------------------------------------------------------

function firstDefined() {
    for (var i = 0; i < arguments.length; ++i) {
        var value = arguments[i]
        if (value === null || value === undefined) {
            continue
        }
        if (typeof value === 'string' && value.replace(/\s+/g, '') === '') {
            continue
        }
        return value
    }
    return null
}

function asList(value) {
    if (value === null || value === undefined || value === '') {
        return []
    }
    if (Object.prototype.toString.call(value) === '[object Array]') {
        var result = []
        for (var i = 0; i < value.length; ++i) {
            if (value[i]) {
                result.push(value[i])
            }
        }
        return result
    }
    return [value]
}

function firstOfList(value) {
    var items = asList(value)
    return items.length ? items[0] : null
}

// Split 'Last, First' into a two-field creator; a single name stays one-field.
function parseAuthor(name) {
    name = String(name).replace(/^\s+|\s+$/g, '')
    var comma = name.indexOf(',')
    if (comma !== -1) {
        var last = name.substring(0, comma).replace(/^\s+|\s+$/g, '')
        var first = name.substring(comma + 1).replace(/^\s+|\s+$/g, '')
        if (last && first) {
            return { creatorType: 'author', firstName: first, lastName: last }
        }
        if (last) {
            return { creatorType: 'author', name: last }
        }
    }
    return { creatorType: 'author', name: name }
}

// Accepts 'Last, First' string or {firstName/givenName, lastName/familyName, name} object.
function normalizeAuthor(raw) {
    if (typeof raw === 'string') {
        return parseAuthor(raw)
    }
    if (raw && typeof raw === 'object') {
        var first = raw.firstName || raw.givenName
        var last = raw.lastName || raw.familyName
        var name = raw.name
        if (first && last) {
            return { creatorType: 'author', firstName: first, lastName: last }
        }
        var single = name || last || first
        if (single) {
            return { creatorType: 'author', name: single }
        }
    }
    return null
}

function decideItemType(highwire, jsonld) {
    var jsonldTypes = jsonld.types || []
    // Strong journal signal first: a citation_journal_title means an article,
    // even if some JSON-LD block carries an unrelated ISBN.
    if (firstOfList(highwire.citation_journal_title)) {
        return 'journalArticle'
    }
    if (firstOfList(highwire.citation_isbn) || jsonldTypes.indexOf('Book') !== -1) {
        return 'book'
    }
    if (firstOfList(highwire.citation_doi) || jsonld.doi || jsonldTypes.indexOf('ScholarlyArticle') !== -1) {
        return 'journalArticle'
    }
    return 'webpage'
}

function collectCreators(extraction, highwire, jsonld, dc) {
    var sources = [highwire.citation_author, jsonld.authors, dc.creator]
    for (var s = 0; s < sources.length; ++s) {
        var creators = []
        var raws = asList(sources[s])
        for (var i = 0; i < raws.length; ++i) {
            var creator = normalizeAuthor(raws[i])
            if (creator) {
                creators.push(creator)
            }
        }
        if (creators.length) {
            return creators
        }
    }
    return []
}

function buildItem(extraction) {
    var highwire = extraction.highwire || {}
    var dc = extraction.dc || {}
    var og = extraction.og || {}
    var jsonld = extraction.jsonld || {}

    var url = firstDefined(extraction.url, og.url, '')
    var itemType = decideItemType(highwire, jsonld)

    var title = firstDefined(
        firstOfList(highwire.citation_title),
        jsonld.title,
        firstOfList(dc.title),
        og.title,
        extraction.documentTitle,
        extraction.title,
        url
    )

    var item = {
        id: randomId(8),
        itemType: itemType,
        title: title,
        url: url,
        accessDate: 'CURRENT_TIMESTAMP',
        tags: []
    }

    var creators = collectCreators(extraction, highwire, jsonld, dc)
    if (creators.length) {
        item.creators = creators
    }

    var date = firstDefined(
        firstOfList(highwire.citation_publication_date),
        firstOfList(highwire.citation_date),
        jsonld.datePublished,
        firstOfList(dc.date)
    )
    if (date) {
        item.date = date
    }

    var doi = firstDefined(firstOfList(highwire.citation_doi), jsonld.doi)
    if (doi) {
        item.DOI = doi
    }

    var description = firstDefined(
        firstOfList(highwire.citation_abstract),
        jsonld.description,
        firstOfList(dc.description),
        og.description,
        extraction.metaDescription
    )
    if (description) {
        item.abstractNote = description
    }

    var language = firstDefined(firstOfList(highwire.citation_language), firstOfList(dc.language))
    if (language) {
        item.language = language
    }

    if (itemType === 'journalArticle') {
        var publication = firstDefined(firstOfList(highwire.citation_journal_title), jsonld.publicationTitle)
        if (publication) {
            item.publicationTitle = publication
        }
        var volume = firstOfList(highwire.citation_volume)
        if (volume) {
            item.volume = volume
        }
        var issue = firstOfList(highwire.citation_issue)
        if (issue) {
            item.issue = issue
        }
        var firstPage = firstOfList(highwire.citation_firstpage)
        var lastPage = firstOfList(highwire.citation_lastpage)
        if (firstPage && lastPage) {
            item.pages = firstPage + '-' + lastPage
        } else if (firstPage) {
            item.pages = firstPage
        }
        var issn = firstOfList(highwire.citation_issn)
        if (issn) {
            item.ISSN = issn
        }
    }

    if (itemType === 'book') {
        var publisher = firstDefined(
            firstOfList(highwire.citation_publisher),
            jsonld.publisher,
            firstOfList(dc.publisher)
        )
        if (publisher) {
            item.publisher = publisher
        }
        var isbn = firstDefined(firstOfList(highwire.citation_isbn), jsonld.isbn)
        if (isbn) {
            item.ISBN = isbn
        }
    }

    if (itemType === 'webpage') {
        var siteName = firstDefined(og.site_name, jsonld.publisher, firstOfList(dc.publisher))
        if (siteName) {
            item.websiteTitle = siteName
        }
    }

    var keywords = asList(highwire.citation_keywords)
    for (var k = 0; k < keywords.length; ++k) {
        item.tags.push({ tag: keywords[k] })
    }

    var pdfUrl = firstOfList(highwire.citation_pdf_url)
    if (pdfUrl) {
        item.attachments = [{ title: 'PDF', mimeType: 'application/pdf', url: pdfUrl }]
    }

    return item
}

function buildPayload(extraction, sessionId) {
    return {
        sessionID: sessionId || randomId(16),
        uri: extraction.url || '',
        items: [buildItem(extraction)]
    }
}

// True when the extraction found real embedded metadata — any Highwire
// citation_* field, a JSON-LD item, or a Dublin Core / OpenGraph title.
// A bare document.title/url does NOT count (every page has those).
function hasUsableMetadata(extraction) {
    if (!extraction) {
        return false
    }
    var highwire = extraction.highwire || {}
    for (var key in highwire) {
        if (Object.prototype.hasOwnProperty.call(highwire, key) &&
                key.indexOf('citation_') === 0 && asList(highwire[key]).length) {
            return true
        }
    }
    var jsonld = extraction.jsonld || {}
    if (jsonld.title || (jsonld.types && jsonld.types.length)) {
        return true
    }
    var dc = extraction.dc || {}
    if (firstOfList(dc.title)) {
        return true
    }
    var og = extraction.og || {}
    if (og.title) {
        return true
    }
    return false
}

// Save-path decision: with usable embedded metadata we always build an item
// (what the real connector's Embedded Metadata translator would do);
// detect's translator list is only used for the notification label.
// Without usable metadata the page goes as a snapshot.
function decideSavePath(extraction, translators) {
    if (hasUsableMetadata(extraction)) {
        return 'items'
    }
    return 'snapshot'
}

// Export the pure functions for node-based tests (ignored by the QML engine).
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        randomId: randomId,
        parseAuthor: parseAuthor,
        normalizeAuthor: normalizeAuthor,
        decideItemType: decideItemType,
        buildItem: buildItem,
        buildPayload: buildPayload,
        hasUsableMetadata: hasUsableMetadata,
        decideSavePath: decideSavePath
    }
}
