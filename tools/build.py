"""Render the editable charter as a self-contained, no-runtime-dependency website."""
import hashlib
import json
import re
from html import escape
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
DOC = json.loads((ROOT / "source/charter.json").read_text(encoding="utf-8"))
TABS = DOC["tabs"]
ICONS = {
    "book": "M3 4h6a4 4 0 0 1 3 2 4 4 0 0 1 3-2h6v15h-6a4 4 0 0 0-3 2 4 4 0 0 0-3-2H3z M12 6v15",
    "file": "M5 3h9l5 5v13H5z M14 3v6h5 M8 13h8 M8 17h6",
    "layers": "m12 3 9 5-9 5-9-5z M3 12l9 5 9-5 M3 16l9 5 9-5",
    "tree": "M9 3h6v5H9z M12 8v4 M5 16v-4h14v4 M2 16h6v5H2z M16 16h6v5h-6z",
    "calendar": "M4 5h16v16H4z M8 3v4 M16 3v4 M4 10h16 M8 14h3",
    "chat": "M3 4h18v13H9l-5 4v-4H3z M7 9h10 M7 13h6",
    "info": "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18 M12 11v5 M12 8h.01",
    "pen": "m4 20 5-1 11-11-4-4L5 15z M13 7l4 4",
    "panel": "M3 4h18v16H3z M9 4v16",
    "chevron": "m9 6 6 6-6 6", "down": "m6 9 6 6 6-6",
    "link": "m10 14 4-4 M8 16l-1 1a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0 M16 8l1-1a3.5 3.5 0 0 1 5 5l-4 4a3.5 3.5 0 0 1-5 0",
    "search": "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0 M15 15l6 6",
    "sun": "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l1.5 1.5 M17.5 17.5 19 19 M19 5l-1.5 1.5 M6.5 17.5 5 19",
    "moon": "M20.5 14.5A9 9 0 0 1 9.5 3.5a9 9 0 1 0 11 11z",
    "external": "M13 4h7v7 M20 4 10 14 M10 5H4v15h15v-6",
    "arrow": "M4 12h15m-6-6 6 6-6 6", "up": "M12 20V4m-7 7 7-7 7 7",
    "close": "m5 5 14 14 M19 5 5 19",
}
TAB_ICONS = ["file","book","layers","tree","calendar","chat","info","book","pen"]

def icon(name):
    return f'<svg class="glyph i-{name}" aria-hidden="true"><use href="#i-{name}"></use></svg>'

def attr(value):
    return escape(str(value), quote=True)

def url(value):
    if urlsplit(value).scheme not in {"https", "http"}:
        raise ValueError(f"Unexpected link scheme in {value!r}")
    return attr(value)

def plain(block):
    return (block.get("marker","") + " " + "".join(r["text"] for r in block["runs"])).strip()

def runs(block):
    parts = []
    for r in block["runs"]:
        value = escape(r["text"])
        for flag, tag in (("bold","strong"),("italic","em"),("underline","u"),("strikethrough","s")):
            if r.get(flag):
                value = f"<{tag}>{value}</{tag}>"
        for flag, cls in (("color","ink"),("background","paper")):
            if flag in r:
                color = r[flag]
                if not re.fullmatch("[0-9a-f]{6}", color):
                    raise ValueError("Invalid source color")
                value = f'<span class="source-{cls}" style="--original-{cls}:#{color}">{value}</span>'
        if "link" in r:
            value = f'<a href="{url(r["link"])}">{value}</a>'
        parts.append(value)
    prefix = f'<span class="num">{escape(block["marker"])} </span>' if "marker" in block else ""
    return prefix + "".join(parts)

def copy_button():
    return '<button class="copy icon" aria-label="Скопировать ссылку" title="Скопировать ссылку на пункт">'+icon("link")+'</button>'

def entry(tag, ident, html, css=""):
    return f'<{tag} class="entry {css}" id="{attr(ident)}"><span data-text>{html}</span>{copy_button()}</{tag}>'

