"""GOST-compliant DOCX generator utilities for TutorMath CRM coursework."""
import re
from pathlib import Path
from lxml import etree
import latex2mathml.converter
from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Cm, Pt, RGBColor

FIG_DIR = Path(__file__).resolve().parent.parent / 'docs' / 'coursework_figures'
MML2OMML_XSL = Path(r'C:\Program Files\Microsoft Office\root\Office16\MML2OMML.XSL')
_OMML_TRANSFORM = etree.XSLT(etree.parse(str(MML2OMML_XSL))) if MML2OMML_XSL.exists() else None
MATH_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/math'
W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'


def _mtag(name):
    return f'{{{MATH_NS}}}{name}'


def _wtag(name):
    return f'{{{W_NS}}}{name}'


def _wrap_cases_brace(omml):
    """Convert '{' text run followed by matrix <m:m> into stretchy OMML <m:d> delimiter."""
    for parent in list(omml.iter()):
        children = list(parent)
        i = 0
        while i < len(children) - 1:
            cur = children[i]
            nxt = children[i + 1]
            if cur.tag == _mtag('r') and nxt.tag == _mtag('m'):
                txt = ''.join(t.text or '' for t in cur.findall(_mtag('t')))
                if txt == '{':
                    idx = parent.index(cur)
                    parent.remove(cur)
                    parent.remove(nxt)
                    d_el = etree.Element(_mtag('d'))
                    d_pr = etree.SubElement(d_el, _mtag('dPr'))
                    beg = etree.SubElement(d_pr, _mtag('begChr'))
                    beg.set(_mtag('val'), '{')
                    end = etree.SubElement(d_pr, _mtag('endChr'))
                    end.set(_mtag('val'), '')
                    e_el = etree.SubElement(d_el, _mtag('e'))
                    e_el.append(nxt)
                    parent.insert(idx, d_el)
                    children = list(parent)
                    continue
            i += 1


def _style_omml_runs(omml, size_pt=14):
    """Attach Cambria Math and matching font size <w:rPr> to every <m:r>."""
    sz_val = str(int(round(size_pt * 2)))
    for mr in omml.findall('.//' + _mtag('r')):
        t_el = mr.find(_mtag('t'))
        if t_el is None:
            continue
        if mr.find(_wtag('rPr')) is None:
            wrpr = etree.Element(_wtag('rPr'))
            rf = etree.SubElement(wrpr, _wtag('rFonts'))
            rf.set(_wtag('ascii'), 'Cambria Math')
            rf.set(_wtag('hAnsi'), 'Cambria Math')
            sz = etree.SubElement(wrpr, _wtag('sz'))
            sz.set(_wtag('val'), sz_val)
            szcs = etree.SubElement(wrpr, _wtag('szCs'))
            szcs.set(_wtag('val'), sz_val)
            mr.insert(mr.index(t_el), wrpr)


def latex_to_omml(latex_expr, size_pt=14):
    """Convert a LaTeX expression to a native Word OMML <m:oMath> element."""
    if _OMML_TRANSFORM is None:
        raise RuntimeError(f'MML2OMML.XSL not found at {MML2OMML_XSL}')
    mml_str = latex2mathml.converter.convert(latex_expr)
    mml_root = etree.fromstring(mml_str.encode('utf-8'))
    omml_root = _OMML_TRANSFORM(mml_root).getroot()
    etree.cleanup_namespaces(omml_root)
    _wrap_cases_brace(omml_root)
    _style_omml_runs(omml_root, size_pt=size_pt)
    return omml_root


def append_rich_runs(paragraph, text, size_pt=14, bold=False, font_name='Times New Roman'):
    """Split text on inline $...$ LaTeX segments and emit Word runs + <m:oMath> equations."""
    parts = re.split(r'(\$[^$]+\$)', str(text))
    for part in parts:
        if not part:
            continue
        if part.startswith('$') and part.endswith('$') and len(part) > 2:
            omml = latex_to_omml(part[1:-1], size_pt=size_pt)
            paragraph._element.append(omml)
        else:
            r = paragraph.add_run(part)
            set_run_font(r, name=font_name, size_pt=size_pt, bold=bold)


