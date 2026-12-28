class TheRarBgSource extends TorrentSource {
  name = "TheRARBG";
  key = "therarbg";
  version = "1.1.0";
  description = "Search torrents on TheRARBG.com";
  author = "Torrents Digger";
  isNsfw = false;

  _categoryValues = [null, "Movies", "TV", "Games", "Music", "Anime", "Apps", "Other", "Books", "XXX"];
  categories = ["All Categories", "Movies", "TV", "Games", "Music", "Anime", "Apps", "Other", "Books", "XXX"];

  filters = [];

  _sortingValues = [null, "-se", "-le", "-s"];
  sortings = ["Default", "Seeders", "Leechers", "Size"];

  sortingOrders = [];
  _customListingUrls = [
    "https://therarbg.com/trending/10/ALL/1D/",
    "https://therarbg.com/trending/100/Movies/3D/",
    "https://therarbg.com/trending/100/TV/3D/",
    "https://therarbg.com/trending/100/Music/3D/",
    "https://therarbg.com/trending/100/Books/3D/",
    "https://therarbg.com/trending/100/XXX/3D/",
    "https://therarbg.com/top/100/Movies/latest/",
    "https://therarbg.com/get-posts/keywords:2160p:category:Movies:time:60D/",
    "https://therarbg.com/get-posts/category:Movies:order:-se/",
    "https://therarbg.com/top/100/XXX/4K/"
  ];
  customListings = [
    "Trending 10 (All Categories)",
    "Trending 100 Movies",
    "Trending 100 TV",
    "Trending 100 Music",
    "Trending 100 Books",
    "Trending 100 XXX",
    "Latest 100 Movies",
    "4K Movies",
    "Top 100 Popular Movies",
    "4K XXX"
  ];
  supportsPagination = true;

  async search(query, categoryIndex, filterIndex, sortingIndex, sortingOrderIndex, page) {
    const cleanName = String(query || "").trim().replace(/:/g, " ");
    const pageNum = (!page || page <= 0) ? 1 : page;
    const base = "https://therarbg.com";

    let path = "/get-posts/";
    const segments = [];
    if (cleanName) segments.push(`keywords:${encodeURIComponent(cleanName)}`);
    const cat = this._categoryValues[categoryIndex] ?? null;
    if (cat !== null) segments.push(`category:${cat}`);
    const sort = this._sortingValues[sortingIndex] ?? null;
    if (sort !== null) segments.push(`order:${sort}`);

    if (segments.length > 0) {
      path += `${segments.join(":")}/`;
    }

    const url = pageNum > 1 ? `${base}${path}?page=${pageNum}` : `${base}${path}`;
    return this._fetchAndPopulateDetails(url, pageNum);
  }

  async searchCustom(listingIndex) {
    const url = this._customListingUrls[listingIndex];
    if (!url) throw new Error(`Invalid TheRARBG custom listing index: ${listingIndex}`);
    return this._fetchAndPopulateDetails(url, 1);
  }

  async _fetchAndPopulateDetails(url, fallbackPage) {
    const res = await Network.get(url);

    // TheRARBG serves an HTTP 200 JS/cookie verification interstitial when no
    // verified session cookie is present; surface it to the visible WebView
    // verification dialog instead of reporting "No torrents found".
    const body = String(res.body || "");
    if (
      body.includes("Please allow cookies for this site to use search") ||
      body.includes("Please enable JavaScript to use search")
    ) {
      throw new Error(`CLOUDFLARE_CHALLENGE:${url}`);
    }

    let currentPage = fallbackPage;
    const finalUrl = res.url || url;
    if (finalUrl.includes("page=")) {
      const pagePart = finalUrl.split("page=")[1].split("&")[0];
      const parsed = parseInt(pagePart, 10);
      if (!isNaN(parsed)) currentPage = parsed;
    }

    const { torrents, previousPage, nextPage } = this._parseHtml(res.body, currentPage);
    return { torrents, previousPage, currentPage, nextPage };
  }

  async getDetails(torrent) {
    if ((torrent.magnet && torrent.infoHash) || !torrent.sourceUrl) {
      return torrent;
    }
    const detailRes = await Network.get(torrent.sourceUrl);
    const body = String(detailRes.body || "");
    if (
      body.includes("Please allow cookies for this site to use search") ||
      body.includes("Please enable JavaScript to use search")
    ) {
      throw new Error(`CLOUDFLARE_CHALLENGE:${torrent.sourceUrl}`);
    }
    const { magnet, infoHash, downloads } = this._parseDetailPageFull(body);
    return {
      magnet,
      infoHash,
      totalDownloads: downloads || torrent.totalDownloads || ""
    };
  }

  _parseHtml(html, currentPage) {
    const doc = HtmlDocument.parse(html);
    try {
      const rows = doc.querySelectorAll("table.sortableTable tbody tr, table.dataTable tbody tr, table tbody tr");
      const torrents = [];

      for (const tr of rows) {
        const linkEl = tr.querySelector('a[href*="/post-detail/"]');
        if (!linkEl) continue;

        const name = linkEl.text.trim();
        if (!name) continue;

        const href = linkEl.attr("href");
        const sourceUrl = href ? (href.startsWith("http") ? href : `https://therarbg.com${href}`) : null;

        const tds = tr.querySelectorAll("td");
        let date = "";
        let size = "";
        let seeders = "";
        let leechers = "";

        for (const td of tds) {
          const idAttr = td.attr("id") || "";
          const styleAttr = td.attr("style") || "";
          const text = td.text.trim();

          if (idAttr === "added" || (text.length === 10 && text[4] === "-" && text[7] === "-")) {
            if (!date) date = text;
          } else if (
            idAttr === "size" ||
            text.endsWith("GB") ||
            text.endsWith("MB") ||
            text.endsWith("KB") ||
            text.endsWith("TB") ||
            text.endsWith("bytes")
          ) {
            if (!size) size = text.replace(/\u00a0/g, " ");
          } else if (idAttr === "seeders" || styleAttr.includes("color: green")) {
            seeders = text;
          } else if (idAttr === "leechers" || styleAttr.includes("color: red")) {
            leechers = text;
          }
        }

        if (tds.length >= 8) {
          if (!date) date = tds[3].text.trim();
          if (!size) size = tds[5].text.trim().replace(/\u00a0/g, " ");
          if (!seeders) seeders = tds[6].text.trim();
          if (!leechers) leechers = tds[7].text.trim();
        }

        torrents.push({
          infoHash: "",
          name: name,
          magnet: "",
          size: size,
          date: date,
          seeders: seeders,
          leechers: leechers,
          totalDownloads: "",
          sourceUrl: sourceUrl
        });
      }

      if (torrents.length === 0) {
        throw new Error("No torrents found with the specified name.");
      }

      return {
        torrents,
        previousPage: currentPage > 1 ? currentPage - 1 : null,
        currentPage,
        nextPage: currentPage + 1
      };
    } finally {
      doc.dispose();
    }
  }

  _parseDetailPageFull(content) {
    const trimmed = String(content || "").trim();
    if (trimmed.startsWith("{")) {
      try {
        const val = JSON.parse(trimmed);
        if (val && typeof val === "object") {
          let magnet = "";
          let infoHash = "";
          let downloads = "";

          if (typeof val.magnet === "string") magnet = val.magnet;
          else if (typeof val.download === "string" && val.download.startsWith("magnet:")) magnet = val.download;

          if (typeof val.info_hash === "string") infoHash = val.info_hash.toLowerCase();
          else if (typeof val.hash === "string") infoHash = val.hash.toLowerCase();

          if (typeof val.downloads === "string") downloads = val.downloads;
          else if (typeof val.downloads === "number") downloads = String(Math.trunc(val.downloads));

          if (!infoHash && magnet) infoHash = Utils.extractInfoHash(magnet);
          if (magnet || infoHash) return { magnet, infoHash, downloads };
        }
      } catch (_) {}
    }

    const doc = HtmlDocument.parse(content);
    try {
      let magnet = doc.querySelector('a[href^="magnet:?"], a[href^="magnet:"]')?.attr("href") || "";
      let infoHash = doc.querySelector("span.info-hash-value, .info-hash-value")?.text.trim().toLowerCase() || "";
      let downloads = "";

      for (const tr of doc.querySelectorAll("table.detailTable tr, table tr")) {
        const thText = tr.querySelector("th")?.text.trim().toLowerCase() || "";
        if (thText.startsWith("download")) {
          const tdText = tr.querySelector("td")?.text.trim() || "";
          if (tdText) downloads = tdText;
        }
      }

      if (!magnet) {
        const mat = content.match(/magnet:\?xt=urn:btih:[a-zA-Z0-9]+[^"'\s<>]*/);
        if (mat) magnet = mat[0];
      }
      if (magnet.includes("&amp;")) magnet = magnet.replace(/&amp;/g, "&");
      if (!infoHash && magnet) infoHash = Utils.extractInfoHash(magnet);
      if (!magnet && infoHash) magnet = `magnet:?xt=urn:btih:${infoHash}`;

      return { magnet, infoHash, downloads };
    } finally {
      doc.dispose();
    }
  }
}

registerSource(new TheRarBgSource());
