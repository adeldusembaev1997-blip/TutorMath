"""Builds GOST-formatted coursework DOCX for TutorMath CRM."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from docx.oxml.ns import qn
from coursework_docx_lib import (
    add_knitu_assignment_page,
    add_knitu_normcontrol_page,
    add_title_page,
    add_toc_page,
    configure_document,
)
from coursework_part1 import write_intro_and_ch1
from coursework_part2 import write_ch2_ch3_and_tail

OUT_PATH = Path(__file__).resolve().parent.parent / 'docs' / 'Курсовая_работа_TutorMath_CRM.docx'
FRONT_OUT_PATH = Path(__file__).resolve().parent.parent / 'docs' / 'Титульный_лист_Задание_Нормоконтроль_КНИТУ.docx'


def estimate_pages_for_elements(doc, start_after_text='СОДЕРЖАНИЕ'):
    """Walks XML body after TOC to estimate page numbers of headings & total page count."""
    body = doc.element.body
    headings_pages = []
    cur_page = 3.0  # Title (1) + TOC (2)
    started = False
    chars_total = 0
    words_total = 0
    tables_count = 0
    images_count = 0

    for child in body:
        tag = child.tag.split('}')[-1]
        if tag == 'p':
            m_ns = 'http://schemas.openxmlformats.org/officeDocument/2006/math'
            texts = [t.text or '' for t in child.findall('.//' + qn('w:t'))] + [
                t.text or '' for t in child.findall(f'.//{{{m_ns}}}t')
            ]
            full_text = ''.join(texts).strip()
            has_br = bool(child.findall('.//' + qn('w:br')))
            has_pic = bool(child.findall('.//' + qn('w:drawing')))
            pStyle_el = child.find('.//' + qn('w:pStyle'))
            style_val = pStyle_el.get(qn('w:val')) if pStyle_el is not None else ''

            if full_text == 'ВВЕДЕНИЕ':
                started = True
            if not started:
                continue

            if has_br:
                cur_page = float(math.ceil(cur_page))
                if cur_page == int(cur_page) and (cur_page > 3.0 or full_text != 'ВВЕДЕНИЕ'):
                    # explicit page break starts a new page if not already at top
                    pass

            if style_val in ('Heading1', 'Heading2', 'Heading3') and full_text:
                lvl = int(style_val[-1])
                headings_pages.append((full_text, int(math.floor(cur_page)), lvl))

            if has_pic:
                images_count += 1
                cur_page += 0.45
            elif full_text:
                chars_total += len(full_text)
                words_total += len(full_text.split())
                # ~58 chars/line, ~31 lines/page => ~1798 chars/page at TNR 14pt 1.5 spacing
                lines = max(1, math.ceil(len(full_text) / 58))
                cur_page += lines / 31.0

            if has_br:
                cur_page = math.floor(cur_page) + 0.01

        elif tag == 'tbl':
            if not started:
                continue
            tables_count += 1
            rows = child.findall('.//' + qn('w:tr'))
            cell_texts = [''.join(t.text or '' for t in r.findall('.//' + qn('w:t'))) for r in rows]
            if len(rows) == 1 and len(rows[0].findall('.//' + qn('w:tc'))) == 2:
                # Formula row
                cur_page += 0.11
            else:
                # Code block or GOST data table
                total_tbl_lines = 0
                for ct in cell_texts:
                    nl = max(1, ct.count('\n') + math.ceil(len(ct) / 85))
                    total_tbl_lines += nl
                cur_page += max(0.14, total_tbl_lines / 34.0)

    total_pages = int(math.ceil(cur_page))
    return headings_pages, {
        'total_pages': total_pages,
        'chars': chars_total,
        'words': words_total,
        'tables': tables_count,
        'images': images_count,
    }


def build(out_path=OUT_PATH):
    # Pass 1: build body to measure estimated page positions
    doc1 = configure_document()
    add_title_page(doc1)
    toc_placeholder = []
    add_toc_page(doc1, toc_placeholder)

    collected = []

    def track(title, level, key=None):
        collected.append((title, level))

    write_intro_and_ch1(doc1, track)
    write_ch2_ch3_and_tail(doc1, track)

    headings_pages, stats = estimate_pages_for_elements(doc1)

    # Pass 2: build final DOCX with populated TOC numbers
    doc2 = configure_document()
    add_title_page(doc2)
    add_toc_page(doc2, headings_pages)
    write_intro_and_ch1(doc2, lambda *a, **k: None)
    write_ch2_ch3_and_tail(doc2, lambda *a, **k: None)

    out_path = Path(out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    try:
        doc2.save(str(out_path))
    except PermissionError:
        fallback = out_path.with_name(out_path.stem + '_latex' + out_path.suffix)
        print(f'Warning: {out_path.name} is locked (open in Word); saving to {fallback.name}')
        doc2.save(str(fallback))
        out_path = fallback

    print(f'Saved: {out_path}')
    print(f'Estimated pages: ~{stats["total_pages"]} (Title + TOC + {stats["total_pages"] - 2} body pages)')
    print(f'Text chars (excluding tables): {stats["chars"]}, words: {stats["words"]}')
    print(f'Figures: {stats["images"]}, Tables/Formulas/Listings: {stats["tables"]}')
    for t, pg, lvl in headings_pages:
        if lvl <= 2:
            print(f'  {"  " * (lvl - 1)}{t} .... {pg}')


def build_front_sheets(out_path=FRONT_OUT_PATH):
    """Build standalone 3-page printable packet: Title Page + Assignment + Normcontrol."""
    doc = configure_document(numbered=False)
    add_title_page(doc)
    add_knitu_assignment_page(doc, page_break=True)
    add_knitu_normcontrol_page(doc, page_break=True)
    out_path = Path(out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    try:
        doc.save(str(out_path))
        print(f'Saved printable sheets: {out_path}')
    except PermissionError:
        print(f'Warning: {out_path.name} is locked (open in Word); skipping overwrite')


if __name__ == '__main__':
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else OUT_PATH
    build_front_sheets()
    build(target)
