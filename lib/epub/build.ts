import { strToU8, zipSync } from "fflate";
import { escapeXml } from "@/lib/xml";

export type EpubArticle = {
  id: string;
  title: string;
  author?: string;
  siteName?: string;
  language: string;
  url: string;
  savedAt: Date;
  updatedAt: Date;
  /** Must already be sanitized, valid XHTML. */
  bodyXhtml: string;
};

const CSS = `h1 { text-align: left; }
.source { font-size: 0.85em; }
pre { white-space: pre-wrap; }
`;

const CONTAINER = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>
`;

function packageDocument(article: EpubArticle): string {
  const creator = article.author
    ? `\n    <dc:creator>${escapeXml(article.author)}</dc:creator>`
    : "";
  const publisher = article.siteName
    ? `\n    <dc:publisher>${escapeXml(article.siteName)}</dc:publisher>`
    : "";
  const modified = article.updatedAt.toISOString().replace(/\.\d+Z$/, "Z");
  return `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="id">urn:uuid:${escapeXml(article.id)}</dc:identifier>
    <dc:title>${escapeXml(article.title)}</dc:title>
    <dc:language>${escapeXml(article.language)}</dc:language>${creator}${publisher}
    <dc:source>${escapeXml(article.url)}</dc:source>
    <meta property="dcterms:modified">${modified}</meta>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    <item id="css" href="style.css" media-type="text/css"/>
    <item id="article" href="article.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine toc="ncx">
    <itemref idref="article"/>
  </spine>
</package>
`;
}

function xhtml(language: string, title: string, head: string, body: string): string {
  const lang = escapeXml(language);
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${lang}" xml:lang="${lang}">
<head>
  <meta charset="UTF-8"/>
  <title>${escapeXml(title)}</title>${head}
</head>
<body>
${body}
</body>
</html>
`;
}

function articleDocument(article: EpubArticle): string {
  const byline = [article.author, article.siteName]
    .filter((part): part is string => Boolean(part))
    .map(escapeXml)
    .join(", ");
  const saved = article.savedAt.toISOString().slice(0, 10);
  const body = `<h1>${escapeXml(article.title)}</h1>
<p class="source">${byline ? `${byline}<br/>` : ""}Saved ${saved}<br/><a href="${escapeXml(article.url)}">Original article</a></p>
<hr/>
${article.bodyXhtml}`;
  const head = `\n  <link rel="stylesheet" type="text/css" href="style.css"/>`;
  return xhtml(article.language, article.title, head, body);
}

function navDocument(article: EpubArticle): string {
  const body = `<nav epub:type="toc">
  <h1>Contents</h1>
  <ol><li><a href="article.xhtml">${escapeXml(article.title)}</a></li></ol>
</nav>`;
  return xhtml(article.language, "Contents", "", body);
}

function ncxDocument(article: EpubArticle): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="urn:uuid:${escapeXml(article.id)}"/>
    <meta name="dtb:depth" content="1"/>
    <meta name="dtb:totalPageCount" content="0"/>
    <meta name="dtb:maxPageNumber" content="0"/>
  </head>
  <docTitle><text>${escapeXml(article.title)}</text></docTitle>
  <navMap>
    <navPoint id="article" playOrder="1">
      <navLabel><text>${escapeXml(article.title)}</text></navLabel>
      <content src="article.xhtml"/>
    </navPoint>
  </navMap>
</ncx>
`;
}

export function buildEpub(article: EpubArticle): Uint8Array {
  // Entries are written in this order. The mimetype must be first and uncompressed.
  return zipSync(
    {
      mimetype: [strToU8("application/epub+zip"), { level: 0 }],
      "META-INF/container.xml": strToU8(CONTAINER),
      "OEBPS/content.opf": strToU8(packageDocument(article)),
      "OEBPS/nav.xhtml": strToU8(navDocument(article)),
      "OEBPS/toc.ncx": strToU8(ncxDocument(article)),
      "OEBPS/style.css": strToU8(CSS),
      "OEBPS/article.xhtml": strToU8(articleDocument(article)),
    },
    { mtime: article.updatedAt },
  );
}
