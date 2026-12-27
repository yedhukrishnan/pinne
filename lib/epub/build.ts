import { strToU8, zipSync, type Zippable } from "fflate";
import { escapeXml } from "../xml.ts";

export type Chapter = {
  title: string;
  /** A short line above the title, such as the section name. */
  kicker?: string;
  /** Lines shown under the title, such as the author and date. */
  details: string[];
  /** The original page. */
  url: string;
  /** The text of the link to the original page. */
  urlLabel?: string;
  /** Must already be sanitized, valid XHTML. */
  bodyXhtml: string;
};

export type Book = {
  /** A URN that never changes for the same book. */
  identifier: string;
  title: string;
  author?: string;
  publisher?: string;
  language: string;
  source: string;
  updatedAt: Date;
  /** Sections without a name are left out of the table of contents. */
  sections: { name?: string; chapters: Chapter[] }[];
  /** Shows a page of links to every chapter before the first one. */
  showContents?: boolean;
  /** The heading of that page. */
  contentsTitle?: string;
  /** A designed first page, as valid XHTML. Link to chapters with `chapterFile`. */
  frontXhtml?: string;
  /** A PNG for the device's library. */
  cover?: Uint8Array;
  /** Links at the end of each chapter to the next one and the contents. */
  endLinks?: { next: string; contents: string };
  /** Extra styles. Keep them simple, and leave fonts to the device. */
  css?: string;
};

export type EpubArticle = {
  id: string;
  title: string;
  author?: string;
  siteName?: string;
  language: string;
  url: string;
  savedAt: Date;
  updatedAt: Date;
  bodyXhtml: string;
};

type NumberedChapter = Chapter & { file: string; number: number };
type NumberedSection = { name?: string; chapters: NumberedChapter[] };

/** The file name of a chapter, counted from 1 through the whole book. */
export const chapterFile = (number: number) => `article-${number}.xhtml`;
export const CONTENTS_FILE = "nav.xhtml";

const CSS = `h1 { font-size: 1.4em; line-height: 1.3; text-align: left; margin: 0 0 0.5em; }
h2 { font-size: 1.2em; line-height: 1.3; margin: 1.2em 0 0.4em; }
h3, h4, h5, h6 { font-size: 1.05em; margin: 1em 0 0.4em; }
p { margin: 0 0 0.7em; }
a { color: inherit; }
blockquote { margin: 0.8em 0 0.8em 0.5em; padding-left: 0.8em; border-left: 2px solid #888; }
pre { white-space: pre-wrap; }
hr { border: 0; border-top: 1px solid #000; margin: 0.8em 0; }
.source { font-size: 0.8em; margin: 0; }
.kicker { font-size: 0.8em; font-weight: bold; margin: 0 0 0.4em; }
.end { font-size: 0.9em; margin: 1.5em 0 0; padding-top: 0.6em; border-top: 1px solid #000; }
nav ol { list-style-type: none; margin: 0; padding: 0; }
nav li { margin: 0; padding: 0; }
nav a { text-decoration: none; }
nav .section { font-weight: bold; }
`;

const CONTAINER = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>
`;

function packageDocument(book: Book, chapters: NumberedChapter[]): string {
  const creator = book.author ? `\n    <dc:creator>${escapeXml(book.author)}</dc:creator>` : "";
  const publisher = book.publisher ? `\n    <dc:publisher>${escapeXml(book.publisher)}</dc:publisher>` : "";
  const modified = book.updatedAt.toISOString().replace(/\.\d+Z$/, "Z");
  const items = chapters
    .map(({ file, number }) => `\n    <item id="article-${number}" href="${file}" media-type="application/xhtml+xml"/>`)
    .join("");
  const extras =
    (book.frontXhtml ? '\n    <item id="front" href="front.xhtml" media-type="application/xhtml+xml"/>' : "") +
    (book.cover ? '\n    <item id="cover" href="cover.png" media-type="image/png" properties="cover-image"/>' : "");
  const order = chapters.map(({ number }) => `\n    <itemref idref="article-${number}"/>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="id">${escapeXml(book.identifier)}</dc:identifier>
    <dc:title>${escapeXml(book.title)}</dc:title>
    <dc:language>${escapeXml(book.language)}</dc:language>${creator}${publisher}
    <dc:source>${escapeXml(book.source)}</dc:source>
    <meta property="dcterms:modified">${modified}</meta>${book.cover ? '\n    <meta name="cover" content="cover"/>' : ""}
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    <item id="css" href="style.css" media-type="text/css"/>${extras}${items}
  </manifest>
  <spine toc="ncx">${book.frontXhtml ? '\n    <itemref idref="front"/>' : ""}${book.showContents ? '\n    <itemref idref="nav"/>' : ""}${order}
  </spine>
</package>
`;
}

function xhtml(language: string, title: string, body: string): string {
  const lang = escapeXml(language);
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${lang}" xml:lang="${lang}">
<head>
  <meta charset="UTF-8"/>
  <title>${escapeXml(title)}</title>
  <link rel="stylesheet" type="text/css" href="style.css"/>
</head>
<body>
${body}
</body>
</html>
`;
}