def set_run_font(run, name='Times New Roman', size_pt=14, bold=False, italic=False, color_hex=None):
    run.font.name = name
    run.font.size = Pt(size_pt)
    run.bold = bold
    run.italic = italic
    if color_hex:
        run.font.color.rgb = RGBColor.from_string(color_hex)
    else:
        run.font.color.rgb = RGBColor(0, 0, 0)
    rPr = run._element.get_or_add_rPr()
    rFonts = rPr.find(qn('w:rFonts'))
    if rFonts is None:
        rFonts = OxmlElement('w:rFonts')
        rPr.insert(0, rFonts)
    rFonts.set(qn('w:ascii'), name)
    rFonts.set(qn('w:hAnsi'), name)
    rFonts.set(qn('w:cs'), name)


def configure_document(numbered=True):
    doc = Document()
    sec = doc.sections[0]
    sec.page_width = Cm(21.0)
    sec.page_height = Cm(29.7)
    sec.left_margin = Cm(3.0)
    sec.right_margin = Cm(1.5)
    sec.top_margin = Cm(2.0)
    sec.bottom_margin = Cm(2.0)
    sec.different_first_page_header_footer = True

    if numbered:
        # Bottom center page numbering starting from page 2
        footer = sec.footer
        fp = footer.paragraphs[0]
        fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
        fp.paragraph_format.space_before = Pt(0)
        fp.paragraph_format.space_after = Pt(0)

        r_begin = fp.add_run()
        fld1 = parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="begin"/>')
        r_begin._element.append(fld1)

        r_instr = fp.add_run()
        set_run_font(r_instr, size_pt=12)
        instr = parse_xml(f'<w:instrText {nsdecls("w")} xml:space="preserve"> PAGE </w:instrText>')
        r_instr._element.append(instr)

        r_sep = fp.add_run()
        fld2 = parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="separate"/>')
        r_sep._element.append(fld2)

        r_val = fp.add_run('2')
        set_run_font(r_val, size_pt=12)

        r_end = fp.add_run()
        fld3 = parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="end"/>')
        r_end._element.append(fld3)

    normal = doc.styles['Normal']
    normal.font.name = 'Times New Roman'
    normal.font.size = Pt(14)
    normal.font.color.rgb = RGBColor(0, 0, 0)

    for lvl in (1, 2, 3):
        st = doc.styles[f'Heading {lvl}']
        st.font.name = 'Times New Roman'
        st.font.size = Pt(14)
        st.font.bold = True
        st.font.color.rgb = RGBColor(0, 0, 0)

    # Configure Word math settings (Cambria Math)
    settings_el = doc.settings.element
    if settings_el.find(_mtag('mathPr')) is None:
        settings_el.append(parse_xml(
            f'<m:mathPr xmlns:m="{MATH_NS}">'
            '<m:mathFont m:val="Cambria Math"/>'
            '<m:brkBin m:val="before"/>'
            '<m:brkBinSub m:val="--"/>'
            '<m:smallFrac m:val="0"/>'
            '<m:dispDef/>'
            '<m:lMargin m:val="0"/>'
            '<m:rMargin m:val="0"/>'
            '<m:defJc m:val="centerGroup"/>'
            '<m:wrapIndent m:val="1440"/>'
            '<m:intLim m:val="subSup"/>'
            '<m:naryLim m:val="undOvr"/>'
            '</m:mathPr>'
        ))

    return doc


def add_body_p(doc, text, indent_cm=1.25, align=WD_ALIGN_PARAGRAPH.JUSTIFY, bold=False, space_after=0, line_spacing=1.5):
    p = doc.add_paragraph()
    p.alignment = align
    pf = p.paragraph_format
    pf.first_line_indent = Cm(indent_cm)
    pf.line_spacing_rule = WD_LINE_SPACING.MULTIPLE
    pf.line_spacing = line_spacing
    pf.space_before = Pt(0)
    pf.space_after = Pt(space_after)
    append_rich_runs(p, text, size_pt=14, bold=bold)
    return p


def add_bullet_p(doc, lead_bold, text):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    pf = p.paragraph_format
    pf.left_indent = Cm(1.25)
    pf.first_line_indent = Cm(-0.5)
    pf.line_spacing = 1.5
    pf.space_before = Pt(0)
    pf.space_after = Pt(2)
    r1 = p.add_run('– ' + lead_bold)
    set_run_font(r1, size_pt=14, bold=bool(lead_bold))
    r2 = p.add_run(text)
    set_run_font(r2, size_pt=14, bold=False)
    return p


