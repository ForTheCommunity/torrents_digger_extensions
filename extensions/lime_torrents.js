class LimeTorrentsSource extends TorrentSource {
  name = "Lime Torrents";
  key = "lime_torrents";
  version = "1.0.0";
  description = "Search torrents on LimeTorrents.lol";
  author = "Torrents Digger";
  isNsfw = false;

  _categoryValues = ["all", "anime", "applications", "games", "movies", "music", "tv", "other"];
  categories = ["All Categories", "Anime", "Softwares", "Games", "Movies", "Music", "Tv", "Other"];

  filters = [];

  _sortingValues = ["date", "size", "seeds", "leechs"];
  sortings = ["By Date", "By Size", "By Seeders", "By Leechers"];

  sortingOrders = [];
  supportsPagination = true;

  async search(query, categoryIndex, filterIndex, sortingIndex, sortingOrderIndex, page) {
    const cat = this._categoryValues[categoryIndex] || "all";
    const sort = this._sortingValues[sortingIndex] || "seeds";
    const pageNum = page || 0;

    const url = `https://www.limetorrents.lol/search/${cat}/${encodeURIComponent(query)}/${sort}/${pageNum}/`;
    const res = await Network.get(url);
    const doc = HtmlDocument.parse(res.body);

    try {
      const div = doc.querySelector('div[id="content"]');
      if (!div) throw new Error("No Div Found....");
      const table = div.querySelector('table[class="table2"]');
      if (!table) throw new Error("No torrents found with the specified name.");
      const tableBody = table.querySelector("tbody");
      if (!tableBody) throw new Error("No Table Body Found......");

      let currentPage = null;
      let previousPage = null;
      let nextPage = null;

      const activeSpan = doc.querySelector("span.active");
      if (activeSpan) {
        const curr = parseInt(activeSpan.text.trim(), 10);
        if (!isNaN(curr)) {
          currentPage = curr;
          const nextAnchor = doc.querySelector("#next");
          if (nextAnchor && nextAnchor.tagName === "a") {
            nextPage = curr + 1;
          }
          const isPrevDisabled = doc.querySelectorAll("span.disabled")
            .some(el => el.text.includes("Previous page"));
          if (!isPrevDisabled && curr > 1) {
            previousPage = curr - 1;
          }
        }
      }

      const torrents = [];
      for (const row of tableBody.querySelectorAll("tr[bgcolor]")) {
        const tds = row.querySelectorAll("td");
        if (tds.length < 6) continue;

        const nameDiv = tds[0].querySelector("div.tt-name");
        const anchors = nameDiv ? nameDiv.querySelectorAll("a") : [];
        if (anchors.length === 0) continue;

        const torrentFileHyperlink = anchors[0].attr("href") || "N/A";
        const prefix = "http://itorrents.net/torrent/";
        const infoHashStart = torrentFileHyperlink.startsWith(prefix)
          ? torrentFileHyperlink.substring(prefix.length)
          : torrentFileHyperlink;
        const dotTorrentIndex = infoHashStart.indexOf(".torrent");
        if (dotTorrentIndex === -1) continue;
        const infoHash = infoHashStart.substring(0, dotTorrentIndex).toLowerCase();

        const href = anchors.length > 1 ? anchors[1].attr("href") : null;
        const sourceUrl = href ? `https://www.limetorrents.lol${href}` : null;

        const titleIndex = torrentFileHyperlink.indexOf("title=");
        if (titleIndex === -1) continue;
        const displayName = torrentFileHyperlink.substring(titleIndex + "title=".length);
        const magnet = `magnet:?xt=urn:btih:${infoHash}&dn=${displayName}`;

        const dateCatText = tds[1].text.trim();
        const inIndex = dateCatText.indexOf(" - in ");
        const date = inIndex !== -1 ? dateCatText.substring(0, inIndex).trim() : dateCatText;

        torrents.push({
          infoHash: infoHash,
          name: displayName,
          magnet: magnet,
          size: tds[2].text.trim(),
          date: date,
          seeders: tds[3].text.trim(),
          leechers: tds[4].text.trim(),
          totalDownloads: "N/A",
          sourceUrl: sourceUrl
        });
      }

      return { torrents, previousPage, currentPage, nextPage };
    } finally {
      doc.dispose();
    }
  }
}

registerSource(new LimeTorrentsSource());
