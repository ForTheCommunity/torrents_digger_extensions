class SubsPleaseSource extends TorrentSource {
  name = "SubsPlease";
  key = "subsplease";
  version = "1.0.0";
  description = "Search anime releases via SubsPlease JSON API";
  author = "Torrents Digger";
  isNsfw = false;

  categories = [];
  filters = [];
  sortings = [];
  sortingOrders = [];
  customListings = ["Latest Releases"];
  supportsPagination = false;

  async searchCustom(listingIndex) {
    if (listingIndex !== 0) {
      throw new Error(`Invalid SubsPlease custom listing index: ${listingIndex}`);
    }
    return this.search("");
  }

  _formatBytes(bytes) {
    const kb = 1024;
    const mb = 1024 * kb;
    const gb = 1024 * mb;
    if (bytes >= gb) return `${(bytes / gb).toFixed(2)} GB`;
    if (bytes >= mb) return `${(bytes / mb).toFixed(2)} MB`;
    if (bytes >= kb) return `${(bytes / kb).toFixed(2)} KB`;
    return `${bytes} B`;
  }

  _parseSizeFromMagnet(magnet) {
    const parts = String(magnet).split("&xl=");
    if (parts.length < 2) return null;
    const m = parts[1].match(/^\d+/);
    if (!m) return null;
    const bytes = parseInt(m[0], 10);
    return isNaN(bytes) ? null : this._formatBytes(bytes);
  }

  async search(query) {
    const clean = String(query || "").trim();
    const url = clean.length === 0
      ? "https://subsplease.org/api/?f=latest&tz=$"
      : `https://subsplease.org/api/?f=search&tz=$&s=${encodeURIComponent(clean)}`;

    const res = await Network.get(url);
    const rootVal = JSON.parse(res.body);
    if (Array.isArray(rootVal) || !rootVal || typeof rootVal !== "object") {
      return { torrents: [], previousPage: null, currentPage: null, nextPage: null };
    }

    const torrents = [];
    for (const key of Object.keys(rootVal)) {
      const itemVal = rootVal[key];
      if (!itemVal || typeof itemVal !== "object") continue;

      const showName = itemVal.show || "";
      const episode = itemVal.episode || "";
      const date = itemVal.release_date || itemVal.time || "";
      const page = itemVal.page;
      let sourceUrl = null;
      if (page) {
        if (String(page).startsWith("http")) sourceUrl = page;
        else if (String(page).startsWith("/")) sourceUrl = `https://subsplease.org${page}`;
        else sourceUrl = `https://subsplease.org/shows/${page}`;
      }

      const downloads = Array.isArray(itemVal.downloads) ? itemVal.downloads : [];
      for (const dl of downloads) {
        if (!dl || typeof dl !== "object") continue;
        const magnet = dl.magnet;
        if (!magnet || !String(magnet).trim()) continue;

        let sizeStr = null;
        if (typeof dl.xl === "number") sizeStr = this._formatBytes(Math.trunc(dl.xl));
        else if (typeof dl.xl === "string") {
          const parsed = parseInt(dl.xl, 10);
          if (!isNaN(parsed)) sizeStr = this._formatBytes(parsed);
        }
        if (!sizeStr) sizeStr = this._parseSizeFromMagnet(magnet) || "";

        let name;
        const dnParts = magnet.split("&dn=");
        if (dnParts.length > 1) {
          const encodedName = dnParts[1].split("&")[0].replace(/\+/g, " ");
          try {
            name = decodeURIComponent(encodedName);
          } catch (_) {
            name = encodedName;
          }
        } else {
          const resStr = dl.res || "";
          name = resStr
            ? `[SubsPlease] ${showName} - ${episode} [${resStr}p]`
            : `[SubsPlease] ${showName} - ${episode}`;
        }

        torrents.push({
          infoHash: Utils.extractInfoHash(magnet),
          name: name,
          magnet: magnet,
          size: sizeStr,
          date: date,
          seeders: "0",
          leechers: "0",
          totalDownloads: "0",
          sourceUrl: sourceUrl
        });
      }
    }

    return { torrents, previousPage: null, currentPage: null, nextPage: null };
  }
}

registerSource(new SubsPleaseSource());
