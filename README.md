# Torrents Digger JS Extensions

External JavaScript extensions for **Torrents Digger** (`flutter_js` / QuickJS & JavaScriptCore).


## Included Extensions

| Name | Key | NSFW | Script |
| :--- | :--- | :---: | :--- |
| Nyaa | `nyaa` | No | `extensions/nyaa.js` |
| Nyaa Sukebei | `sukebei_nyaa` | Yes | `extensions/sukebei_nyaa.js` |
| Torrents Csv | `torrents_csv` | No | `extensions/torrents_csv.js` |
| Uindex | `uindex` | No | `extensions/uindex.js` |
| Lime Torrents | `lime_torrents` | No | `extensions/lime_torrents.js` |
| Solid Torrents | `solid_torrents` | No | `extensions/solid_torrents.js` |
| Knaben Database | `knaben_database` | No | `extensions/knaben_database.js` |
| The Pirate Bay | `the_pirate_bay` | No | `extensions/the_pirate_bay.js` |
| 1337x | `1337x` | No | `extensions/1337x.js` |
| YTS | `yts` | No | `extensions/yts.js` |
| SubsPlease | `subsplease` | No | `extensions/subsplease.js` |
| TheRARBG | `therarbg` | No | `extensions/therarbg.js` |

## Writing an Extension

```js
class MySource extends TorrentSource {
  name = "My Source";
  key = "my_source";
  version = "1.0.0";
  description = "Short description";
  author = "Your Name";
  isNsfw = false;

  categories = ["All", "Movies"];
  filters = [];
  sortings = ["Seeders"];
  sortingOrders = [];
  supportsPagination = true;

  async search(query, categoryIndex, filterIndex, sortingIndex, sortingOrderIndex, page) {
    const res = await Network.get(`https://example.org/search?q=${encodeURIComponent(query)}&p=${page || 1}`);
    const doc = HtmlDocument.parse(res.body);
    try {
      const torrents = doc.querySelectorAll("tr").map(row => ({
        infoHash: Utils.extractInfoHash(row.querySelector("a[href^='magnet:']")?.attr("href") || ""),
        name: row.querySelector("a.title")?.text.trim() || "Unknown",
        magnet: row.querySelector("a[href^='magnet:']")?.attr("href") || "",
        size: row.querySelector("td.size")?.text.trim() || "0 B",
        date: row.querySelector("td.date")?.text.trim() || "",
        seeders: row.querySelector("td.seeds")?.text.trim() || "0",
        leechers: row.querySelector("td.leeches")?.text.trim() || "0",
        totalDownloads: "0",
        sourceUrl: null
      }));
      return { torrents, previousPage: null, currentPage: page || 1, nextPage: null };
    } finally {
      doc.dispose();
    }
  }
}

registerSource(new MySource());
```

### Host APIs

- `Network.get(url, headers?)`, `Network.post(url, body, headers?)`, `Network.send(method, url, headers?, body?)` → returns `{ status, body, url, headers }`.
- `HtmlDocument.parse(html)` / `HtmlElement`: `.querySelector(css)`, `.querySelectorAll(css)`, `.text`, `.ownText`, `.tagName`, `.parent`, `.innerHtml`, `.outerHtml`, `.attributes`, `.attr(name)`, `.dispose()`.
- `Utils.extractInfoHash(magnet)`
