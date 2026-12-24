import type { Capture } from "./shared";

/**
 * Runs inside the page. Chrome copies this function's source there, so it cannot
 * use anything defined outside it.
 *
 * It copies the page and removes anything that could hold private values, such as
 * scripts, form fields and hidden data, before the copy leaves the page.
 */
export function capturePage(): Capture | null {
  if (!["text/html", "application/xhtml+xml"].includes(document.contentType)) return null;

  const absolute = (address: string | null | undefined): string | null => {
    if (!address?.trim()) return null;
    try {
      const url = new URL(address.trim(), document.baseURI);
      return /^https?:$/.test(url.protocol) ? url.href : null;
    } catch {
      return null;
    }
  };
  /** The last candidate in a srcset is normally the largest. */
  const fromSrcset = (srcset: string | null) =>
    absolute(srcset?.trim().split(/,\s+/).pop()?.trim().split(/\s+/)[0]);

  // An inert document: copied images do not load and copied elements run no code.
  const copy = document.implementation.createHTMLDocument("");
  const root = copy.importNode(document.documentElement, true);
  copy.replaceChild(root, copy.documentElement);

  // Done before removing anything, while both lists still match.
  const liveImages = document.querySelectorAll("img");
  root.querySelectorAll("img").forEach((image, index) => {
    const live = liveImages[index];
    const lazy =
      absolute(image.getAttribute("data-src")) ??
      absolute(image.getAttribute("data-lazy-src")) ??
      absolute(image.getAttribute("data-original")) ??
      fromSrcset(image.getAttribute("data-srcset") ?? image.getAttribute("data-lazy-srcset"));
    const source =
      lazy ??
      absolute(live?.currentSrc) ??
      absolute(image.getAttribute("src")) ??
      fromSrcset(image.getAttribute("srcset"));
    if (source) image.setAttribute("src", source);
    else image.removeAttribute("src");
  });

  root
    .querySelectorAll(
      "script, style, noscript, template, link, base, iframe, frame, object, embed, picture > source, " +
        "input, textarea, select, option, datalist, button, output",
    )
    .forEach((element) => element.remove());

  // Keep only the descriptive metadata. Others can hold request tokens.
  const descriptive =
    /^(og:|article:|twitter:|dc[.:]|dcterms[.:]|citation_|parsely-)|^(author|description|date|byl|title)$/i;
  root.querySelectorAll("meta").forEach((meta) => {
    const name = meta.getAttribute("property") ?? meta.getAttribute("name") ?? "";
    if (!descriptive.test(name)) meta.remove();
  });

  for (const element of [root, ...root.querySelectorAll("*")]) {
    for (const { name } of [...element.attributes]) {
      if (/^(on|data-)/i.test(name) || /^(style|nonce|srcset|srcdoc|action|ping|value)$/i.test(name)) {
        element.removeAttribute(name);
      }
    }
    if (element.localName === "a" && element.hasAttribute("href")) {
      const href = element.getAttribute("href") ?? "";
      if (href.startsWith("#")) continue; // footnotes and other links within the page
      const target = absolute(href) ?? (/^mailto:/i.test(href) ? href : null);
      if (target) element.setAttribute("href", target);
      else element.removeAttribute("href");
    }
  }

  const comments = copy.createTreeWalker(root, NodeFilter.SHOW_COMMENT);
  const found: Node[] = [];
  while (comments.nextNode()) found.push(comments.currentNode);
  found.forEach((comment) => comment.parentNode?.removeChild(comment));

  return {
    url: location.href,
    title: document.title,
    html: `<!DOCTYPE html>${root.outerHTML}`,
    capturedAt: new Date().toISOString(),
  };
}
