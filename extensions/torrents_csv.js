class TorrentsCsvSource extends TorrentSource {
  name = "Torrents Csv";
  key = "torrents_csv";
  version = "1.0.0";
  description = "Search torrents via the Torrents-CSV JSON API";
  author = "Torrents Digger";
  isNsfw = false;

  categories = [];
  filters = [];
  sortings = [];
  sortingOrders = [];
  supportsPagination = true;

  async search(query, categoryIndex, filterIndex, sortingIndex, sortingOrderIndex, page) {
    const encoded = encodeURIComponent(query);
    const url = (page !== null && page !== undefined)
      ? `https://torrents-csv.com/service/search?q=${encoded}&after=${page}`
      : `https://torrents-csv.com/service/search?q=${encoded}`;

    const res = await Network.get(url);
    const jsonRoot = JSON.parse(res.body);
    const torrentsJson = Array.isArray(jsonRoot.torrents) ? jsonRoot.torrents : [];
    const nextPage = typeof jsonRoot.next === "number" ? Math.trunc(jsonRoot.next) : null;

    const torrents = [];
    for (const item of torrentsJson) {
      if (!item || typeof item !== "object") continue;
      const infohashRaw = item.infohash || "";
      const name = item.name || "";
      const sizeBytes = Number(item.size_bytes || 0);
      const createdUnix = Number(item.created_unix || 0);
      const seeders = Number(item.seeders || 0);
      const leechers = Number(item.leechers || 0);
      const completed = Number(item.completed || 0);

      const sizeStr = `${(sizeBytes / 1000000000.0).toFixed(2)} GB`;
      const dt = new Date(createdUnix * 1000);
      const yyyy = String(dt.getUTCFullYear()).padStart(4, "0");
      const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
      const dd = String(dt.getUTCDate()).padStart(2, "0");
      const dateStr = `${yyyy}-${mm}-${dd}`;
      const magnet = `magnet:?xt=urn:btih:${infohashRaw}&dn=${name}`;

      torrents.push({
        infoHash: String(infohashRaw).trim().toLowerCase(),
        name: name,
        magnet: magnet,
        size: sizeStr,
        date: dateStr,
        seeders: String(seeders),
        leechers: String(leechers),
        totalDownloads: String(completed),
        sourceUrl: null
      });
    }

    if (torrents.length === 0) {
      throw new Error("No torrents found with the specified name.");
    }

    return { torrents, previousPage: null, currentPage: null, nextPage };
  }
}

registerSource(new TorrentsCsvSource());