def add_major_heading(doc, title, page_break=True):
    if page_break:
        doc.add_page_break()
    p = doc.add_paragraph(style='Heading 1')
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    pf = p.paragraph_format
    pf.first_line_indent = Cm(0)
    pf.line_spacing = 1.5
    pf.space_before = Pt(0)
    pf.space_after = Pt(12)
    pf.keep_with_next = True
    r = p.add_run(title)
    set_run_font(r, size_pt=14, bold=True)
    return p


def add_sub_heading(doc, title, level=2):
    style_name = f'Heading {level}'
    p = doc.add_paragraph(style=style_name)
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    pf = p.paragraph_format
    pf.first_line_indent = Cm(1.25)
    pf.line_spacing = 1.5
    pf.space_before = Pt(10 if level == 2 else 6)
    pf.space_after = Pt(4)
    pf.keep_with_next = True
    r = p.add_run(title)
    set_run_font(r, size_pt=14, bold=True)
    return p


def add_formula(doc, latex_expr, number_label):
    tbl = doc.add_table(rows=1, cols=2)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False

    # Strip all table borders
    tblPr = tbl._tbl.tblPr
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        '<w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/>'
        '<w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/>'
        '</w:tblBorders>'
    )
    tblPr.append(borders)

    c0, c1 = tbl.rows[0].cells
    c0.width = Cm(14.2)
    c1.width = Cm(2.3)
    c0.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
    c1.vertical_alignment = WD_ALIGN_VERTICAL.CENTER

    p0 = c0.paragraphs[0]
    p0.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p0.paragraph_format.first_line_indent = Cm(0)
    p0.paragraph_format.space_before = Pt(4)
    p0.paragraph_format.space_after = Pt(4)
    omml_para = etree.Element(_mtag('oMathPara'))
    omml_para_pr = etree.SubElement(omml_para, _mtag('oMathParaPr'))
    jc = etree.SubElement(omml_para_pr, _mtag('jc'))
    jc.set(_mtag('val'), 'center')
    omml_para.append(latex_to_omml(latex_expr, size_pt=14))
    p0._element.append(omml_para)

    p1 = c1.paragraphs[0]
    p1.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    p1.paragraph_format.first_line_indent = Cm(0)
    p1.paragraph_format.space_before = Pt(4)
    p1.paragraph_format.space_after = Pt(4)
    r1 = p1.add_run(f'({number_label})')
    set_run_font(r1, size_pt=14)


def add_figure(doc, filename, caption, width_cm=13.2):
    path = FIG_DIR / filename
    p_img = doc.add_paragraph()
    p_img.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_img.paragraph_format.first_line_indent = Cm(0)
    p_img.paragraph_format.space_before = Pt(8)
    p_img.paragraph_format.space_after = Pt(3)
    p_img.paragraph_format.keep_with_next = True
    run_img = p_img.add_run()
    run_img.add_picture(str(path), width=Cm(width_cm))

    p_cap = doc.add_paragraph()
    p_cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_cap.paragraph_format.first_line_indent = Cm(0)
    p_cap.paragraph_format.line_spacing = 1.2
    p_cap.paragraph_format.space_before = Pt(0)
    p_cap.paragraph_format.space_after = Pt(10)
    r_cap = p_cap.add_run(caption)
    set_run_font(r_cap, size_pt=12)


