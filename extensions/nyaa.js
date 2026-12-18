class NyaaSource extends TorrentSource {
  name = "Nyaa";
  key = "nyaa";
  version = "1.0.0";
  description = "Search anime, audio, software, and more on Nyaa.si";
  author = "Torrents Digger";
  isNsfw = false;

  _categoryValues = [
    "0_0",
    "1_0", "1_1", "1_2", "1_3", "1_4",
    "2_0", "2_1", "2_1",
    "3_0", "3_1", "3_2", "3_3",
    "4_0", "4_1", "4_2", "4_3", "4_4",
    "5_0", "5_1", "5_2",
    "6_0", "6_1", "6_2"
  ];
  categories = [
    "All Categories",
    "Anime", "Anime Music Video", "Anime English Translated", "Anime Non English Translated", "Anime Raw",
    "Audio", "Audio Lossless", "Audio Lossy",
    "Literature", "Literature English Translated", "Literature Non English Translated", "Literature Raw",
    "Live Action", "Live Action English Translated", "Live Action Idol Promotional Video", "Live Action Non English Translated", "Live Action Raw",
    "Pictures", "Pictures Graphics", "Pictures Photos",
    "Software", "Software Applications", "Software Games"
  ];

  _filterValues = [0, 1, 2];
  filters = ["No Filter", "Trusted Only", "No Remakes"];

  _sortingValues = ["comments", "size", "id", "seeders", "leechers", "downloads"];
  sortings = ["By Comments", "By Size", "By Date", "By Seeders", "By Leechers", "By Total Downloads"];

  _sortingOrderValues = ["asc", "desc"];
  sortingOrders = ["Ascending Order", "Descending Order"];

  _customListingUrls = ["https://nyaa.si", "https://nyaa.si/?s=seeders&o=desc"];
  customListings = ["Latests", "Trendings"];

  supportsPagination = true;

  async search(query, categoryIndex, filterIndex, sortingIndex, sortingOrderIndex, page) {
    const cat = this._categoryValues[categoryIndex] || "0_0";
    const filter = this._filterValues[filterIndex] !== undefined ? this._filterValues[filterIndex] : 0;
    const sort = this._sortingValues[sortingIndex] || "seeders";
    const order = this._sortingOrderValues[sortingOrderIndex] || "desc";
    const pageNum = page || 0;

    const url = `https://nyaa.si/?f=${filter}&c=${cat}&q=${encodeURIComponent(query)}&s=${sort}&o=${order}&p=${pageNum}`;
    return this._fetchAndParse(url);
  }

  async searchCustom(listingIndex) {
    const url = this._customListingUrls[listingIndex];
    if (!url) throw new Error(`Invalid Nyaa custom listing index: ${listingIndex}`);
    return this._fetchAndParse(url);
  }

  async _fetchAndParse(url) {
    const res = await Network.get(url);
    const doc = HtmlDocument.parse(res.body);

    try {
      const div = doc.querySelector('div[class="table-responsive"]');
      if (!div) throw new Error("No torrents found with the specified name.");
      const table = div.querySelector("table");
      if (!table) throw new Error("No Table Found.....");
      const tableBody = table.querySelector("tbody");
      if (!tableBody) throw new Error("Didn't found Table Body.");

      const torrents = [];
      for (const row of tableBody.querySelectorAll("tr")) {
        const tds = row.querySelectorAll("td");
        if (tds.length < 8) continue;

        const aName = tds[1].querySelectorAll("a");
        const torrentLinks = tds[2].querySelectorAll("a");
        if (aName.length === 0 || torrentLinks.length <= 1) continue;

        const nameIndex = aName.length >= 2 ? 1 : 0;
        const name = aName[nameIndex].attr("title") || "Name title attribute missing";
        const href = aName[nameIndex].attr("href");
        const sourceUrl = href ? `https://nyaa.si${href}` : null;

        const magnet = torrentLinks[1].attr("href") || "";
        if (!magnet) continue;

        torrents.push({
          infoHash: Utils.extractInfoHash(magnet),
          name: name,
          magnet: magnet,
          size: tds[3].innerHtml,
          date: tds[4].innerHtml,
          seeders: tds[5].innerHtml,
          leechers: tds[6].innerHtml,
          totalDownloads: tds[7].innerHtml,
          sourceUrl: sourceUrl
        });
      }

      let currentPage = null;
      let previousPage = null;
      let nextPage = null;

      const activeLi = doc.querySelector("li.active");
      if (activeLi) {
        const curr = parseInt(activeLi.text.trim(), 10);
        if (!isNaN(curr)) {
          currentPage = curr;
          const prevLi = doc.querySelector("li.previous");
          if (prevLi) {
            const cls = prevLi.attr("class") || "";
            if (!cls.includes("disabled") && !cls.includes("unavailable")) {
              previousPage = curr - 1;
            }
          }
          const nextLi = doc.querySelector("li.next");
          if (nextLi) {
            const cls = nextLi.attr("class") || "";
            if (!cls.includes("disabled") && !cls.includes("unavailable")) {
              nextPage = curr + 1;
            }
          }
        }
      }

      return { torrents, previousPage, currentPage, nextPage };
    } finally {
      doc.dispose();
    }
  }
}

registerSource(new NyaaSource());
