// Embedded-metadata extraction, modeled on Zotero's generic
// "Embedded Metadata" translator. This file is an IIFE whose source is
// loaded with FileUtils.readAllFileContents and evaluated in the page by
// Tab.execJavaScript; it returns a JSON string with the page metadata
// plus cookie/referrer for the connector's detect endpoint. The page HTML
// is fetched by a SEPARATE execJavaScript call (see main.qml) because
// serializing outerHTML can exceed the ~500ms exec timeout on heavy pages.
(function () {
    "use strict";

    var HIGHWIRE_REPEATABLE = ["citation_author", "citation_keywords"];
    var DC_REPEATABLE = ["creator"];

    function collectMeta() {
        var highwire = {};
        var dc = {};
        var og = {};
        var nodes = document.querySelectorAll("meta[name], meta[property]");
        for (var i = 0; i < nodes.length; i++) {
            var el = nodes[i];
            var key = el.getAttribute("name") || el.getAttribute("property");
            var content = el.getAttribute("content");
            if (!key || content === null || content === "") {
                continue;
            }
            var lower = key.toLowerCase();
            if (lower.indexOf("citation_") === 0) {
                addValue(highwire, lower, content, HIGHWIRE_REPEATABLE);
            } else if (lower.indexOf("dc.") === 0) {
                addValue(dc, lower.substring(3), content, DC_REPEATABLE);
            } else if (lower.indexOf("og:") === 0) {
                if (!(lower in og)) {
                    og[lower.substring(3)] = content;
                }
            }
        }
        return { highwire: highwire, dc: dc, og: og };
    }

    function addValue(target, key, value, repeatable) {
        if (repeatable.indexOf(key) !== -1) {
            if (!target[key]) {
                target[key] = [];
            }
            target[key].push(value);
        } else if (!(key in target)) {
            target[key] = value;
        }
    }

    function normalizeJsonLdAuthor(author) {
        if (!author) {
            return null;
        }
        if (typeof author === "string") {
            return { name: author };
        }
        if (Array.isArray(author)) {
            return null; // handled by caller
        }
        if (author.name) {
            return { name: author.name };
        }
        if (author.givenName || author.familyName) {
            return { givenName: author.givenName || "", familyName: author.familyName || "" };
        }
        return null;
    }

    function pickJsonLdItem(node, out) {
        if (!node || typeof node !== "object") {
            return;
        }
        var types = node["@type"];
        if (!types) {
            return;
        }
        if (!Array.isArray(types)) {
            types = [types];
        }
        var wanted = ["ScholarlyArticle", "NewsArticle", "Article", "Book", "CreativeWork", "WebPage"];
        var matched = null;
        for (var i = 0; i < types.length; i++) {
            var t = types[i];
            if (typeof t === "string") {
                var short = t.indexOf("/") !== -1 ? t.substring(t.lastIndexOf("/") + 1) : t;
                if (wanted.indexOf(short) !== -1) {
                    matched = short;
                    break;
                }
            }
        }
        if (!matched) {
            return;
        }
        if (out.types.indexOf(matched) === -1) {
            out.types.push(matched);
        }
        if (!out.title) {
            out.title = node.headline || node.name || null;
        }
        if (!out.authors && node.author) {
            var rawAuthors = Array.isArray(node.author) ? node.author : [node.author];
            var authors = [];
            for (var j = 0; j < rawAuthors.length; j++) {
                var a = normalizeJsonLdAuthor(rawAuthors[j]);
                if (a) {
                    authors.push(a);
                }
            }
            if (authors.length) {
                out.authors = authors;
            }
        }
        if (!out.datePublished && node.datePublished) {
            out.datePublished = node.datePublished;
        }
        if (!out.publisher) {
            var pub = node.publisher;
            if (typeof pub === "string") {
                out.publisher = pub;
            } else if (pub && pub.name) {
                out.publisher = pub.name;
            }
        }
        if (!out.doi) {
            var doi = node.doi || (typeof node["@id"] === "string" && node["@id"].indexOf("doi.org") !== -1 ? node["@id"] : null);
            if (doi) {
                doi = String(doi);
                var m = doi.match(/10\.\d{4,9}\/\S+/);
                out.doi = m ? m[0] : null;
            }
        }
        if (!out.isbn && node.isbn) {
            out.isbn = Array.isArray(node.isbn) ? node.isbn[0] : node.isbn;
        }
        if (!out.description && node.description) {
            out.description = typeof node.description === "string" ? node.description : null;
        }
    }

    function walkJsonLd(node, out, depth) {
        if (depth > 6 || !node) {
            return;
        }
        if (Array.isArray(node)) {
            for (var i = 0; i < node.length; i++) {
                walkJsonLd(node[i], out, depth + 1);
            }
            return;
        }
        if (typeof node !== "object") {
            return;
        }
        pickJsonLdItem(node, out);
        if (node["@graph"]) {
            walkJsonLd(node["@graph"], out, depth + 1);
        }
    }

    function collectJsonLd() {
        var out = { types: [] };
        var scripts = document.querySelectorAll('script[type="application/ld+json"]');
        for (var i = 0; i < scripts.length; i++) {
            try {
                var data = JSON.parse(scripts[i].textContent);
                walkJsonLd(data, out, 0);
            } catch (e) {
                // malformed JSON-LD block: ignore and keep going
            }
        }
        return out;
    }

    function collectMetaDescription() {
        var el = document.querySelector('meta[name="description"]');
        return el ? el.getAttribute("content") : null;
    }

    var meta = collectMeta();
    var result = {
        url: location.href,
        title: document.title || null,
        documentTitle: document.title || null,
        cookie: document.cookie || '',
        referrer: document.referrer || '',
        metaDescription: collectMetaDescription(),
        highwire: meta.highwire,
        dc: meta.dc,
        og: meta.og,
        jsonld: collectJsonLd()
    };
    return JSON.stringify(result);
})();