def add_gost_table(doc, caption, headers, rows, col_widths_cm=None, font_size=11):
    p_cap = doc.add_paragraph()
    p_cap.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p_cap.paragraph_format.first_line_indent = Cm(0)
    p_cap.paragraph_format.space_before = Pt(8)
    p_cap.paragraph_format.space_after = Pt(4)
    p_cap.paragraph_format.keep_with_next = True
    append_rich_runs(p_cap, caption, size_pt=13, bold=False)

    tbl = doc.add_table(rows=len(rows) + 1, cols=len(headers))
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False

    tblPr = tbl._tbl.tblPr
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        '<w:top w:val="single" w:sz="6" w:space="0" w:color="000000"/>'
        '<w:left w:val="single" w:sz="6" w:space="0" w:color="000000"/>'
        '<w:bottom w:val="single" w:sz="6" w:space="0" w:color="000000"/>'
        '<w:right w:val="single" w:sz="6" w:space="0" w:color="000000"/>'
        '<w:insideH w:val="single" w:sz="4" w:space="0" w:color="000000"/>'
        '<w:insideV w:val="single" w:sz="4" w:space="0" w:color="000000"/>'
        '</w:tblBorders>'
    )
    tblPr.append(borders)

    # Header row
    hdr_row = tbl.rows[0]
    trPr = hdr_row._tr.get_or_add_trPr()
    trPr.append(parse_xml(f'<w:tblHeader {nsdecls("w")}/>'))
    trPr.append(parse_xml(f'<w:cantSplit {nsdecls("w")}/>'))

    for idx, text in enumerate(headers):
        cell = hdr_row.cells[idx]
        if col_widths_cm:
            cell.width = Cm(col_widths_cm[idx])
        cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        tcPr = cell._tc.get_or_add_tcPr()
        tcPr.append(parse_xml(f'<w:shd {nsdecls("w")} w:fill="EFEFEF"/>'))
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.first_line_indent = Cm(0)
        p.paragraph_format.line_spacing = 1.15
        p.paragraph_format.space_before = Pt(2)
        p.paragraph_format.space_after = Pt(2)
        append_rich_runs(p, text, size_pt=font_size, bold=True)

    for row_data in rows:
        row = tbl.add_row() if False else None
    for r_i, row_data in enumerate(rows):
        row = tbl.rows[r_i + 1]
        row._tr.get_or_add_trPr().append(parse_xml(f'<w:cantSplit {nsdecls("w")}/>'))
        for c_i, text in enumerate(row_data):
            cell = row.cells[c_i]
            if col_widths_cm:
                cell.width = Cm(col_widths_cm[c_i])
            cell.vertical_alignment = WD_ALIGN_VERTICAL.TOP
            p = cell.paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT
            p.paragraph_format.first_line_indent = Cm(0)
            p.paragraph_format.line_spacing = 1.15
            p.paragraph_format.space_before = Pt(2)
            p.paragraph_format.space_after = Pt(2)
            append_rich_runs(p, text, size_pt=font_size, bold=False)

    sp = doc.add_paragraph()
    sp.paragraph_format.space_before = Pt(0)
    sp.paragraph_format.space_after = Pt(4)


def add_code_block(doc, title, code_text):
    p_t = doc.add_paragraph()
    p_t.paragraph_format.first_line_indent = Cm(0)
    p_t.paragraph_format.space_before = Pt(8)
    p_t.paragraph_format.space_after = Pt(3)
    p_t.paragraph_format.keep_with_next = True
    r_t = p_t.add_run(title)
    set_run_font(r_t, size_pt=12, bold=True)

    tbl = doc.add_table(rows=1, cols=1)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False
    cell = tbl.rows[0].cells[0]
    cell.width = Cm(16.5)
    tcPr = cell._tc.get_or_add_tcPr()
    tcPr.append(parse_xml(f'<w:shd {nsdecls("w")} w:fill="F7F7F7"/>'))
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        '<w:top w:val="single" w:sz="4" w:color="CCCCCC"/>'
        '<w:left w:val="single" w:sz="12" w:color="2554E8"/>'
        '<w:bottom w:val="single" w:sz="4" w:color="CCCCCC"/>'
        '<w:right w:val="single" w:sz="4" w:color="CCCCCC"/>'
        '</w:tblBorders>'
    )
    tbl._tbl.tblPr.append(borders)
    p = cell.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.first_line_indent = Cm(0)
    p.paragraph_format.line_spacing = 1.1
    p.paragraph_format.space_before = Pt(3)
    p.paragraph_format.space_after = Pt(3)
    r = p.add_run(code_text.strip())
    set_run_font(r, name='Courier New', size_pt=9.5)


COURSEWORK_META = {
    'university_short': '(КНИТУ)',
    'department_full': 'Интеллектуальных систем и управления информационными ресурсами',
    'department_short': 'ИСУИР',
    'direction': '02.03.03',
    'profile': 'информационные системы и базы данных',
    'group': '831-72',
    'work_type_title': 'КУРСОВАЯ РАБОТА',
    'discipline': 'Разработка пользовательского интерфейса',
    'theme': 'Разработка веб-приложения для управления деятельностью репетитора',
    'student_full_nom': 'Дусембаев Адель Каирбекович',
    'student_full_dat': 'Дусембаеву Аделю Каирбековичу',
    'student_short': 'Дусембаев А.К.',
    'student_gen_short': 'Дусембаева А. К.',
    'supervisor_short': 'Бахтеев С. А.',
    'normcontrol_short': '',
    'city': 'Казань',
    'year': '2026',
}


