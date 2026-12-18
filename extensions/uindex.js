class UindexSource extends TorrentSource {
  name = "Uindex";
  key = "uindex";
  version = "1.0.0";
  description = "Search torrents on Uindex.org";
  author = "Torrents Digger";
  isNsfw = false;

  _categoryValues = ["0", "1", "2", "3", "4", "5", "6", "7", "8"];
  categories = ["All Categories", "Movies", "Tv", "Games", "Music", "Softwares", "XXX", "Anime", "Other"];

  filters = [];

  _sortingValues = ["size", "seeders", "leechers"];
  sortings = ["By Size", "By Seeders", "By Leechers"];

  _sortingOrderValues = ["ASC", "DESC"];
  sortingOrders = ["Ascending Order", "Descending Order"];

  _customListingUrls = [
    "https://uindex.org/top.php?t=7d",
    "https://uindex.org/top.php?c=1&t=7d",
    "https://uindex.org/top.php?c=2&t=7d",
    "https://uindex.org/top.php?c=3&t=7d",
    "https://uindex.org/top.php?c=4&t=7d",
    "https://uindex.org/top.php?c=5&t=7d",
    "https://uindex.org/top.php?c=6&t=7d",
    "https://uindex.org/top.php?c=7&t=7d",
    "https://uindex.org/top.php?c=8&t=6m"
  ];
  customListings = [
    "All Trending", "Trending Movies", "Trending TV Shows",
    "Trending Games", "Trending Music", "Trending Apps",
    "Trending XXX", "Trending Anime", "Other Trendings"
  ];

  supportsPagination = true;

  _parseRows(tableBody, isTopLegacy) {
    const torrents = [];
    for (const row of tableBody.querySelectorAll("tr")) {
      const magEl = row.querySelector("a.uk-mag") || row.querySelector('a[href^="magnet:"]');
      const linkEl = row.querySelector("a.uk-link") || row.querySelector('a[href*="/details.php"]');
      const sizeTd = row.querySelector("td.c-size");
      const ageTd = row.querySelector("td.c-age");
      const seedTd = row.querySelector("td.c-seed");
      const leechTd = row.querySelector("td.c-leech");

      if (magEl && linkEl && sizeTd && seedTd && leechTd) {
        const magnet = (magEl.attr("href") || "No Magnet Link Found..").replace(/&amp;/g, "&");
        const name = (linkEl.attr("title") || linkEl.text || "Failed to Extract Torrent Name").trim();
        const href = linkEl.attr("href");
        const timeEl = ageTd?.querySelector("time");
        const date = (timeEl?.attr("title") || ageTd?.attr("title") || timeEl?.text || ageTd?.text || "N/A").trim();
        torrents.push({
          infoHash: Utils.extractInfoHash(magnet),
          name: name,
          magnet: magnet,
          size: sizeTd.text.trim(),
          date: date,
          seeders: seedTd.text.trim(),
          leechers: leechTd.text.trim(),
          totalDownloads: "N/A",
          sourceUrl: href ? (href.startsWith("http") ? href : `https://uindex.org${href.startsWith("/") ? href : `/${href}`}`) : null
        });
        continue;
      }

      const tds = row.querySelectorAll("td");
      const minCols = isTopLegacy ? 7 : 6;
      if (tds.length < minCols) continue;
      const offset = isTopLegacy ? 1 : 0;
      const anchors = tds[1 + offset].querySelectorAll("a");
      const magnet = anchors.length > 0 ? (anchors[0].attr("href") || "No Magnet Link Found..") : "No Magnet Link Found..";
      const name = anchors.length > 1 ? anchors[1].text : "Failed to Extract Torrent Name";
      const href = anchors.length > 1 ? anchors[1].attr("href") : null;
      torrents.push({
        infoHash: Utils.extractInfoHash(magnet),
        name: name,
        magnet: magnet,
        size: tds[2 + offset].text.trim(),
        date: tds[3 + offset].attr("title") || "N/A",
        seeders: tds[4 + offset].text.trim(),
        leechers: tds[5 + offset].text.trim(),
        totalDownloads: "N/A",
        sourceUrl: href ? `https://uindex.org${href}` : null
      });
    }
    return torrents;
  }

  async searchCustom(listingIndex) {
    const url = this._customListingUrls[listingIndex];
    if (!url) throw new Error(`Invalid Uindex custom listing index: ${listingIndex}`);
    const res = await Network.get(url);
    const doc = HtmlDocument.parse(res.body);
    try {
      const ukBody = doc.querySelector("table.uk-table tbody");
      const legacyBody = ukBody ? null : doc.querySelector("div.top-table-container table tbody");
      const tableBody = ukBody || legacyBody;
      if (!tableBody || tableBody.text.includes("No results found.")) {
        throw new Error("No torrents found with the specified name.");
      }
      const torrents = this._parseRows(tableBody, !ukBody);
      if (torrents.length === 0) {
        throw new Error("No torrents found with the specified name.");
      }
      return { torrents, previousPage: null, currentPage: null, nextPage: null };
    } finally {
      doc.dispose();
    }
  }

  async search(query, categoryIndex, filterIndex, sortingIndex, sortingOrderIndex, page) {
    const cat = this._categoryValues[categoryIndex] || "0";
    const sort = this._sortingValues[sortingIndex] || "seeders";
    const order = this._sortingOrderValues[sortingOrderIndex] || "DESC";
    const pageNum = page && page > 0 ? page : 1;

    const url = `https://uindex.org/search.php?search=${encodeURIComponent(query)}&c=${cat}&sort=${sort}&order=${order}&p=${pageNum}`;
    const res = await Network.get(url);
    const doc = HtmlDocument.parse(res.body);

    try {
      const tableBody =
        doc.querySelector("table.uk-table tbody") ||
        doc.querySelector('div[id="results-area"] table tbody');
      if (!tableBody || tableBody.text.includes("No results found.")) {
        throw new Error("No torrents found with the specified name.");
      }

      let currentPage = null;
      let previousPage = null;
      let nextPage = null;

      const pager = doc.querySelector("nav.uk-pager");
      if (pager) {
        const currentEl = pager.querySelector('a.uk-pg.on, [aria-current="page"]');
        if (currentEl) {
          const curr = parseInt(currentEl.text.trim(), 10);
          if (!isNaN(curr)) currentPage = curr;
        }
        const prevEl = pager.querySelector('a[rel="prev"]');
        if (prevEl) {
          const prevMatch = (prevEl.attr("href") || "").match(/[?&]p=(\d+)/);
          previousPage = prevMatch
            ? parseInt(prevMatch[1], 10)
            : (currentPage && currentPage > 1 ? currentPage - 1 : null);
        }
        const nextEl = pager.querySelector('a[rel="next"]');
        if (nextEl) {
          const nextMatch = (nextEl.attr("href") || "").match(/[?&]p=(\d+)/);
          nextPage = nextMatch
            ? parseInt(nextMatch[1], 10)
            : (currentPage ? currentPage + 1 : null);
        }
      } else {
        const container = doc.querySelector("div.sr-pagination-wrap");
        if (container) {
          const currentLi = container.querySelector("li.current");
          if (currentLi) {
            const curr = parseInt(currentLi.text.trim(), 10);
            if (!isNaN(curr)) currentPage = curr;
          }
          for (const linkElem of container.querySelectorAll("li a")) {
            const title = (linkElem.attr("title") || "").toLowerCase();
            const href = linkElem.attr("href") || "";
            const pageMatch = href.split("p=").pop();
            const pageExtracted = parseInt(pageMatch || "", 10);
            if (!isNaN(pageExtracted)) {
              if (title === "previous page") previousPage = pageExtracted;
              else if (title === "next page") nextPage = pageExtracted;
            }
          }
        }
      }

      const torrents = this._parseRows(tableBody, false);
      if (torrents.length === 0) {
        throw new Error("No torrents found with the specified name.");
      }

      return { torrents, previousPage, currentPage, nextPage };
    } finally {
      doc.dispose();
    }
  }
}

registerSource(new UindexSource());
