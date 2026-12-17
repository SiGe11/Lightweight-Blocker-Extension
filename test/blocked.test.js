const test = require('node:test');
const assert = require('node:assert');
const {openBlockedPage} = require('./helper');

test('the link points to the blocked http or https page', () => {
    assert.strictEqual(openBlockedPage('?page=https%3A%2F%2Ffacebook.com%2Fnews%3Fid%3D1').href, 'https://facebook.com/news?id=1');
    assert.strictEqual(openBlockedPage('?page=http%3A%2F%2Fexample.org%2F').href, 'http://example.org/');
});

test('other kinds of addresses give no link', () => {
    for (const page of ['javascript:alert(1)', '%20JavaScript:alert(1)', 'data:text/html,hello', 'file:///etc/passwd']) {
        assert.strictEqual(openBlockedPage('?page=' + page).href, '', page);
    }
});

test('a missing or garbage page gives no link and no error', () => {
    for (const search of ['', '?page=', '?page=not%20a%20url', '?page=%2Fonly%2Fa%2Fpath', '?other=1']) {
        assert.strictEqual(openBlockedPage(search).href, '', search);
    }
});