def _strip_table_borders(tbl):
    tbl._tbl.tblPr.append(parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        '<w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/>'
        '<w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/>'
        '</w:tblBorders>'
    ))


def _add_p_segments(doc, segments, align=WD_ALIGN_PARAGRAPH.LEFT, size_pt=13, line_spacing=1.2, after=2, before=0, indent_cm=0):
    p = doc.add_paragraph()
    p.alignment = align
    pf = p.paragraph_format
    pf.first_line_indent = Cm(indent_cm)
    pf.line_spacing = line_spacing
    pf.space_before = Pt(before)
    pf.space_after = Pt(after)
    for txt, b, u in segments:
        r = p.add_run(txt)
        r.underline = u
        set_run_font(r, size_pt=size_pt, bold=b)
    return p


def add_title_page(doc, meta=COURSEWORK_META):
    logo_path = FIG_DIR / 'knitu_logo.jpg'
    if logo_path.exists():
        p_logo = doc.add_paragraph()
        p_logo.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p_logo.paragraph_format.first_line_indent = Cm(0)
        p_logo.paragraph_format.space_before = Pt(0)
        p_logo.paragraph_format.space_after = Pt(3)
        p_logo.add_run().add_picture(str(logo_path), width=Cm(1.15))

    def hdr_line(text, bold=False, after=0, size=12.5):
        return _add_p_segments(doc, [(text, bold, False)], align=WD_ALIGN_PARAGRAPH.CENTER, size_pt=size, line_spacing=1.12, after=after)

    hdr_line('МИНОБРНАУКИ РОССИИ', bold=True, size=12.5)
    hdr_line('федеральное государственное бюджетное образовательное учреждение', bold=True, size=12)
    hdr_line('высшего образования', bold=True, size=12)
    hdr_line('«Казанский национальный исследовательский технологический университет»', bold=True, size=12)
    hdr_line(meta['university_short'], bold=True, size=12.5, after=12)

    _add_p_segments(doc, [('Кафедра ', False, False), (meta['department_full'], False, True)], size_pt=13, line_spacing=1.15, after=3)
    _add_p_segments(doc, [('Направление (специальность) ', False, False), (meta['direction'], False, True)], size_pt=13, line_spacing=1.15, after=3)
    _add_p_segments(doc, [('Направленность (профиль, специализация) ', False, False), (meta['profile'], False, True)], size_pt=13, line_spacing=1.15, after=3)
    _add_p_segments(doc, [('Группа ', False, False), (meta['group'], False, True)], size_pt=13, line_spacing=1.15, after=18)

    hdr_line(meta['work_type_title'], bold=True, size=15, after=6)
    hdr_line(f'по дисциплине «{meta["discipline"]}»', size=13.5, after=4)
    _add_p_segments(
        doc,
        [('на тему «', False, False), (meta['theme'], True, True), ('»', False, False)],
        align=WD_ALIGN_PARAGRAPH.CENTER,
        size_pt=13.5,
        line_spacing=1.2,
        after=22,
    )

    tbl = doc.add_table(rows=6, cols=3)
    tbl.autofit = False
    _strip_table_borders(tbl)
    tbl._tbl.tblPr.append(parse_xml(f'<w:tblLayout {nsdecls("w")} w:type="fixed"/>'))
    col_w = [Cm(3.7), Cm(4.8), Cm(8.0)]
    for c_i, w_cm in enumerate(col_w):
        tbl.columns[c_i].width = w_cm
    sup_val = f'__________, {meta["supervisor_short"]}'
    norm_val = meta['normcontrol_short'] or '__________________________'
    sig_rows = [
        ('Исполнитель', '____________________', meta['student_short'], False, True),
        ('', '(дата, подпись)', '(Ф.И.О.)', True, False),
        ('Руководитель', '____________________', sup_val, False, True),
        ('', '(дата, подпись)', 'должность, (Ф.И.О.)', True, False),
        ('Нормоконтролер', '____________________', norm_val, False, bool(meta['normcontrol_short'])),
        ('', '(дата, подпись)', 'должность, (Ф.И.О.)', True, False),
    ]
    for r_i, (c0_txt, c1_txt, c2_txt, is_cap, ul_right) in enumerate(sig_rows):
        row = tbl.rows[r_i]
        row._tr.get_or_add_trPr().append(parse_xml(f'<w:cantSplit {nsdecls("w")}/>'))
        for c_i, val in enumerate((c0_txt, c1_txt, c2_txt)):
            cell = row.cells[c_i]
            cell.width = col_w[c_i]
            p = cell.paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT if c_i == 0 else WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.first_line_indent = Cm(0)
            p.paragraph_format.line_spacing = 1.05
            p.paragraph_format.space_before = Pt(4 if not is_cap else 0)
            p.paragraph_format.space_after = Pt(0 if not is_cap else 5)
            r = p.add_run(val)
            if c_i == 2 and ul_right:
                r.underline = True
            set_run_font(r, size_pt=10 if is_cap else 13, bold=False)

    _add_p_segments(doc, [('Работа (проект) защищена с оценкой ________________________', False, False)], size_pt=13, line_spacing=1.2, before=16, after=6)
    _add_p_segments(doc, [('Руководитель __________________________________________', False, False)], size_pt=13, line_spacing=1.1, after=0)
    _add_p_segments(doc, [('(дата, подпись)', False, False)], align=WD_ALIGN_PARAGRAPH.CENTER, size_pt=10, line_spacing=1.05, after=22)
    _add_p_segments(
        doc,
        [(f'{meta["city"]}, {meta["year"]}', False, False)],
        align=WD_ALIGN_PARAGRAPH.CENTER,
        size_pt=13,
        line_spacing=1.1,
        after=0,
    )


