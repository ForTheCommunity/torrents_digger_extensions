class LeetxSource extends TorrentSource {
  name = "1337x";
  key = "1337x";
  version = "1.0.0";
  description = "Search torrents on 1337x.to";
  author = "Torrents Digger";
  isNsfw = false;

  _categoryValues = [null, "Movies", "TV", "Games", "Music", "Apps", "Documentaries", "Anime", "Other", "XXX"];
  categories = ["All Categories", "Movies", "TV", "Games", "Music", "Applications", "Documentaries", "Anime", "Other", "XXX"];

  filters = [];

  _sortingValues = [null, "time", "size", "seeders", "leechers"];
  sortings = ["Default", "By Time", "By Size", "By Seeders", "By Leechers"];

  sortingOrders = [];
  supportsPagination = true;

  async search(query, categoryIndex, filterIndex, sortingIndex, sortingOrderIndex, page) {
    const encoded = encodeURIComponent(query);
    const pageNum = (!page || page <= 0) ? 1 : page;
    const rootUrl = "https://1337x.to";
    const cat = this._categoryValues[categoryIndex] ?? null;
    const sort = this._sortingValues[sortingIndex] ?? null;

    let url;
    if (cat === null && sort === null) {
      url = `${rootUrl}/search/${encoded}/${pageNum}/`;
    } else if (cat !== null && sort === null) {
      url = `${rootUrl}/category-search/${encoded}/${cat}/${pageNum}/`;
    } else if (cat === null && sort !== null) {
      url = `${rootUrl}/sort-search/${encoded}/${sort}/desc/${pageNum}/`;
    } else {
      url = `${rootUrl}/sort-category-search/${encoded}/${cat}/${sort}/desc/${pageNum}/`;
    }

    const res = await Network.get(url);
    const { torrents, previousPage, currentPage, nextPage } = this._parseHtml(res.body);

    // Populate magnets & infoHashes from detail pages in batches of 10
    const batchSize = 10;
    for (let start = 0; start < torrents.length; start += batchSize) {
      const slice = torrents.slice(start, start + batchSize);
      await Promise.all(slice.map(async (t) => {
        if (!t.sourceUrl) return;
        try {
          const detailRes = await Network.get(t.sourceUrl);
          const { magnet, infoHash } = this._parseDetailPage(detailRes.body);
          if (magnet) t.magnet = magnet;
          if (infoHash) t.infoHash = infoHash;
        } catch (_) {}
      }));
    }

    return { torrents, previousPage, currentPage, nextPage };
  }

  _parseHtml(html) {
    const doc = HtmlDocument.parse(html);
    try {
      const table = doc.querySelector("table.table-list");
      if (!table) throw new Error("No torrents found with the specified name.");
      const tableBody = table.querySelector("tbody");
      if (!tableBody) throw new Error("No torrents found with the specified name.");

      const torrents = [];
      for (const row of tableBody.querySelectorAll("tr")) {
        const anchor = row.querySelector('td.coll-1 a[href^="/torrent/"]');
        if (!anchor) continue;

        const name = anchor.text.trim();
        const href = anchor.attr("href") || "";
        const sourceUrl = href ? `https://1337x.to${href}` : null;
        let infoHash = href.startsWith("/torrent/") ? href.substring("/torrent/".length).split("/")[0] : "";

        const seeders = row.querySelector("td.coll-2")?.text.trim() || "0";
        const leechers = row.querySelector("td.coll-3")?.text.trim() || "0";
        const date = row.querySelector("td.coll-date")?.text.trim() || "N/A";
        const sizeEl = row.querySelector("td.coll-4");
        const size = sizeEl ? (sizeEl.ownText || sizeEl.text.trim() || "N/A") : "N/A";

        torrents.push({
          infoHash: infoHash,
          name: name,
          magnet: "",
          size: size,
          date: date,
          seeders: seeders,
          leechers: leechers,
          totalDownloads: "N/A",
          sourceUrl: sourceUrl
        });
      }

      if (torrents.length === 0) {
        throw new Error("No torrents found with the specified name.");
      }

      let currentPage = null;
      let previousPage = null;
      let nextPage = null;

      const activeEl = doc.querySelector("div.pagination li.active a, div.pagination li.active");
      if (activeEl) {
        const curr = parseInt(activeEl.text.trim(), 10);
        if (!isNaN(curr)) {
          currentPage = curr;
          if (curr > 1) previousPage = curr - 1;
          const hasNext = doc.querySelectorAll("div.pagination li a").some(a => {
            const txt = a.text.trim();
            return txt === ">>" || txt === String(curr + 1);
          });
          if (hasNext) nextPage = curr + 1;
        }
      }

      return { torrents, previousPage, currentPage, nextPage };
    } finally {
      doc.dispose();
    }
  }

  _parseDetailPage(html) {
    const doc = HtmlDocument.parse(html);
    try {
      const magnetAnchor = doc.querySelector('a[href^="magnet:?"], a[href^="magnet:"]');
      const infoHashSpan = doc.querySelector("div.infohash-box span");
      const magnet = magnetAnchor ? (magnetAnchor.attr("href") || "") : "";
      let infoHash = infoHashSpan ? infoHashSpan.text.trim() : "";
      if (!infoHash && magnet) {
        infoHash = Utils.extractInfoHash(magnet);
      }
      return { magnet, infoHash };
    } finally {
      doc.dispose();
    }
  }
}

registerSource(new LeetxSource());
