// Node-based smoke tests for the pure mapping functions in zotero.js.
// Run: node tests/test_mapping.js
'use strict';

const assert = require('assert');
const path = require('path');
const Zotero = require(path.join(__dirname, '..', 'zoterosaver', 'zotero.js'));

function sampleExtraction() {
    return {
        url: 'https://journal.example.org/article/10.1234/abcde',
        title: 'Fallback Title',
        documentTitle: 'Fallback Title',
        metaDescription: 'Meta description fallback',
        highwire: {
            citation_title: 'A Study of Things',
            citation_author: ['Silva, João', 'Maria Souza'],
            citation_publication_date: '2024/05/01',
            citation_journal_title: 'Journal of Things',
            citation_doi: '10.1234/abcde',
            citation_volume: '12',
            citation_issue: '3',
            citation_firstpage: '100',
            citation_lastpage: '120',
            citation_abstract: 'An abstract.',
            citation_keywords: ['things', 'study']
        },
        dc: {},
        og: {},
        jsonld: {}
    };
}

let passed = 0;
function test(name, fn) {
    fn();
    passed += 1;
    console.log('ok - ' + name);
}

test('journal article from highwire metadata', function() {
    const item = Zotero.buildItem(sampleExtraction());
    assert.strictEqual(item.itemType, 'journalArticle');
    assert.strictEqual(item.title, 'A Study of Things');
    assert.strictEqual(item.DOI, '10.1234/abcde');
    assert.strictEqual(item.publicationTitle, 'Journal of Things');
    assert.strictEqual(item.date, '2024/05/01');
    assert.strictEqual(item.volume, '12');
    assert.strictEqual(item.issue, '3');
    assert.strictEqual(item.pages, '100-120');
    assert.strictEqual(item.abstractNote, 'An abstract.');
    assert.strictEqual(item.url, sampleExtraction().url);
    assert.strictEqual(item.accessDate, 'CURRENT_TIMESTAMP');
    assert.strictEqual(item.id.length, 8);
    assert.deepStrictEqual(item.creators, [
        { creatorType: 'author', firstName: 'João', lastName: 'Silva' },
        { creatorType: 'author', name: 'Maria Souza' }
    ]);
    assert.deepStrictEqual(item.tags, [{ tag: 'things' }, { tag: 'study' }]);
});

test('book from isbn', function() {
    const item = Zotero.buildItem({
        url: 'https://example.org/book',
        documentTitle: 'Some Book',
        highwire: {
            citation_title: 'Some Book',
            citation_isbn: '9781234567890',
            citation_publisher: 'Editora Exemplo'
        }
    });
    assert.strictEqual(item.itemType, 'book');
    assert.strictEqual(item.ISBN, '9781234567890');
    assert.strictEqual(item.publisher, 'Editora Exemplo');
});

test('webpage fallback with empty metadata', function() {
    const item = Zotero.buildItem({
        url: 'https://example.org/page',
        documentTitle: 'Página Qualquer'
    });
    assert.strictEqual(item.itemType, 'webpage');
    assert.strictEqual(item.title, 'Página Qualquer');
    assert.strictEqual(item.url, 'https://example.org/page');
    assert.strictEqual(item.creators, undefined);
});

test('jsonld article', function() {
    const item = Zotero.buildItem({
        url: 'https://example.org/news',
        documentTitle: 'News',
        jsonld: {
            types: ['NewsArticle'],
            title: 'Breaking News',
            authors: [{ givenName: 'Ana', familyName: 'Lima' }],
            datePublished: '2025-01-10',
            publisher: 'Portal Exemplo'
        }
    });
    assert.strictEqual(item.title, 'Breaking News');
    assert.deepStrictEqual(item.creators, [
        { creatorType: 'author', firstName: 'Ana', lastName: 'Lima' }
    ]);
    assert.strictEqual(item.date, '2025-01-10');
});

test('field priority: highwire beats dublin core', function() {
    const extraction = sampleExtraction();
    extraction.dc = { title: 'DC Title', creator: ['Someone Else'] };
    const item = Zotero.buildItem(extraction);
    assert.strictEqual(item.title, 'A Study of Things');
    assert.strictEqual(item.creators[0].lastName, 'Silva');
});

test('journal title wins over stray jsonld isbn', function() {
    const extraction = sampleExtraction();
    extraction.jsonld = { types: ['ScholarlyArticle'], isbn: '978-0-00' };
    const item = Zotero.buildItem(extraction);
    assert.strictEqual(item.itemType, 'journalArticle');
});

test('payload shape is json-serializable', function() {
    const payload = Zotero.buildPayload(sampleExtraction());
    assert.ok(payload.sessionID.length >= 8);
    assert.strictEqual(payload.uri, sampleExtraction().url);
    assert.strictEqual(payload.items.length, 1);
    JSON.stringify(payload);
});

test('randomId uses the requested length and alphabet', function() {
    const id = Zotero.randomId(16);
    assert.strictEqual(id.length, 16);
    assert.ok(/^[a-zA-Z0-9]+$/.test(id));
});

test('save path: highwire metadata -> items', function() {
    assert.strictEqual(
        Zotero.decideSavePath(sampleExtraction(), [{ label: 'Embedded Metadata' }]),
        'items');
});

test('save path: jsonld-only metadata -> items', function() {
    const extraction = {
        url: 'https://example.org/x',
        documentTitle: 'X',
        jsonld: { types: ['NewsArticle'], title: 'Breaking News' }
    };
    assert.strictEqual(Zotero.decideSavePath(extraction, []), 'items');
});

test('save path: dc.title only -> items', function() {
    const extraction = { url: 'https://example.org/x', dc: { title: 'DC Title' } };
    assert.strictEqual(Zotero.decideSavePath(extraction, []), 'items');
});

test('save path: og.title only -> items', function() {
    const extraction = { url: 'https://example.org/x', og: { title: 'OG Title' } };
    assert.strictEqual(Zotero.decideSavePath(extraction, []), 'items');
});

test('save path: no metadata -> snapshot', function() {
    const extraction = { url: 'https://example.org/x', documentTitle: 'X', highwire: {}, dc: {}, og: {}, jsonld: {} };
    assert.strictEqual(Zotero.decideSavePath(extraction, []), 'snapshot');
});

test('save path: translators alone do not force items', function() {
    const extraction = { url: 'https://example.org/x', documentTitle: 'X' };
    assert.strictEqual(Zotero.decideSavePath(extraction, [{ label: 'Some Translator' }]), 'snapshot');
});

test('save path: null/empty extraction -> snapshot', function() {
    assert.strictEqual(Zotero.decideSavePath(null, []), 'snapshot');
    assert.strictEqual(Zotero.decideSavePath({}, []), 'snapshot');
});

test('save path: empty-string metadata values do not count', function() {
    const extraction = {
        url: 'https://example.org/x',
        highwire: { citation_title: '', citation_author: [] },
        jsonld: { types: [] },
        dc: {},
        og: {}
    };
    assert.strictEqual(Zotero.decideSavePath(extraction, []), 'snapshot');
});

console.log('\n' + passed + ' tests passed');