def add_knitu_assignment_page(doc, meta=COURSEWORK_META, page_break=True):
    add_major_heading(doc, 'З А Д А Н И Е', page_break=page_break)

    _add_p_segments(
        doc,
        [('На курсовую работу (проект) студенту кафедры: ', False, False),
         (f'{meta["department_short"]}, гр. {meta["group"]}, {meta["student_full_dat"]}', False, True)],
        size_pt=13, line_spacing=1.22, after=6,
    )
    _add_p_segments(
        doc,
        [('Тема работы (проекта): ', False, False), (meta['theme'], False, True)],
        size_pt=13, line_spacing=1.22, after=6,
    )
    _add_p_segments(
        doc,
        [('Исходные данные к проекту: ', False, False),
         ('Предметная область индивидуального репетиторства, требования к пользовательскому интерфейсу '
          '(SPA React, TypeScript), серверному API (Node.js, Express) и базе данных (SQLite, Prisma ORM).', False, True)],
        size_pt=13, line_spacing=1.22, after=6,
    )
    _add_p_segments(
        doc,
        [('Содержание расчетно-пояснительной записки (включая перечень подлежащих разработке вопросов, '
          'включая вопросы стандартизации и контроля качества): ', False, False),
         ('АНАЛИЗ ПРЕДМЕТНОЙ ОБЛАСТИ И КОНКУРЕНТОВ, ПРОЕКТИРОВАНИЕ ПОЛЬЗОВАТЕЛЬСКОГО ИНТЕРФЕЙСА И АРХИТЕКТУРЫ, '
          'РЕАЛИЗАЦИЯ СЦЕНАРИЕВ ЗАЯВОК И СБП-КОРЗИНЫ, ИНТЕГРАЦИЯ МАТЕМАТИЧЕСКИХ МОДЕЛЕЙ (МНК+EMA, ЭББИНГАУЗ, '
          'СКОРИНГ СЛОТОВ), ПРОВЕРКА БЕЗОПАСНОСТИ (RBAC) И ОПТИМИЗАЦИЯ СБОРКИ, DOCKER И CI/CD.', False, True)],
        size_pt=13, line_spacing=1.22, after=6,
    )
    _add_p_segments(
        doc,
        [('Перечень графического материала (схемной документации): ', False, False),
         ('Схемы клиент-серверной архитектуры и бизнес-процессов, графики математических моделей и динамики '
          'оптимизации сборки, презентационный материал.', False, True)],
        size_pt=13, line_spacing=1.22, after=6,
    )
    _add_p_segments(
        doc,
        [('Консультанты по проекту (с указанием относящихся к ним разделов)', False, False)],
        size_pt=13, line_spacing=1.2, after=4,
    )
    _add_p_segments(doc, [('____________________________________________________________________', False, False)], size_pt=13, line_spacing=1.18, after=4)
    _add_p_segments(doc, [('____________________________________________________________________', False, False)], size_pt=13, line_spacing=1.18, after=18)

    _add_p_segments(
        doc,
        [(f'Дата выдачи задания «_____» ___________________ {meta["year"]} г.', False, False)],
        size_pt=13, line_spacing=1.2, after=8,
    )

    sig_tbl = doc.add_table(rows=2, cols=3)
    sig_tbl.autofit = False
    _strip_table_borders(sig_tbl)
    sig_tbl._tbl.tblPr.append(parse_xml(f'<w:tblLayout {nsdecls("w")} w:type="fixed"/>'))
    sw = [Cm(5.8), Cm(4.2), Cm(6.5)]
    for c_i, w_cm in enumerate(sw):
        sig_tbl.columns[c_i].width = w_cm
    s_rows = [
        ('Руководитель работы (проекта)', '__________________', f'({meta["supervisor_short"]})'),
        ('', '(подпись)', '(фамилия, инициалы)'),
    ]
    for r_i, vals in enumerate(s_rows):
        for c_i, val in enumerate(vals):
            cell = sig_tbl.rows[r_i].cells[c_i]
            cell.width = sw[c_i]
            p = cell.paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT if c_i == 0 else WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.first_line_indent = Cm(0)
            p.paragraph_format.line_spacing = 1.05
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            r = p.add_run(val)
            if r_i == 0 and c_i == 2:
                r.underline = True
            set_run_font(r, size_pt=9.5 if r_i == 1 else 13, bold=False)


