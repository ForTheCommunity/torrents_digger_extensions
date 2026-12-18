class SolidTorrentsSource extends TorrentSource {
  name = "Solid Torrents";
  key = "solid_torrents";
  version = "1.0.0";
  description = "Search torrents on SolidTorrents.to";
  author = "Torrents Digger";
  isNsfw = false;

  _categoryValues = [
    "", "1", "1-1", "1-2", "1-3", "1-4", "1-5", "1-6", "1-7", "1-8", "1-9", "1-11",
    "2", "2-1", "3", "4", "4-1", "4-2", "4-3",
    "5", "5-1", "5-2", "5-3",
    "6", "6-1", "6-2", "6-3", "6-4",
    "7", "7-1", "7-2", "7-3", "7-4",
    "8", "9", "10"
  ];
  categories = [
    "All Categories", "Other", "Audio", "Video", "Image", "Document", "Program",
    "Android", "Disk Image", "Source Code", "Database", "Archive",
    "Movies", "Movies Dub Dual Audio", "Tv",
    "Anime", "Anime Dub Dual Audio", "Anime Subbed", "Anime Raw",
    "Softwares", "Softwares Windows", "Softwares Mac", "Softwares Android",
    "Games", "Games Pc", "Games Mac", "Games Linux", "Games Android",
    "Music", "Music Mp3", "Music Lossless", "Music Album", "Music Video",
    "AudioBook", "Ebook Course", "XXX"
  ];

  filters = [];

  _sortingValues = ["relevance", "seeders", "created", "size", "leechers"];
  sortings = ["By Relevance", "By Seeders", "By Date", "By Size", "By Leechers"];

  sortingOrders = [];
  supportsPagination = true;

  async search(query, categoryIndex, filterIndex, sortingIndex, sortingOrderIndex, page) {
    const cat = this._categoryValues[categoryIndex] || "";
    const sort = this._sortingValues[sortingIndex] || "seeders";
    const pageNum = page || 0;

    const url = `https://solidtorrents.to/search?q=${encodeURIComponent(query)}&page=${pageNum}&sortBy=${sort}&category=${cat}`;
    const res = await Network.get(url);
    const doc = HtmlDocument.parse(res.body);

    try {
      let currentPage = null;
      let previousPage = null;
      let nextPage = null;

      const nav = doc.querySelector("nav.flex.items-center");
      if (nav) {
        const activeEl = nav.querySelector("span.bg-primary");
        if (activeEl) {
          const curr = parseInt(activeEl.text.trim(), 10);
          if (!isNaN(curr)) currentPage = curr;
        }
        for (const anchor of nav.querySelectorAll("a")) {
          const text = anchor.text.toLowerCase();
          if (text.includes("previous") && currentPage !== null) {
            previousPage = currentPage - 1;
          } else if (text.includes("next") && currentPage !== null) {
            nextPage = currentPage + 1;
          }
        }
      }

      const torrents = [];
      for (const itemEl of doc.querySelectorAll("div.space-y-4 > div.bg-white.rounded-lg")) {
        const anchorTag = itemEl.querySelector("h3.line-clamp-2 a");
        const name = anchorTag ? anchorTag.text.trim() : "N/A";
        const href = anchorTag ? anchorTag.attr("href") : null;
        const sourceUrl = href ? `https://bitsearch.to${href}` : null;

        const metaSpans = itemEl.querySelectorAll(".flex-wrap.items-center.gap-4.text-sm.text-gray-600 > span");
        let size = "N/A";
        let date = "N/A";
        for (const sp of metaSpans) {
          const valEl = sp.querySelector("span");
          if (!valEl) continue;
          const val = valEl.text.trim();
          if (sp.querySelector("i.fa-download")) size = val;
          else if (sp.querySelector("i.fa-calendar")) date = val;
        }
        if (size === "N/A" && metaSpans.length >= 2) {
          size = metaSpans[1].querySelector("span")?.text.trim() || "N/A";
        }
        if (date === "N/A" && metaSpans.length >= 3) {
          date = metaSpans[2].querySelector("span")?.text.trim() || "N/A";
        }
        const seedEl = itemEl.querySelector(".text-green-600 .font-medium");
        const leechEl = itemEl.querySelector(".text-red-600 .font-medium");
        const dlEl = itemEl.querySelector(".text-blue-600 .font-medium");
        const magnetEl = itemEl.querySelector("a[href^='magnet:?xt=urn:btih:']");

        const magnet = (magnetEl ? (magnetEl.attr("href") || "N/A") : "N/A").replace(/&amp;/g, "&");

        torrents.push({
          infoHash: Utils.extractInfoHash(magnet),
          name: name,
          magnet: magnet,
          size: size,
          date: date,
          seeders: seedEl ? seedEl.text.trim() : "N/A",
          leechers: leechEl ? leechEl.text.trim() : "N/A",
          totalDownloads: dlEl ? dlEl.text.trim() : "N/A",
          sourceUrl: sourceUrl
        });
      }

      return { torrents, previousPage, currentPage, nextPage };
    } finally {
      doc.dispose();
    }
  }
}

registerSource(new SolidTorrentsSource());
