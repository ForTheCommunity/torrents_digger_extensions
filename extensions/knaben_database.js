class KnabenDatabaseSource extends TorrentSource {
  name = "Knaben Database";
  key = "knaben_database";
  version = "1.0.0";
  description = "Search Knaben Database (API v2 JSON, RSS, or HTML)";
  author = "Torrents Digger";
  isNsfw = false;

  _categoryValues = [
    "000000000",
    "1000000", "1001000", "1002000", "1003000", "1004000", "1005000", "1006000",
    "2000000", "2001000", "2002000", "2003000", "2004000", "2005000", "2006000", "2007000", "2008000",
    "3000000", "3001000", "3002000", "3003000", "3004000", "3005000", "3006000", "3007000", "3008000",
    "4000000", "4001000", "4002000", "4003000", "4004000",
    "5000000", "5001000", "5002000", "5003000", "5004000", "5005000",
    "6000000", "6001000", "6002000", "6003000", "6004000", "6005000", "6006000", "6007000", "6008000",
    "7000000", "7001000", "7002000", "7003000", "7004000", "7005000", "7006000", "7007000", "7008000",
    "7009000", "7010000", "7011000", "7012000", "7013000", "7014000", "7015000",
    "8000000", "8001000", "8002000", "8003000",
    "9000000", "9001000", "9002000", "9003000", "9004000", "9005000",
    "10000000", "10001000"
  ];
  categories = [
    "All Categories",
    "Audio", "Audio Mp3", "Audio Lossless", "AudioBook", "Audio Video", "Audio Radio", "Audio Other",
    "Tv", "HD Tv", "SD Tv", "UHD Tv", "Tv Documentary", "Foreign Tv", "Sport Tv", "Cartoon Tv", "Other Tv",
    "Movies", "HD Movies", "SD Movies", "UHD Movies", "DVD Movies", "Foreign Movies", "Bollywood Movies", "3D Movies", "Other Movies",
    "PC", "PC Games", "PC Software", "PC Mac", "PC Unix",
    "XXX", "XXX Video", "XXX ImageSet", "XXX Games", "XXX Hentai", "Other XXX",
    "Anime", "Subbed Anime", "Dubbed Anime", "Dual Audio Anime", "Raw Anime", "Anime Music Video", "Anime Literature", "Anime Music", "Non English Translated Anime",
    "Console", "PS4", "PS3", "PS2", "PS1", "PS Vita", "PSP", "Xbox360", "Xbox", "Switch", "Nintendo Switch", "Nintendo Wii", "Nintendo WiiU", "Nintendo 3DS", "Nintendo GameCube", "Other Console",
    "Mobile", "Android Mobile", "IOS Mobile", "Other Mobile",
    "Books", "Ebooks", "Comics", "Magazines", "Technical Books", "Other Books",
    "Other", "Other Misc"
  ];

  filters = [];

  _sortingValues = ["bytes", "date", "seeders", "peers"];
  sortings = ["By Size", "By Date", "By Seeders", "By Leechers"];

  _sortingOrderValues = ["asc", "desc"];
  sortingOrders = ["Ascending Order", "Descending Order"];

  _customListingUrls = [
    "https://rss.knaben.org//3000000",
    "https://rss.knaben.org//2000000",
    "https://rss.knaben.org",
    "https://rss.knaben.org//6000000",
    "https://rss.knaben.org//4000000|7000000",
    "https://rss.knaben.org//1000000",
    "https://rss.knaben.org//9000000"
  ];
  customListings = [
    "Trending Movies", "Trending TV Shows", "All New Torrents",
    "Anime", "Games / PC", "Music / Audio", "Books / Ebooks"
  ];

  supportsPagination = true;

  async searchCustom(listingIndex) {
    const url = this._customListingUrls[listingIndex];
    if (!url) throw new Error(`Invalid Knaben custom listing index: ${listingIndex}`);
    return this._fetchAndDispatch(url);
  }

  _formatBytes(bytes) {
    const kb = 1024;
    const mb = kb * 1024;
    const gb = mb * 1024;
    const tb = gb * 1024;
    if (bytes >= tb) return `${(bytes / tb).toFixed(2)} TB`;
    if (bytes >= gb) return `${(bytes / gb).toFixed(2)} GB`;
    if (bytes >= mb) return `${(bytes / mb).toFixed(2)} MB`;
    if (bytes >= kb) return `${(bytes / kb).toFixed(2)} KB`;
    return `${bytes} B`;
  }

  async search(query, categoryIndex, filterIndex, sortingIndex, sortingOrderIndex, page) {
    const baseUrl = "https://api.knaben.org";
    const trimmedName = String(query || "").trim();
    const endpoint = trimmedName.length === 0
      ? "v2/browse"
      : `v2/search?q=${encodeURIComponent(trimmedName)}`;

    const queryParams = [];
    const catVal = this._categoryValues[categoryIndex] || "000000000";
    if (catVal !== "000000000" && catVal !== "0") {
      queryParams.push(`c=${catVal}`);
    }
    if (catVal.startsWith("5")) {
      queryParams.push("xxx");
    }
    const sortVal = this._sortingValues[sortingIndex] || "seeders";
    const orderVal = this._sortingOrderValues[sortingOrderIndex] || "desc";
    queryParams.push(`o=${sortVal}`);
    queryParams.push(`d=${orderVal}`);

    const p = (!page || page < 1) ? 1 : page;
    const size = 100;
    const from = (p - 1) * size;
    queryParams.push(`f=${from}`);
    queryParams.push(`s=${size}`);

    const qs = queryParams.join("&");
    const url = endpoint.includes("?") ? `${baseUrl}/${endpoint}&${qs}` : `${baseUrl}/${endpoint}?${qs}`;
    return this._fetchAndDispatch(url);
  }

  async _fetchAndDispatch(url) {
    const res = await Network.get(url);
    const body = res.body || "";
    const trimmed = body.trim();

    if (trimmed.startsWith("{")) {
      return this._parseJson(body, res.url || url);
    }
    if (trimmed.includes("<rss") || trimmed.includes("<?xml") || trimmed.includes("<item>")) {
      return this._parseRss(body);
    }
    return this._parseHtml(body);
  }

  _parseJson(jsonStr, uri) {
    const resp = JSON.parse(jsonStr);
    const hits = Array.isArray(resp.hits) ? resp.hits : [];
    if (hits.length === 0) {
      throw new Error("No torrents found with the specified name.");
    }

    const torrents = [];
    for (const rawHit of hits) {
      if (!rawHit || typeof rawHit !== "object") continue;
      const magnet = rawHit.magnetUrl || "";
      const hashRaw = rawHit.hash ? String(rawHit.hash).toLowerCase() : Utils.extractInfoHash(magnet);
      const bytes = rawHit.bytes !== undefined && rawHit.bytes !== null ? Number(rawHit.bytes) : null;
      const dateRaw = rawHit.date ? String(rawHit.date) : "";
      const seedersNum = rawHit.liveSeeders !== undefined && rawHit.liveSeeders !== null
        ? rawHit.liveSeeders : rawHit.seeders;
      const leechersNum = rawHit.livePeers !== undefined && rawHit.livePeers !== null
        ? rawHit.livePeers : rawHit.peers;

      torrents.push({
        infoHash: hashRaw,
        name: rawHit.title || "",
        magnet: magnet,
        size: bytes !== null ? this._formatBytes(bytes) : "",
        date: dateRaw ? dateRaw.split("T")[0] : "",
        seeders: seedersNum !== undefined && seedersNum !== null ? String(Math.trunc(Number(seedersNum))) : "",
        leechers: leechersNum !== undefined && leechersNum !== null ? String(Math.trunc(Number(leechersNum))) : "",
        totalDownloads: rawHit.grabs !== undefined && rawHit.grabs !== null ? String(Math.trunc(Number(rawHit.grabs))) : "",
        sourceUrl: rawHit.details || rawHit.link || null
      });
    }

    let from = 0;
    let size = 100;
    if (uri && uri.includes("?")) {
      for (const pair of uri.split("?")[1].split("&")) {
        const parts = pair.split("=");
        if (parts[0] === "f") from = parseInt(parts[1], 10) || 0;
        else if (parts[0] === "s") size = Math.max(1, parseInt(parts[1], 10) || 100);
      }
    }

    const currentPage = Math.floor(from / size) + 1;
    const previousPage = currentPage > 1 ? currentPage - 1 : null;
    const totalHits = resp.total && typeof resp.total.value === "number" ? resp.total.value : 0;
    const nextPage = totalHits > from + torrents.length ? currentPage + 1 : null;

    return { torrents, previousPage, currentPage, nextPage };
  }

  _parseRss(xml) {
    const torrents = [];
    const reItem = /<item>([\s\S]*?)<\/item>/g;
    let match;
    while ((match = reItem.exec(xml)) !== null) {
      const itemXml = match[1];
      const titleM = itemXml.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/);
      const linkM = itemXml.match(/<link>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/link>/);
      const pubM = itemXml.match(/<pubDate>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/pubDate>/);
      const sizeM = itemXml.match(/Size:\s*([0-9.]+\s*[KMGT]?B)/);
      const sourceM = itemXml.match(/Source:\s*<a\s+href="([^"]+)"/);
      const magnetM = itemXml.match(/href="(magnet:\?[^"]+)"/);

      const link = linkM ? linkM[1].trim() : "";
      let magnet = link.startsWith("magnet:") ? link : (magnetM ? magnetM[1] : "");
      let sourceUrl = (!link.startsWith("magnet:") && link) ? link : (sourceM ? sourceM[1] : null);

      torrents.push({
        infoHash: Utils.extractInfoHash(magnet),
        name: titleM ? titleM[1].trim() : "",
        magnet: magnet,
        size: sizeM ? sizeM[1].trim() : "",
        date: pubM ? pubM[1].trim() : "",
        seeders: "",
        leechers: "",
        totalDownloads: "",
        sourceUrl: sourceUrl
      });
    }

    if (torrents.length === 0) {
      throw new Error("No torrents found in RSS feed.");
    }
    return { torrents, previousPage: null, currentPage: 1, nextPage: null };
  }

  _parseHtml(html) {
    if (html.includes("Total hits: 0")) {
      throw new Error("No torrents found with the specified name.");
    }
    const doc = HtmlDocument.parse(html);
    try {
      let currentPage = null;
      let previousPage = null;
      let nextPage = null;

      const nav = doc.querySelector("div.pageNumbers");
      if (nav) {
        const activeEl = nav.querySelector("a.active");
        if (activeEl) {
          const curr = parseInt(activeEl.text.trim(), 10);
          if (!isNaN(curr)) {
            currentPage = curr;
            const prevHref = nav.querySelector("a#prevPage")?.attr("href");
            if (prevHref) {
              const pVal = parseInt(prevHref.split("/")[4] || "", 10);
              if (!isNaN(pVal) && pVal < curr) previousPage = pVal;
            }
            const nextHref = nav.querySelector("a#nextPage")?.attr("href");
            if (nextHref) {
              const pVal = parseInt(nextHref.split("/")[4] || "", 10);
              if (!isNaN(pVal) && pVal > curr) nextPage = pVal;
            }
          }
        }
      }

      const torrents = [];
      const tableBody = doc.querySelector("tbody");
      if (tableBody) {
        for (const row of tableBody.querySelectorAll("tr.text-nowrap.border-start")) {
          const tds = row.querySelectorAll("td");
          if (tds.length < 7) continue;

          const ih = row.attr("data-id");
          if (!ih || !/^[0-9a-fA-F]{40}$/.test(ih)) continue;

          const titleAnchor = tds[1].querySelector("a");
          if (!titleAnchor) continue;

          const name = titleAnchor.attr("title") || titleAnchor.text.trim();
          const magnet = titleAnchor.attr("href") || "";
          if (!magnet.startsWith("magnet:")) continue;

          torrents.push({
            infoHash: ih.toLowerCase(),
            name: name,
            magnet: magnet,
            size: tds[2].text.trim(),
            date: tds[3].text.trim(),
            seeders: tds[4].text.trim(),
            leechers: tds[5].text.trim(),
            totalDownloads: "N/A",
            sourceUrl: tds[6].querySelector("a")?.attr("href") || null
          });
        }
      }

      return { torrents, previousPage, currentPage, nextPage };
    } finally {
      doc.dispose();
    }
  }
}

registerSource(new KnabenDatabaseSource());