def add_knitu_normcontrol_page(doc, meta=COURSEWORK_META, page_break=True):
    add_major_heading(doc, 'ЛИСТ НОРМОКОНТРОЛЕРА', page_break=page_break)

    clauses = [
        '1. Лист является обязательным приложением к пояснительной записке курсового проекта (работы).',
        '2. Нормоконтролер имеет право возвращать документацию без рассмотрения в случаях:',
        '– нарушения установленной комплектности,',
        '– отсутствия обязательных подписей,',
        '– нечеткого выполнения текстового и графического материала.',
        '3. Устранение ошибок, указанных нормоконтролером, обязательно.',
    ]
    for idx, cl in enumerate(clauses):
        indent = 0.6 if cl.startswith('–') else 0
        after = 8 if idx == len(clauses) - 1 else 2
        _add_p_segments(doc, [(cl, False, False)], size_pt=13, line_spacing=1.18, after=after, indent_cm=indent)

    _add_p_segments(doc, [('ПЕРЕЧЕНЬ', True, False)], align=WD_ALIGN_PARAGRAPH.CENTER, size_pt=13, line_spacing=1.15, after=2)
    _add_p_segments(
        doc,
        [('замечаний и предложений нормоконтролера по курсовому проекту (работы), студента', False, False)],
        align=WD_ALIGN_PARAGRAPH.CENTER, size_pt=13, line_spacing=1.15, after=4,
    )
    _add_p_segments(
        doc,
        [(f'  {meta["group"]}, {meta["student_gen_short"]}  ', False, True)],
        align=WD_ALIGN_PARAGRAPH.CENTER, size_pt=13, line_spacing=1.15, after=0,
    )
    _add_p_segments(
        doc,
        [('(группа, инициалы, фамилия)', False, False)],
        align=WD_ALIGN_PARAGRAPH.CENTER, size_pt=9.5, line_spacing=1.05, after=8,
    )

    tbl = doc.add_table(rows=6, cols=4)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False
    tbl._tbl.tblPr.append(parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        '<w:top w:val="single" w:sz="6" w:space="0" w:color="000000"/>'
        '<w:left w:val="single" w:sz="6" w:space="0" w:color="000000"/>'
        '<w:bottom w:val="single" w:sz="6" w:space="0" w:color="000000"/>'
        '<w:right w:val="single" w:sz="6" w:space="0" w:color="000000"/>'
        '<w:insideH w:val="single" w:sz="6" w:space="0" w:color="000000"/>'
        '<w:insideV w:val="single" w:sz="6" w:space="0" w:color="000000"/>'
        '</w:tblBorders>'
    ))
    widths = [Cm(3.0), Cm(2.4), Cm(2.6), Cm(8.5)]
    hdrs = [
        'Обозначение\nдокумента',
        'Лист\n(страница)',
        'Условное\nобозначение',
        'Содержание замечаний и предложений',
    ]
    tbl.rows[0].height = Cm(1.4)
    tbl._tbl.tblPr.append(parse_xml(f'<w:tblLayout {nsdecls("w")} w:type="fixed"/>'))
    for c_i, txt in enumerate(hdrs):
        tbl.columns[c_i].width = widths[c_i]
        cell = tbl.rows[0].cells[c_i]
        cell.width = widths[c_i]
        cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.first_line_indent = Cm(0)
        p.paragraph_format.line_spacing = 1.05
        r = p.add_run(txt)
        set_run_font(r, size_pt=10.5, bold=False)

    for r_i in range(1, 6):
        tbl.rows[r_i].height = Cm(1.1)
        for c_i in range(4):
            c_empty = tbl.rows[r_i].cells[c_i]
            c_empty.width = widths[c_i]
            c_empty.paragraphs[0].paragraph_format.first_line_indent = Cm(0)

    # Separating paragraph is mandatory in OOXML so Word doesn't merge tbl and sig_tbl
    sp = doc.add_paragraph()
    sp.paragraph_format.first_line_indent = Cm(0)
    sp.paragraph_format.space_before = Pt(4)
    sp.paragraph_format.space_after = Pt(4)

    sig_tbl = doc.add_table(rows=2, cols=4)
    sig_tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    sig_tbl.autofit = False
    _strip_table_borders(sig_tbl)
    sig_tbl._tbl.tblPr.append(parse_xml(f'<w:tblLayout {nsdecls("w")} w:type="fixed"/>'))
    sw = [Cm(3.8), Cm(3.7), Cm(4.3), Cm(4.7)]
    norm_txt = meta['normcontrol_short'] or '___________________'
    s_rows = [
        ('Дата __________', 'Нормоконтролер', '_________________', norm_txt),
        ('', '', '(подпись)', '(фамилия, инициалы)'),
    ]
    for r_i, vals in enumerate(s_rows):
        for c_i, val in enumerate(vals):
            if r_i == 0:
                sig_tbl.columns[c_i].width = sw[c_i]
            cell = sig_tbl.rows[r_i].cells[c_i]
            cell.width = sw[c_i]
            p = cell.paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT if c_i < 2 else WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.first_line_indent = Cm(0)
            p.paragraph_format.line_spacing = 1.05
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            r = p.add_run(val)
            if r_i == 0 and c_i == 3 and meta['normcontrol_short']:
                r.underline = True
            set_run_font(r, size_pt=9.5 if r_i == 1 else 12, bold=False)


