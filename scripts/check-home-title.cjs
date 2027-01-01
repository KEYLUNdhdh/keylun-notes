const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { load } = require('js-yaml');
const { parse } = require('node-html-parser');

// Use the same check for build output and HTML downloaded from the public site.
function checkHomeTitle(html) {
    const { site } = load(readFileSync(join(__dirname, '../twilight.config.yaml'), 'utf8'));
    const expected = site.homeTitle || [site.title, site.subtitle].filter(Boolean).join(' - ');
    const head = parse(html).querySelector('head');
    assert.ok(head, 'Missing homepage head');
    for (const selector of ['title', 'meta[property="og:title"]', 'meta[name="twitter:title"]']) {
        const matches = head.querySelectorAll(selector);
        assert.equal(matches.length, 1, `Expected one homepage ${selector}`);
        const actual = selector === 'title' ? matches[0].text : matches[0].getAttribute('content');
        assert.equal(actual, expected, `Homepage ${selector} should be "${expected}", got "${actual}"`);
    }
    return expected;
}

if (require.main === module) {
    const file = process.argv[2] || 'dist/index.html';
    console.log(file, checkHomeTitle(readFileSync(file, 'utf8')));
}

module.exports = { checkHomeTitle };
