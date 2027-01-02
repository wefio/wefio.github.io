"""Check the generated Pages artifact offline, before upload."""
import gzip
import json
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit
from xml.etree import ElementTree

root = Path("public")
base = sys.argv[1].rstrip("/") + "/"
origin = urlsplit(base)
errors = []


class Page(HTMLParser):
    def __init__(self, file):
        super().__init__()
        self.file = file
        self.urls = []
        self.ids = set()
        self.canonical = None
        self.noindex = False
        self.meta = {}
        self.article = None
        self.in_json = False
        self.headings = 0
        self.feed(file.read_text(encoding="utf8"))
        self.close()

    def handle_data(self, data):
        if self.in_json:
            self.article = json.loads(data)

    def handle_endtag(self, tag):
        if tag == "script":
            self.in_json = False

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "meta":
            self.meta[a.get("property") or a.get("name")] = a.get("content") or ""
        if tag == "script" and a.get("type") == "application/ld+json":
            self.in_json = True
        if "id" in a:
            self.ids.add(a["id"])
        if tag == "h1":
            self.headings += 1
        if tag == "meta" and a.get("name") == "robots":
            self.noindex = "noindex" in a.get("content", "")
        if tag == "link" and a.get("rel") == "canonical":
            self.canonical = a.get("href")
        if tag == "img" and not (a.get("alt") or "").strip():
            print(f"::warning::{self.file} 图片缺少替代文字，装饰图可忽略")
        if tag in ("a", "link", "img", "script", "source"):
            for key in ("href", "src", "data-mermaid"):
                if a.get(key):
                    self.urls.append(a[key])


def target(url):
    parts = urlsplit(url)
    if parts.netloc != origin.netloc or parts.scheme not in ("http", "https"):
        return None
    path = unquote(parts.path)
    if not path.startswith(origin.path) or ".." in path.split("/"):
        errors.append(f"Outside site base: {url}")
        return None
    dest = root / path[len(origin.path):]
    return dest / "index.html" if dest.is_dir() else dest


pages = {file: Page(file) for file in root.rglob("*.html")}
home = pages[root / "index.html"]
if home.headings != 1 or home.noindex:
    errors.append("Homepage must be indexable and have one H1")
if "Sitemap: " + base + "sitemap.xml" not in (root / "robots.txt").read_text().splitlines():
    errors.append("Missing sitemap in robots.txt")

locations = [loc.text for loc in ElementTree.parse(root / "sitemap.xml").findall(".//{*}loc")]
expected = set()
for file, page in pages.items():
    if not page.canonical or not page.canonical.startswith(base) or target(page.canonical) != file:
        errors.append(f"Invalid canonical: {file}")
        continue
    meta = page.meta
    image = meta.get("og:image", "")
    if not (meta.get("description") and meta.get("og:title") and
            meta.get("og:url") == page.canonical and
            meta.get("og:description") and meta["og:description"] == meta.get("twitter:description") and
            meta.get("twitter:title") == meta["og:title"] and
            meta.get("twitter:card") == ("summary_large_image" if image else "summary") and
            meta.get("twitter:image", "") == image):
        errors.append(f"Invalid sharing metadata: {file}")
    if image:
        dest = target(image)
        if urlsplit(image).scheme not in ("https", "http") or (dest and not dest.is_file()):
            errors.append(f"Invalid share image: {file} -> {image}")
    elif file == root / "index.html":
        errors.append("Missing homepage image")
    if not page.noindex:
        expected.add(page.canonical)
    for href in page.urls:
        url = urljoin(page.canonical, href)
        dest = target(url)
        if dest is None:
            continue
        anchor = unquote(urlsplit(url).fragment)
        if not dest.is_file() or (anchor and dest in pages and anchor not in pages[dest].ids):
            errors.append(f"Broken internal link: {file} -> {href}")
if sorted(expected) != sorted(locations):
    errors.append(f"Sitemap mismatch: {expected.symmetric_difference(locations)}")

docs = json.loads((root / "index.json").read_text(encoding="utf8"))
index = gzip.decompress((root / "nmg/index.bin").read_bytes())
posts = {target(urljoin(base, doc["permalink"])) for doc in docs}
header_length = int.from_bytes(index[:4], "little")
header = json.loads(index[4:4 + header_length])
if header["ids"] != [doc["permalink"] for doc in docs] or header["titles"] != [doc["title"] for doc in docs]:
    errors.append("Search index URLs or titles differ from index.json")
if not posts.issubset(pages):
    errors.append("Search points to a missing page")
for post in posts.intersection(pages):
    page = pages[post]
    article = page.article or {}
    if not (page.meta.get("og:type") == "article" and
            article.get("@type") == "BlogPosting" and
            article.get("mainEntityOfPage") == page.canonical and
            article.get("image") == page.meta.get("og:image") and
            article.get("headline") == page.meta.get("og:title")):
        errors.append(f"Invalid BlogPosting: {post}")
feed = ElementTree.parse(root / "index.xml")
for item in feed.findall("./channel/item"):
    if target(item.findtext("link", "")) not in pages:
        errors.append(f"Missing RSS target: {item.findtext('link')}")
if posts and not feed.findall("./channel/item"):
    errors.append("Empty RSS feed")
if errors:
    sys.exit("\n".join(errors))
print(f"Verified {len(pages)} HTML pages, {len(locations)} sitemap URLs and {len(posts)} posts")
