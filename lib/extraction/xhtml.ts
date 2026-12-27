import { escapeXml } from "../xml.ts";

const INLINE: Record<string, string> = {
  strong: "strong", b: "strong", em: "em", i: "em", cite: "cite", code: "code", kbd: "kbd",
  samp: "samp", var: "var", sub: "sub", sup: "sup", small: "small", mark: "mark", del: "del",
  s: "del", strike: "del", ins: "ins", u: "u", q: "q", abbr: "abbr",
};
const BLOCK = new Set([
  "address", "article", "aside", "blockquote", "center", "details", "dd", "div", "dl", "dt",
  "figcaption", "figure", "footer", "h1", "h2", "h3", "h4", "h5", "h6", "header", "hr", "li",
  "main", "ol", "p", "pre", "section", "summary", "table", "tbody", "td", "tfoot", "th", "thead",
  "tr", "ul",
]);
const DROP = new Set([
  "audio", "base", "button", "canvas", "datalist", "embed", "frame", "head", "iframe", "input",
  "link", "math", "meta", "nav", "noscript", "object", "option", "output", "script", "select",
  "style", "svg", "template", "textarea", "title", "video",
]);

const TEXT_NODE = 3;
const ELEMENT_NODE = 1;
const tagOf = (node: Node) => (node.nodeType === ELEMENT_NODE ? (node as Element).localName : "");
const childrenOf = (node: Node) => [...node.childNodes];
const hasBlock = (node: Node): boolean =>
  childrenOf(node).some((child) => {
    const tag = tagOf(child);
    return tag !== "" && !DROP.has(tag) && (BLOCK.has(tag) || hasBlock(child));
  });

function webAddress(href: string | null): string | null {
  if (!href || !URL.canParse(href)) return null;
  const url = new URL(href);
  return ["http:", "https:", "mailto:"].includes(url.protocol) ? url.href : null;
}

function inline(node: Node, insideLink = false): string {
  if (node.nodeType === TEXT_NODE) return escapeXml((node.nodeValue ?? "").replace(/[ \t\r\n]+/g, " "));
  const tag = tagOf(node);
  if (!tag || DROP.has(tag)) return "";
  if (tag === "br") return "<br/>";
  if (tag === "img") {
    // Text only for now: images are replaced with their description.
    const description = (node as Element).getAttribute("alt")?.trim();
    return description ? `<em>[Image: ${escapeXml(description)}]</em>` : "";
  }
  const address = tag === "a" && !insideLink ? webAddress((node as Element).getAttribute("href")) : null;
  const content = childrenOf(node).map((child) => inline(child, insideLink || address !== null)).join("");
  if (!content.trim()) return content;
  if (address) return `<a href="${escapeXml(address)}">${content}</a>`;
  const name = INLINE[tag];
  return name ? `<${name}>${content}</${name}>` : content;
}

/** Turns loose text into paragraphs. Two or more line breaks also start a new one. */
function paragraphs(nodes: Node[]): string {
  return nodes
    .map((node) => inline(node))
    .join("")
    .split(/(?:\s*<br\/>\s*){2,}/)
    .map((text) => text.replace(/^(?:\s|<br\/>)+|(?:\s|<br\/>)+$/g, ""))
    .filter(Boolean)
    .map((text) => `<p>${text}</p>`)
    .join("\n");
}

/** Contents of a list item or table cell, without a needless paragraph around plain text. */
function cell(node: Node): string {
  return hasBlock(node) ? blocks(childrenOf(node)) : childrenOf(node).map((child) => inline(child)).join("").trim();
}

function list(element: Element, tag: string): string {
  const items = childrenOf(element)
    .map((child) => (tagOf(child) === "li" ? cell(child) : blocks([child])))
    .filter(Boolean);
  return items.length ? `<${tag}>${items.map((item) => `<li>${item}</li>`).join("\n")}</${tag}>` : "";
}

function table(element: Element): string {
  const rows = [...element.querySelectorAll("tr")]
    .filter((row) => row.closest("table") === element)
    .map((row) =>
      [...row.children]
        .filter((child) => child.localName === "td" || child.localName === "th")
        .map((child) => `<${child.localName}>${cell(child)}</${child.localName}>`)
        .join(""),
    )
    .filter(Boolean);
  const caption = element.querySelector("caption");
  const title = caption?.closest("table") === element ? paragraphs(childrenOf(caption)) : "";
  return title + (rows.length ? `<table>${rows.map((row) => `<tr>${row}</tr>`).join("\n")}</table>` : "");
}

function block(element: Element): string {
  const tag = element.localName;
  if (tag === "hr") return "<hr/>";
  if (tag === "pre") {
    const text = (element.textContent ?? "").replace(/^\n|\s+$/g, "");
    return text ? `<pre>${escapeXml(text)}</pre>` : "";
  }
  if (tag === "ul" || tag === "ol") return list(element, tag);
  if (tag === "table") return table(element);
  if (tag === "figure") {
    const caption = element.querySelector("figcaption");
    if (caption?.textContent?.trim()) {
      const text = blocks(childrenOf(caption));
      // A caption stands in for its image, but quotes, code and tables also come in figures.
      const rest = childrenOf(element).filter((child) => !child.contains(caption) && !/^(img|picture)$/.test(tagOf(child)));
      return blocks(rest) + text;
    }
  }
  if (/^h[1-6]$/.test(tag) && !hasBlock(element)) {
    const text = childrenOf(element).map((child) => inline(child)).join("").trim();
    // The article title is the only h1.
    const level = tag === "h1" ? "h2" : tag;
    return text ? `<${level}>${text}</${level}>` : "";
  }
  const content = blocks(childrenOf(element));
  return tag === "blockquote" && content ? `<blockquote>${content}</blockquote>` : content;
}

function blocks(nodes: Node[]): string {
  const result: string[] = [];
  let loose: Node[] = [];
  const flush = () => {
    result.push(paragraphs(loose));
    loose = [];
  };
  for (const node of nodes) {
    const tag = tagOf(node);
    if (tag && !DROP.has(tag) && (BLOCK.has(tag) || hasBlock(node))) {
      flush();
      result.push(block(node as Element));
    } else {
      loose.push(node);
    }
  }
  flush();
  return result.filter(Boolean).join("\n");
}

/**
 * Rebuilds page content as valid XHTML from an allowlist of tags. Nothing is copied
 * across as markup, so scripts, styles and unknown attributes cannot get through.
 */
export function toXhtml(element: Element): string {
  return blocks(childrenOf(element));
}
