import { strToU8, zipSync, type Zippable } from "fflate";
import { escapeXml } from "../xml.ts";

export type Chapter = {
  title: string;
  /** Lines shown under the title, such as the author and date. */
  details: string[];
  /** The original page. */
  url: string;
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
  /** Starts the book with a page of links to every chapter. */
  showContents?: boolean;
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

const CSS = `h1 { text-align: left; }
.source { font-size: 0.85em; }
pre { white-space: pre-wrap; }
nav ol { list-style-type: none; padding-left: 0; }
nav li { margin: 0.5em 0; }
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
  const order = chapters.map(({ number }) => `\n    <itemref idref="article-${number}"/>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="id">${escapeXml(book.identifier)}</dc:identifier>
    <dc:title>${escapeXml(book.title)}</dc:title>
    <dc:language>${escapeXml(book.language)}</dc:language>${creator}${publisher}
    <dc:source>${escapeXml(book.source)}</dc:source>
    <meta property="dcterms:modified">${modified}</meta>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    <item id="css" href="style.css" media-type="text/css"/>${items}
  </manifest>
  <spine toc="ncx">${book.showContents ? '\n    <itemref idref="nav"/>' : ""}${order}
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

function chapterDocument(language: string, chapter: Chapter): string {
  const details = chapter.details.map((line) => `${escapeXml(line)}<br/>`).join("");
  return xhtml(
    language,
    chapter.title,
    `<h1>${escapeXml(chapter.title)}</h1>
<p class="source">${details}<a href="${escapeXml(chapter.url)}">Original article</a></p>
<hr/>
${chapter.bodyXhtml}`,
  );
}

function navDocument(book: Book, sections: NumberedSection[]): string {
  const link = ({ file, title }: NumberedChapter) => `<li><a href="${file}">${escapeXml(title)}</a></li>`;
  const entries = sections
    .map(({ name, chapters }) => {
      const links = chapters.map(link).join("\n");
      return name ? `<li><span>${escapeXml(name)}</span>\n<ol>${links}</ol></li>` : links;
    })
    .join("\n");
  const heading = book.showContents ? book.title : "Contents";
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
        return { ...chapter, number, file: `article-${number}.xhtml` };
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
    "OEBPS/style.css": strToU8(CSS),
  };
  for (const chapter of chapters) {
    files[`OEBPS/${chapter.file}`] = strToU8(chapterDocument(book.language, chapter));
  }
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
