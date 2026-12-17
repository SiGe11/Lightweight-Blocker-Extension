function getQueryParam(name) {
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get(name);
}

function setPageText() {
    const pageLink = document.getElementById('pageLink');
    let url;
    try {
        url = new URL(getQueryParam('page'));
    } catch (error) {
        return;
    }
    if (url.protocol === 'http:' || url.protocol === 'https:') {
        pageLink.href = url.href;
    }
}

setPageText();