def add_toc_page(doc, toc_entries):
    doc.add_page_break()
    p_hdr = doc.add_paragraph()
    p_hdr.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_hdr.paragraph_format.first_line_indent = Cm(0)
    p_hdr.paragraph_format.line_spacing = 1.5
    p_hdr.paragraph_format.space_before = Pt(0)
    p_hdr.paragraph_format.space_after = Pt(8)
    p_hdr.paragraph_format.keep_with_next = True
    r_hdr = p_hdr.add_run('СОДЕРЖАНИЕ')
    set_run_font(r_hdr, size_pt=14, bold=True)

    # Word auto-TOC field with pre-populated fallback lines (auto-updates on F9 / Word COM)
    p0 = doc.add_paragraph()
    p0.paragraph_format.first_line_indent = Cm(0)
    p0.paragraph_format.space_after = Pt(0)
    r_beg = p0.add_run()
    r_beg._element.append(parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="begin" w:dirty="true"/>'))
    r_ins = p0.add_run()
    set_run_font(r_ins, size_pt=12)
    r_ins._element.append(parse_xml(f'<w:instrText {nsdecls("w")} xml:space="preserve"> TOC \\o "1-3" \\h \\z \\u </w:instrText>'))
    r_sep = p0.add_run()
    r_sep._element.append(parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="separate"/>'))

    for title, page_est, level in toc_entries:
        p = doc.add_paragraph()
        p.paragraph_format.first_line_indent = Cm(0)
        p.paragraph_format.left_indent = Cm(0.6 * (level - 1))
        p.paragraph_format.line_spacing = 1.15
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(1.5)
        p.paragraph_format.tab_stops.add_tab_stop(Cm(16.5), WD_ALIGN_PARAGRAPH.RIGHT)
        r = p.add_run(f'{title}\t{page_est}')
        set_run_font(r, size_pt=12.5 if level == 1 else 11.5, bold=(level == 1))

    p_end = doc.add_paragraph()
    p_end.paragraph_format.first_line_indent = Cm(0)
    r_end = p_end.add_run()
    r_end._element.append(parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="end"/>'))