function chapterDocument(book: Book, chapter: Chapter, next?: NumberedChapter): string {
  const details = chapter.details.map((line) => `${escapeXml(line)}<br/>`).join("");
  const kicker = chapter.kicker ? `<p class="kicker">${escapeXml(chapter.kicker)}</p>\n` : "";
  const nextLink = next ? `${escapeXml(book.endLinks?.next ?? "")}: <a href="${next.file}">${escapeXml(next.title)}</a><br/>` : "";
  const end = book.endLinks
    ? `\n<p class="end">${nextLink}<a href="${CONTENTS_FILE}">${escapeXml(book.endLinks.contents)}</a></p>`
    : "";
  return xhtml(
    book.language,
    chapter.title,
    `${kicker}<h1>${escapeXml(chapter.title)}</h1>
<p class="source">${details}<a href="${escapeXml(chapter.url)}">${escapeXml(chapter.urlLabel ?? "Original article")}</a></p>
<hr/>
${chapter.bodyXhtml}${end}`,
  );
}

function navDocument(book: Book, sections: NumberedSection[]): string {
  const link = ({ file, title }: NumberedChapter) => `<li><a href="${file}">${escapeXml(title)}</a></li>`;
  const entries = sections
    .map(({ name, chapters }) => {
      const links = chapters.map(link).join("\n");
      return name ? `<li><span class="section">${escapeXml(name)}</span>\n<ol>${links}</ol></li>` : links;
    })
    .join("\n");
  const heading = book.contentsTitle ?? "Contents";
  return xhtml(
    book.language,
    heading,
    `<nav epub:type="toc">
  <h1>${escapeXml(heading)}</h1>
  <ol>${entries}</ol>
</nav>`,
  );
}

function ncxDocument(book: Book, sections: NumberedSection[]): string {
  let order = 0;
  const point = (id: string, label: string, file: string, position: number, children = "") =>
    `<navPoint id="${id}" playOrder="${position}"><navLabel><text>${escapeXml(label)}</text></navLabel><content src="${file}"/>${children}</navPoint>`;
  const chapterPoint = (chapter: NumberedChapter) =>
    point(`article-${chapter.number}`, chapter.title, chapter.file, ++order);
  const points = sections
    .map(({ name, chapters }, index) => {
      if (!name) return chapters.map(chapterPoint).join("\n");
      // A section opens its first article, so both share one position.
      const position = order + 1;
      return point(`section-${index + 1}`, name, chapters[0].file, position, chapters.map(chapterPoint).join("\n"));
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="${escapeXml(book.identifier)}"/>
    <meta name="dtb:depth" content="${sections.some(({ name }) => name) ? 2 : 1}"/>
    <meta name="dtb:totalPageCount" content="0"/>
    <meta name="dtb:maxPageNumber" content="0"/>
  </head>
  <docTitle><text>${escapeXml(book.title)}</text></docTitle>
  <navMap>
${points}
  </navMap>
</ncx>
`;
}

export function buildBook(book: Book): Uint8Array {
  let number = 0;
  const sections: NumberedSection[] = book.sections
    .filter(({ chapters }) => chapters.length)
    .map(({ name, chapters }) => ({
      name,
      chapters: chapters.map((chapter) => {
        number += 1;
        return { ...chapter, number, file: chapterFile(number) };
      }),
    }));
  const chapters = sections.flatMap((section) => section.chapters);

  // Entries are written in this order. The mimetype must be first and uncompressed.
  const files: Zippable = {
    mimetype: [strToU8("application/epub+zip"), { level: 0 }],
    "META-INF/container.xml": strToU8(CONTAINER),
    "OEBPS/content.opf": strToU8(packageDocument(book, chapters)),
    "OEBPS/nav.xhtml": strToU8(navDocument(book, sections)),
    "OEBPS/toc.ncx": strToU8(ncxDocument(book, sections)),
    "OEBPS/style.css": strToU8(CSS + (book.css ?? "")),
  };
  if (book.frontXhtml) files["OEBPS/front.xhtml"] = strToU8(xhtml(book.language, book.title, book.frontXhtml));
  if (book.cover) files["OEBPS/cover.png"] = [book.cover, { level: 0 }];
  chapters.forEach((chapter, index) => {
    files[`OEBPS/${chapter.file}`] = strToU8(chapterDocument(book, chapter, chapters[index + 1]));
  });
  return zipSync(files, { mtime: book.updatedAt });
}

/** A book with a single saved article. */
export function buildEpub(article: EpubArticle): Uint8Array {
  const byline = [article.author, article.siteName].filter(Boolean).join(", ");
  return buildBook({
    identifier: `urn:uuid:${article.id}`,
    title: article.title,
    author: article.author,
    publisher: article.siteName,
    language: article.language,
    source: article.url,
    updatedAt: article.updatedAt,
    sections: [
      {
        chapters: [
          {
            title: article.title,
            details: [...(byline ? [byline] : []), `Saved ${article.savedAt.toISOString().slice(0, 10)}`],
            url: article.url,
            bodyXhtml: article.bodyXhtml,
          },
        ],
      },
    ],
  });
}
