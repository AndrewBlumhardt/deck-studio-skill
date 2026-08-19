async function checkUrls(urls) {
  const uniqueUrls = [...new Set(urls)];
  return Promise.all(uniqueUrls.map(checkUrl));
}

// URL checking is intentionally conservative: failed checks become review
// findings, not automatic content changes.
async function checkUrl(url) {
  try {
    const response = await fetchWithTimeout(url, { method: "HEAD" });
    if (response.ok) {
      return { url, ok: true, status: response.status };
    }

    // Some public documentation hosts reject HEAD while accepting GET.
    const getResponse = await fetchWithTimeout(url, { method: "GET" });
    return { url, ok: getResponse.ok, status: getResponse.status };
  } catch (error) {
    return { url, ok: false, error: error.message };
  }
}

async function fetchWithTimeout(url, options) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    return await fetch(url, { ...options, signal: controller.signal, redirect: "follow" });
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = { checkUrls };