def render_blocks(blocks, scope, role="body"):
    items = []
    for i, b in enumerate(blocks, 1):
        kind = b["type"]
        ident = b.get("id", f"{scope}-{i}")
        if kind in ("text","heading"):
            if role == "meta":
                items.append(f'<span data-text id="{attr(ident)}">{runs(b)}</span>')
                continue
            if role == "contents":
                match = re.search(r"Раздел (\d+(?:\.\d+)?)", plain(b))
                target = "section-" + match[1].replace(".", "-") if match else None
                html = runs(b)
                if target:
                    html = f'<a href="#{target}">{html}</a>'
                items.append(f'<div id="{attr(ident)}" data-text>{html}</div>')
                continue
            tag = "h"+str(b["level"]+1) if kind=="heading" else "p"
            css = "numbered" if "marker" in b and kind!="heading" else ""
            if scope == "title" and plain(b).startswith("«"): css = "motto"
            if scope == "title" and plain(b)=="<Содержание>": tag,css="h2","contents-title"
            if plain(b).startswith("————"): css="signature-line"
            items.append(entry(tag, ident, runs(b), css))
        elif kind=="image":
            name=b["file"]
            if Path(name).name != name or not (ROOT/"docs/assets"/name).is_file():
                raise ValueError(f"Missing image {name}")
            labels={"bennu.png":"Эмблема Expeditionary Force “Bennu”","hierarchy.png":"Схема иерархии","signature.png":"Подпись лидера","seal.png":"Печать лидера"}
            if b["layout"]=="BEHIND_TEXT":
                items.append(f'<img class="watermark" src="./assets/{attr(name)}" alt="" loading="lazy">')
            else:
                img=f'<img src="./assets/{attr(name)}" alt="{attr(labels.get(name,name))}" loading="lazy">'
                items.append(f'<figure class="document-image {attr(Path(name).stem)}"><a href="./assets/{attr(name)}">{img}</a></figure>')
        elif kind=="table":
            table_role = "contents" if scope=="title" else "meta" if role=="meta" else "ranks"
            table=[]
            for row_no,row in enumerate(b["rows"],1):
                cells=[]
                for col,cell in enumerate(row,1):
                    tag="th" if table_role=="ranks" and row_no==1 else "td"
                    inside=render_blocks(cell, f"{ident}-r{row_no}c{col}", table_role)
                    cells.append(f'<{tag}>{inside}</{tag}>')
                table.append('<tr>'+''.join(cells)+'</tr>')
            items.append(f'<div class="table-wrap {table_role}"><table><tbody>'+''.join(table)+'</tbody></table></div>')
        elif kind=="rule":
            items.append('<hr>')
        elif kind=="pageNumber":
            items.append('<span class="page-field" aria-label="Автоматический номер страницы"></span>')
        else:
            raise ValueError(f"Unknown block {kind}")
    return "\n".join(items)

def render_page(tab):
    key, label = tab["id"], tab["title"]
    head = render_blocks(tab["header"], key+"-header", "meta")
    foot = render_blocks(tab["footer"], key+"-footer", "meta")
    if key=="title":
        headers = [b for b in tab["header"] if b["type"]!="table"]
        tables = [b for b in tab["header"] if b["type"]=="table"]
        cover, *rest = tab["body"]
        assert cover["type"]=="image"
        hero=(f'<div class="hero"><div class="hero-content"><div class="eyebrow">{render_blocks(headers,key+"-head","meta")}</div>'
              f'<h1 id="document-name" data-text>{escape(DOC["title"])}</h1>'
              f'<a class="read" href="#section-1">Читать устав {icon("arrow")}</a></div>'
              f'<img class="hero-emblem" src="./assets/{attr(cover["file"])}" alt="Эмблема Expeditionary Force “Bennu”" width="600" height="600"></div>')
        body=hero+render_blocks(tables,key+"-metadata","meta")+render_blocks(rest,key)
        alt=render_blocks(tab["alternateHeader"],key+"-alt-header","meta")+render_blocks(tab["alternateFooter"],key+"-alt-footer","meta")
        foot+=f'<details class="alt"><summary>Колонтитулы следующих страниц</summary>{alt}</details>'
    else:
        body=(f'<div class="chapter-head"><div class="eyebrow">{head}</div>'
              f'<h2 id="{key}-name" data-text>{escape(label)}</h2></div>'+render_blocks(tab["body"],key))
    return f'<section class="chapter" data-title="{attr(label)}" id="{attr(key)}">{body}<footer class="doc-footer">{foot}</footer></section>'

def build():
    nav=[]
    for i,t in enumerate(TABS):
        key=attr(t["id"])
        links=[f'<a href="#{attr(b["id"])}">{escape(plain(b))}</a>' for b in t["body"] if b["type"]=="heading"]
        nav.append(f'<div class="nav-group"><a class="nav-tab" href="#{key}">{icon(TAB_ICONS[i] if i<len(TAB_ICONS) else "file")}<span>{escape(t["title"])}</span></a>'+('<div class="subnav">'+''.join(links)+'</div>' if links else '')+'</div>')
    symbols='<svg xmlns="http://www.w3.org/2000/svg" class="symbols" aria-hidden="true">'+''.join(f'<symbol id="i-{k}" viewBox="0 0 24 24"><path d="{v}"/></symbol>' for k,v in ICONS.items())+'</svg>'
    replacements={**{k:icon(k) for k in ICONS},"TITLE":escape(DOC["title"]),"URL":url(DOC["url"]),"NAV":"\n".join(nav),"CONTENT":"\n".join(map(render_page,TABS)),"SYMBOLS":symbols,"FIRST":escape(TABS[0]["title"])}
    # Refresh browser caches when the visual design changes.
    skin = b"".join((ROOT/"docs"/name).read_bytes() for name in ("style.css", "theme.js"))
    replacements["ASSET_VERSION"] = hashlib.sha256(skin).hexdigest()[:12]
    template=(ROOT/"source/layout.html").read_text(encoding="utf-8")
    page=re.sub(r"@@(\w+)@@",lambda m:replacements[m[1]],template)
    (ROOT/"docs/index.html").write_text(page,encoding="utf-8",newline="\n")

if __name__=="__main__":
    build()
