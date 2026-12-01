// Build a visual preview from detached template nodes, which have no active
// document or network. Only inert email formatting survives serialization.
const formattedTags = new Set(["address", "article", "b", "blockquote", "br", "caption", "center", "code", "dd", "div",
  "dl", "dt", "em", "footer", "h1", "h2", "h3", "h4", "header", "hr", "i", "li", "main", "ol", "p", "pre", "section",
  "small", "span", "strong", "sub", "sup", "table", "tbody", "td", "th", "thead", "tr", "u", "ul"]);
const discardTags = new Set(["audio", "base", "embed", "frame", "iframe", "input", "link", "meta", "object", "script",
  "source", "style", "svg", "template", "video"]);
const layoutAttributes = new Set(["align", "bgcolor", "border", "cellpadding", "cellspacing", "colspan", "height", "rowspan", "valign", "width"]);

export function isolatedInboxPreview(doc: Document, source: string) {
  const input = doc.createElement("template");
  const output = doc.createElement("template");
  input.innerHTML = source.slice(0, 300000);

  function copy(inputNode: Node, outputNode: Node, depth = 0) {
    if (depth > 70) return;
    if (inputNode.nodeType === 3) {
      outputNode.appendChild(doc.createTextNode(inputNode.textContent || ""));
      return;
    }
    if (inputNode.nodeType !== 1) return;
    const element = inputNode as HTMLElement;
    const tag = element.localName.toLowerCase();
    if (discardTags.has(tag) || element.namespaceURI !== "http://www.w3.org/1999/xhtml") return;
    if (tag === "img") {
      const placeholder = doc.createElement("span");
      placeholder.className = "image-placeholder";
      placeholder.textContent = element.getAttribute("alt")?.trim() || "Image not loaded in preview";
      outputNode.appendChild(placeholder);
      return;
    }
    const keep = formattedTags.has(tag) || tag === "a" || tag === "button";
    const node = keep ? doc.createElement(tag === "a" || tag === "button" ? "span" : tag) : outputNode;
    if (keep) {
      for (const attribute of [...element.attributes]) {
        if (layoutAttributes.has(attribute.name) && /^[a-z#\d.% -]{1,32}$/i.test(attribute.value)) {
          (node as HTMLElement).setAttribute(attribute.name, attribute.value);
        } else if (attribute.name === "style" && !/(?:url|image-set|expression)\s*\(|@import|\\/i.test(attribute.value)) {
          (node as HTMLElement).setAttribute("style", attribute.value);
        }
      }
      outputNode.appendChild(node);
    }
    for (const child of [...inputNode.childNodes]) copy(child, node, depth + 1);
  }

  for (const child of [...input.content.childNodes]) copy(child, output.content);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:12px;overflow-wrap:anywhere;color:#2a2722;background:#fffdfa;font:16px Arial,sans-serif}table{max-width:100%}pre{white-space:pre-wrap}.image-placeholder{display:inline-block;border:1px solid #ac9564;padding:.35em .55em;color:#574b3b}</style>
</head><body>${output.innerHTML}</body></html>`;
}
