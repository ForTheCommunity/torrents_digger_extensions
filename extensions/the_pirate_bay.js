class ThePirateBaySource extends TorrentSource {
  name = "The Pirate Bay";
  key = "the_pirate_bay";
  version = "1.0.0";
  description = "Search The Pirate Bay via active proxy mirrors";
  author = "Torrents Digger";
  isNsfw = false;

  _categoryValues = [
    "0",
    "100", "101", "102", "103", "104", "199",
    "200", "201", "202", "203", "204", "205", "206", "207", "208", "209", "210", "211", "212", "299",
    "300", "301", "302", "303", "304", "305", "306", "399",
    "400", "401", "402", "403", "404", "405", "406", "407", "408", "499",
    "500", "501", "502", "503", "504", "505", "506", "507", "599",
    "600", "601", "602", "603", "604", "605", "699"
  ];
  categories = [
    "All Categories",
    "Audio", "Music", "AudioBooks", "Sound Clips", "FLAC", "Other Audios",
    "Video", "Movies", "Movies DVDR", "Music Videos", "Movie Clips", "Tv Shows", "Handheld",
    "HD Movies", "HD Tv Shows", "3D", "CAM / TS", "UHD / 4K Movies", "UHD / 4K TV Shows", "Other Videos",
    "Applications", "Windows", "Mac", "UNIX", "Handheld Applications", "IOS", "Android", "Other OS",
    "Games", "PC Games", "Mac Games", "PSx Games", "XBOX 360", "Wii", "Handheld Games", "IOS Games", "Android Games", "Other Games",
    "Porn", "Porn Movies", "Porn DVDR Movies", "Porn Pictures", "Porn Games", "Porn HD Movies", "Porn Movie Clips", "Porn UHD 4K Movies", "Other Porns",
    "Other", "E-Books", "Comics", "Pictures", "Covers", "Physibles", "Other Others"
  ];

  filters = [];

  _sortingValues = ["4", "6", "8", "10"];
  sortings = ["By Date", "By Size", "By Seeders", "By Leechers"];

  _sortingOrderValues = ["0", "1"];
  sortingOrders = ["Ascending Order", "Descending Order"];

  _customListingPaths = ["/recent", "/top/201", "/top/211", "/top/205", "/top/212"];
  customListings = ["Latests", "Top Movies", "Top UHD Movies", "Top Tv Shows", "Top UHD Tv Shows"];

  supportsPagination = true;

  async _getActiveDomain() {
    const tpbProxies = [
      "https://thepiratebay11.com",
      "https://thepiratebay10.info",
      "https://thepiratebay7.com",
      "https://thepiratebay0.org",
      "https://thepiratebay10.xyz",
      "https://pirateproxylive.org",
      "https://thehiddenbay.com",
      "https://piratebay.live",
      "https://thepiratebay.zone",
      "https://tpb.party",
      "https://thepiratebay.party",
      "https://piratebay.party",
      "https://piratebayproxy.live",
      "https://thepiratebay.xyz",
      "https://pirate-proxy.thepiratebay.rocks",
      "https://thepiratebay10.org",
      "https://pirateproxy.live",
      "https://thepiratebay1.live",
      "https://thepiratebays.info",
      "https://thepiratebays.live",
      "https://thepiratebay1.top",
      "https://thepiratebay1.info",
      "https://thepiratebay.rocks",
      "https://thepiratebay.vet"
    ];

    for (const proxyUrl of tpbProxies) {
      try {
        const res = await Network.get(proxyUrl);
        if (res.body && res.body.includes("https://piratebayproxy.info")) {
          return proxyUrl;
        }
      } catch (_) {}
    }
    return "https://pirateproxylive.org";
  }

  async search(query, categoryIndex, filterIndex, sortingIndex, sortingOrderIndex, page) {
    const rootUrl = await this._getActiveDomain();
    const catVal = this._categoryValues[categoryIndex] || "0";
    let sortingVal = parseInt(this._sortingValues[sortingIndex] || "8", 10);
    const orderVal = parseInt(this._sortingOrderValues[sortingOrderIndex] || "1", 10);
    if (orderVal === 1) {
      sortingVal -= 1;
    }
    const pageNum = page || 1;
    const url = `${rootUrl}/search/${encodeURIComponent(query)}/${pageNum}/${sortingVal}/${catVal}`;
    return this._fetchAndParse(url);
  }

  async searchCustom(listingIndex) {
    const suffix = this._customListingPaths[listingIndex];
    if (!suffix) throw new Error(`Invalid TPB custom listing index: ${listingIndex}`);
    const rootUrl = await this._getActiveDomain();
    return this._fetchAndParse(`${rootUrl}${suffix}`);
  }

  async _fetchAndParse(url) {
    const res = await Network.get(url);
    const doc = HtmlDocument.parse(res.body);

    try {
      const table = doc.querySelector('table[id="searchResult"]');
      if (!table) throw new Error("Didn't found Table...");
      const tableBody = table.querySelector("tbody");
      if (!tableBody) throw new Error("No torrents found with the specified name.");

      const torrents = [];
      let currentPage = null;
      let previousPage = null;
      let nextPage = null;

      for (const row of tableBody.querySelectorAll("tr")) {
        const tds = row.querySelectorAll("td");
        if (tds.length >= 7) {
          const nameAnchor = tds[1].querySelector("a");
          if (!nameAnchor) continue;
          const name = nameAnchor.innerHtml;
          const sourceUrl = nameAnchor.attr("href");
          const date = tds[2].innerHtml
            .replace(/&nbsp;/g, " ")
            .replace(/<b>/g, "")
            .replace(/<\/b>/g, "");
          const magnet = tds[3].querySelector("a")?.attr("href");
          if (!magnet) continue;

          torrents.push({
            infoHash: Utils.extractInfoHash(magnet),
            name: name,
            magnet: magnet,
            size: tds[4].innerHtml.replace(/&nbsp;/g, " "),
            date: date,
            seeders: tds[5].innerHtml,
            leechers: tds[6].innerHtml,
            totalDownloads: "N/A",
            sourceUrl: sourceUrl
          });
        } else if (tds.length > 0) {
          const tdEl = tds[0];
          const bTag = tdEl.querySelector("b");
          if (bTag) {
            const curr = parseInt(bTag.innerHtml.trim(), 10);
            if (!isNaN(curr)) currentPage = curr;
          }
          if (currentPage !== null) {
            for (const link of tdEl.querySelectorAll("a")) {
              const img = link.querySelector("img");
              if (img) {
                const altText = img.attr("alt") || "";
                if (altText === "Previous") previousPage = currentPage - 1;
                else if (altText === "Next") nextPage = currentPage + 1;
              }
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

registerSource(new ThePirateBaySource());
