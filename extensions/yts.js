class YtsSource extends TorrentSource {
  name = "YTS";
  key = "yts";
  version = "1.0.0";
  description = "Search movies on YTS.gg";
  author = "Torrents Digger";
  isNsfw = false;

  _categoryValues = [
    "all", "action", "adventure", "animation", "biography", "comedy", "crime",
    "documentary", "drama", "family", "fantasy", "film-noir", "game-show",
    "history", "horror", "music", "musical", "mystery", "news", "reality-tv",
    "romance", "sci-fi", "sport", "talk-show", "thriller", "war", "western"
  ];
  categories = [
    "All", "Action", "Adventure", "Animation", "Biography", "Comedy", "Crime",
    "Documentary", "Drama", "Family", "Fantasy", "Film-Noir", "Game-Show",
    "History", "Horror", "Music", "Musical", "Mystery", "News", "Reality-TV",
    "Romance", "Sci-Fi", "Sport", "Talk-Show", "Thriller", "War", "Western"
  ];

  _filterValues = ["all", "480p", "720p", "1080p", "1080p.x265", "2160p", "3D"];
  filters = ["All", "480p", "720p", "1080p", "1080p.x265", "2160p", "3D"];

  _sortingValues = [
    "latest", "oldest", "featured", "seeds", "peers",
    "year", "rating", "likes", "rt_audience", "alphabetical", "downloads"
  ];
  sortings = [
    "Latest", "Oldest", "Featured", "Seeds", "Peers",
    "Year", "IMDb Rating", "YTS Likes", "RT Audience", "Alphabetical", "Downloads"
  ];

  sortingOrders = [];
  _customListingUrls = [
    "https://yts.gg/trending-movies",
    "https://yts.gg/browse-movies/0/2160p/all/0/latest/0/all",
    "https://yts.gg/browse-movies/0/2160p/all/0/seeds/0/all"
  ];
  customListings = ["Trending Movies", "Latest 4K", "Most Seeded 4K"];
  supportsPagination = true;

  async search(query, categoryIndex, filterIndex, sortingIndex, sortingOrderIndex, page) {
    const cleanName = String(query || "").trim();
    const queryParam = cleanName.length === 0 ? "0" : encodeURIComponent(cleanName);
    const quality = this._filterValues[filterIndex] || "all";
    const genre = this._categoryValues[categoryIndex] || "all";
    const orderBy = this._sortingValues[sortingIndex] || "latest";
    const pageNum = page || 1;

    let url = `https://yts.gg/browse-movies/${queryParam}/${quality}/${genre}/0/${orderBy}/0/all`;
    if (pageNum > 1) {
      url = `${url}?page=${pageNum}`;
    }

    return this._fetchBrowseAndDetails(url);
  }

  async searchCustom(listingIndex) {
    const url = this._customListingUrls[listingIndex];
    if (!url) throw new Error(`Invalid YTS custom listing index: ${listingIndex}`);
    return this._fetchBrowseAndDetails(url);
  }

  async _fetchBrowseAndDetails(url) {
    const res = await Network.get(url);
    const { movies, previousPage, currentPage, nextPage } = this._parseBrowsePage(res.body);

    const resultsByIndex = new Array(movies.length);
    const batchSize = 10;
    for (let start = 0; start < movies.length; start += batchSize) {
      const end = Math.min(start + batchSize, movies.length);
      const jobs = [];
      for (let idx = start; idx < end; idx++) {
        const movie = movies[idx];
        jobs.push((async () => {
          try {
            const detailRes = await Network.get(movie.detailUrl);
            resultsByIndex[idx] = this._parseDetailPage(detailRes.body, movie);
          } catch (_) {
            resultsByIndex[idx] = [{
              infoHash: "",
              name: `${movie.title} (${movie.year})`,
              magnet: "",
              size: "",
              date: movie.year,
              seeders: "0",
              leechers: "0",
              totalDownloads: "0",
              sourceUrl: movie.detailUrl
            }];
          }
        })());
      }
      await Promise.all(jobs);
    }

    const torrents = [];
    for (const list of resultsByIndex) {
      if (Array.isArray(list)) {
        for (const t of list) torrents.push(t);
      }
    }

    return { torrents, previousPage, currentPage, nextPage };
  }

  _extractPageFromHref(href) {
    const parts = String(href).split("page=");
    if (parts.length < 2) return null;
    const m = parts[1].match(/^\d+/);
    return m ? parseInt(m[0], 10) : null;
  }

  _parseBrowsePage(html) {
    const doc = HtmlDocument.parse(html);
    try {
      const movies = [];
      for (const wrap of doc.querySelectorAll("div.browse-movie-wrap")) {
        const titleEl = wrap.querySelector("a.browse-movie-title");
        const linkEl = wrap.querySelector("a.browse-movie-link");

        let title = titleEl ? titleEl.text.trim().replace(/\s+/g, " ") : "";
        const href = (titleEl?.attr("href")) || (linkEl?.attr("href")) || "";
        if (!title && linkEl) title = linkEl.attr("title") || "";

        let detailUrl = "";
        if (href.startsWith("/")) detailUrl = `https://yts.gg${href}`;
        else if (href.startsWith("http")) detailUrl = href;
        else if (href) detailUrl = `https://yts.gg/${href}`;

        const year = wrap.querySelector("div.browse-movie-year")?.text.trim() || "";
        if (detailUrl && (title || href)) {
          movies.push({ title, year, detailUrl });
        }
      }

      let currentPage = 1;
      let previousPage = null;
      let nextPage = null;

      const lis = doc.querySelectorAll("ul.tsc_pagination li");
      for (const li of lis) {
        const textTrim = li.text.trim();
        const currentA = li.querySelector("a.current");
        if (currentA) {
          const cur = parseInt(currentA.text.trim(), 10);
          if (!isNaN(cur)) currentPage = cur;
        } else if (textTrim.startsWith("Page ")) {
          const cur = parseInt(textTrim.substring(5).trim(), 10);
          if (!isNaN(cur)) currentPage = cur;
        }

        if (textTrim.includes("Next")) {
          const href = li.querySelector("a")?.attr("href");
          if (href) {
            const p = this._extractPageFromHref(href);
            if (p !== null) nextPage = p;
          }
        }

        if (textTrim.includes("Previous") || textTrim === "«") {
          const cls = li.attr("class") || "";
          if (!cls.includes("hidden")) {
            const href = li.querySelector("a")?.attr("href");
            if (href) {
              const p = this._extractPageFromHref(href);
              if (p !== null) previousPage = p;
            }
          }
        }
      }

      if (currentPage !== null) {
        if (nextPage === null) {
          for (const li of lis) {
            const a = li.querySelector("a");
            if (a) {
              const num = parseInt(a.text.trim(), 10);
              if (!isNaN(num) && num === currentPage + 1) nextPage = num;
            }
          }
        }
        if (currentPage > 1 && previousPage === null) {
          previousPage = currentPage - 1;
        }
      }

      return { movies, previousPage, currentPage, nextPage };
    } finally {
      doc.dispose();
    }
  }

  _parseDetailPage(html, movie) {
    const doc = HtmlDocument.parse(html);
    try {
      const seedsList = [];
      for (const techElem of doc.querySelectorAll("div.tech-spec-info")) {
        const span = techElem.querySelector('span.tech-peers-seeds, span[title="Seeds"]');
        const parent = span ? span.parent : null;
        if (parent) {
          const txt = parent.text.replace(/Seeds/g, "").replace(/\n/g, " ").trim();
          seedsList.push(txt);
        }
      }

      const torrents = [];
      const modals = doc.querySelectorAll("div.modal-torrent");
      for (let idx = 0; idx < modals.length; idx++) {
        const modal = modals[idx];
        const quality = modal.querySelector("div.modal-quality span")?.text.trim() || "";
        const qualitySizes = modal.querySelectorAll("p.quality-size").map(el => el.text.trim());
        const typeStr = qualitySizes.length > 0 ? qualitySizes[0] : "";
        const size = qualitySizes.length > 1 ? qualitySizes[1] : (qualitySizes[0] || "");

        const magnet = modal.querySelector('a.magnet-download, a[href^="magnet:"]')?.attr("href") || "";
        const downloadUrl = modal.querySelector("a.download-torrent")?.attr("href") || "";

        let infoHash = Utils.extractInfoHash(magnet);
        if (!infoHash && downloadUrl.includes("/torrent/download/")) {
          infoHash = downloadUrl.split("/torrent/download/")[1].toLowerCase();
        }

        let name;
        const dnParts = magnet.split("&dn=");
        if (dnParts.length > 1) {
          const encodedName = dnParts[1].split("&")[0].replace(/\+/g, " ");
          try {
            name = decodeURIComponent(encodedName);
          } catch (_) {
            name = encodedName;
          }
        } else if (quality && typeStr) {
          name = `${movie.title} (${movie.year}) [${quality} ${typeStr}]`;
        } else if (quality) {
          name = `${movie.title} (${movie.year}) [${quality}]`;
        } else {
          name = `${movie.title} (${movie.year})`;
        }

        const seeders = (idx < seedsList.length && seedsList[idx]) ? seedsList[idx] : "0";
        torrents.push({
          infoHash: infoHash,
          name: name,
          magnet: magnet,
          size: size,
          date: movie.year,
          seeders: seeders,
          leechers: "0",
          totalDownloads: "0",
          sourceUrl: movie.detailUrl
        });
      }

      if (torrents.length === 0) {
        torrents.push({
          infoHash: "",
          name: `${movie.title} (${movie.year})`,
          magnet: "",
          size: "",
          date: movie.year,
          seeders: "0",
          leechers: "0",
          totalDownloads: "0",
          sourceUrl: movie.detailUrl
        });
      }

      return torrents;
    } finally {
      doc.dispose();
    }
  }
}

registerSource(new YtsSource());
