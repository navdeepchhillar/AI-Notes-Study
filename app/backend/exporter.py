"""Turn markdown notes into PDF, Word, PowerPoint or Markdown files."""
import io
import re
from pathlib import Path

FONTS = Path(__file__).parent / "fonts"
BULLETS_PER_SLIDE = 6
CHARS_PER_SLIDE = 520
ROWS_PER_SLIDE = 7

MIME = {
    "md": "text/markdown; charset=utf-8",
    "pdf": "application/pdf",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
}


def clean(text: str) -> str:
    text = re.sub(r"\[([^\]]+)\]\((https?://[^)]+)\)", r"\1 (\2)", text)
    text = re.sub(r"<br\s*/?>", " ", text)
    text = re.sub(r"(\*\*|__|`)", "", text)
    text = re.sub(r"(?<!\w)\*(?!\s)(.+?)\*(?!\w)", r"\1", text)
    # Control characters are not allowed inside docx / pptx XML.
    return re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", text).strip()


def parse(markdown: str) -> list:
    """Return blocks: (kind, level, value) with kind heading | bullet | number | para | table."""
    blocks, table = [], []

    def flush():
        if table:
            width = max(len(r) for r in table)
            blocks.append(("table", 0, [r + [""] * (width - len(r)) for r in table]))
            table.clear()

    for line in markdown.splitlines():
        stripped = line.strip()
        if stripped.startswith("|") and stripped.endswith("|") and len(stripped) > 1:
            cells = [clean(c) for c in stripped[1:-1].split("|")]
            if not all(re.fullmatch(r":?-{2,}:?|", c) for c in cells):
                table.append(cells)
            continue
        flush()
        if not stripped or stripped.startswith("```") or re.fullmatch(r"[-*_]{3,}", stripped):
            continue
        heading = re.match(r"(#{1,6})\s+(.*)", stripped)
        bullet = re.match(r"(\s*)[-*+•]\s+(.*)", line)
        number = re.match(r"(\s*)\d+[.)]\s+(.*)", line)
        if heading:
            blocks.append(("heading", len(heading[1]), clean(heading[2])))
        elif bullet or number:
            match = bullet or number
            blocks.append(("bullet" if bullet else "number", min(len(match[1]) // 2, 2), clean(match[2])))
        else:
            blocks.append(("para", 0, clean(stripped.lstrip("> "))))
    flush()
    return blocks


def to_docx(title: str, markdown: str) -> bytes:
    import docx
    document = docx.Document()
    document.add_heading(clean(title), 0)
    for kind, level, value in parse(markdown):
        if kind == "heading":
            document.add_heading(value, min(level, 4))
        elif kind in ("bullet", "number"):
            style = "List Bullet" if kind == "bullet" else "List Number"
            document.add_paragraph(value, style=style + (f" {level + 1}" if level else ""))
        elif kind == "table":
            table = document.add_table(rows=len(value), cols=len(value[0]), style="Light Grid Accent 1")
            for r, row in enumerate(value):
                for c, cell in enumerate(row):
                    table.cell(r, c).text = cell
        else:
            document.add_paragraph(value)
    out = io.BytesIO()
    document.save(out)
    return out.getvalue()


def to_pdf(title: str, markdown: str) -> bytes:
    from fpdf import FPDF
    pdf = FPDF()
    pdf.add_font("dejavu", "", FONTS / "DejaVuSans.ttf")
    pdf.add_font("dejavu", "B", FONTS / "DejaVuSans-Bold.ttf")
    pdf.set_auto_page_break(True, 16)
    pdf.add_page()

    def write(text, size=11, bold=False, indent=0, gap=1.5):
        pdf.set_font("dejavu", "B" if bold else "", size)
        pdf.set_x(pdf.l_margin + indent)
        pdf.multi_cell(0, size * 0.5, text, new_x="LMARGIN", new_y="NEXT", wrapmode="WORD")
        pdf.ln(gap)

    write(clean(title), 18, True, gap=4)
    for kind, level, value in parse(markdown):
        if kind == "heading":
            pdf.ln(2)
            write(value, {1: 16, 2: 14}.get(level, 12), True)
        elif kind in ("bullet", "number"):
            write(f"•  {value}", indent=3 + level * 6, gap=0.8)
        elif kind == "table":
            pdf.set_font("dejavu", "", 9)
            with pdf.table(line_height=5, text_align="LEFT") as table:
                for row in value:
                    cells = table.row()
                    for cell in row:
                        cells.cell(cell)
            pdf.ln(3)
        else:
            write(value)
    return bytes(pdf.output())


def slide_plan(title: str, markdown: str) -> list:
    """Group blocks into slides: (heading, bullets) or (heading, table rows)."""
    slides, heading, items = [], clean(title), []

    def flush():
        page, size = [], 0
        for level, text in items:
            if page and (len(page) >= BULLETS_PER_SLIDE or size + len(text) > CHARS_PER_SLIDE):
                slides.append((heading, "bullets", page))
                page, size = [], 0
            page.append((level, text))
            size += len(text)
        if page:
            slides.append((heading, "bullets", page))
        items.clear()

    for kind, level, value in parse(markdown):
        if kind == "heading":
            flush()
            heading = value
        elif kind == "table":
            flush()
            head, rows = value[0], value[1:]
            for i in range(0, max(len(rows), 1), ROWS_PER_SLIDE):
                slides.append((heading, "table", [head] + rows[i:i + ROWS_PER_SLIDE]))
        else:
            # Split long paragraphs so text never runs off the slide.
            while len(value) > CHARS_PER_SLIDE:
                cut = value.rfind(" ", 0, CHARS_PER_SLIDE)
                cut = cut if cut > 0 else CHARS_PER_SLIDE
                items.append((level, value[:cut]))
                value = value[cut:].strip()
            items.append((level, value))
    flush()
    return slides


def to_pptx(title: str, markdown: str) -> bytes:
    from pptx import Presentation
    from pptx.enum.text import MSO_ANCHOR
    from pptx.util import Inches, Pt

    deck = Presentation()
    deck.slide_width, deck.slide_height = Inches(13.333), Inches(7.5)

    def text_box(slide, text, top, height, size, bold=False):
        frame = slide.shapes.add_textbox(Inches(0.8), Inches(top), Inches(11.7), Inches(height)).text_frame
        frame.word_wrap = True
        frame.vertical_anchor = MSO_ANCHOR.TOP
        frame.text = text
        frame.paragraphs[0].font.size = Pt(size)
        frame.paragraphs[0].font.bold = bold
        return frame

    cover = deck.slides.add_slide(deck.slide_layouts[6])
    text_box(cover, clean(title), 2.7, 2, 44, True)

    for heading, kind, content in slide_plan(title, markdown):
        slide = deck.slides.add_slide(deck.slide_layouts[6])
        text_box(slide, heading, 0.4, 1.1, 30, True)
        if kind == "table":
            columns = len(content[0])
            table = slide.shapes.add_table(
                len(content), columns, Inches(0.8), Inches(1.7), Inches(11.7), Inches(0.5 * len(content))
            ).table
            for r, row in enumerate(content):
                for c, value in enumerate(row):
                    table.cell(r, c).text = value
                    table.cell(r, c).text_frame.paragraphs[0].font.size = Pt(13)
        else:
            frame = slide.shapes.add_textbox(Inches(0.8), Inches(1.7), Inches(11.7), Inches(5.3)).text_frame
            frame.word_wrap = True
            for i, (level, text) in enumerate(content):
                paragraph = frame.paragraphs[0] if i == 0 else frame.add_paragraph()
                paragraph.text = "      " * level + "•  " + text
                paragraph.font.size = Pt(20 if level == 0 else 17)
                paragraph.space_after = Pt(12)
    out = io.BytesIO()
    deck.save(out)
    return out.getvalue()


def export(fmt: str, title: str, markdown: str) -> bytes:
    if fmt == "md":
        return f"# {title}\n\n{markdown}\n".encode("utf-8")
    return {"pdf": to_pdf, "docx": to_docx, "pptx": to_pptx}[fmt](title, markdown)
