"""GOST-compliant DOCX generator utilities for TutorMath CRM coursework."""
from pathlib import Path
from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Cm, Pt, RGBColor

FIG_DIR = Path(__file__).resolve().parent.parent / 'docs' / 'coursework_figures'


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


def configure_document():
    doc = Document()
    sec = doc.sections[0]
    sec.page_width = Cm(21.0)
    sec.page_height = Cm(29.7)
    sec.left_margin = Cm(3.0)
    sec.right_margin = Cm(1.5)
    sec.top_margin = Cm(2.0)
    sec.bottom_margin = Cm(2.0)
    sec.different_first_page_header_footer = True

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
    r = p.add_run(text)
    set_run_font(r, size_pt=14, bold=bold)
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


def add_formula(doc, expr, number_label):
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
    p0.paragraph_format.space_before = Pt(4)
    p0.paragraph_format.space_after = Pt(4)
    r0 = p0.add_run(expr)
    set_run_font(r0, size_pt=14, italic=True)

    p1 = c1.paragraphs[0]
    p1.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    p1.paragraph_format.space_before = Pt(4)
    p1.paragraph_format.space_after = Pt(4)
    r1 = p1.add_run(f'({number_label})')
    set_run_font(r1, size_pt=14)


def add_figure(doc, filename, caption, width_cm=15.8):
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
    r_cap = p_cap.add_run(caption)
    set_run_font(r_cap, size_pt=13, bold=False)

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
        r = p.add_run(text)
        set_run_font(r, size_pt=font_size, bold=True)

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
            r = p.add_run(str(text))
            set_run_font(r, size_pt=font_size, bold=False)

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


def add_title_page(doc):
    def centered(text, size=14, bold=False, after=0):
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.first_line_indent = Cm(0)
        p.paragraph_format.line_spacing = 1.2
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(after)
        r = p.add_run(text)
        set_run_font(r, size_pt=size, bold=bold)
        return p

    centered('МИНИСТЕРСТВО НАУКИ И ВЫСШЕГО ОБРАЗОВАНИЯ', bold=True)
    centered('РОССИЙСКОЙ ФЕДЕРАЦИИ', bold=True, after=6)
    centered('[ПОЛНОЕ НАИМЕНОВАНИЕ УЧЕБНОГО ЗАВЕДЕНИЯ]')
    centered('[ФАКУЛЬТЕТ / ИНСТИТУТ]')
    centered('[КАФЕДРА]', after=48)

    centered('КУРСОВАЯ РАБОТА', size=16, bold=True, after=8)
    centered('по дисциплине «Разработка программных интерфейсов»', after=8)
    centered('на тему:', after=6)
    centered('«Разработка fullstack веб-приложения для управления деятельностью', size=14, bold=True, after=0)
    centered('частного репетитора и взаимодействия с учениками с элементами', size=14, bold=True, after=0)
    centered('математического моделирования («TutorMath CRM»)»', size=14, bold=True, after=48)

    # Right-aligned signature block via borderless 2-col table
    tbl = doc.add_table(rows=1, cols=2)
    tbl.autofit = False
    tbl._tbl.tblPr.append(parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        '<w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/>'
        '<w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/>'
        '</w:tblBorders>'
    ))
    c_left, c_right = tbl.rows[0].cells
    c_left.width = Cm(8.5)
    c_right.width = Cm(8.0)

    def add_sig_line(text, first=False, after=0):
        p = c_right.paragraphs[0] if first else c_right.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.LEFT
        p.paragraph_format.first_line_indent = Cm(0)
        p.paragraph_format.line_spacing = 1.25
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(after)
        r = p.add_run(text)
        set_run_font(r, size_pt=14, bold=False)

    add_sig_line('Выполнил:', first=True)
    add_sig_line('студент группы [ГРУППА]')
    add_sig_line('[ФАМИЛИЯ ИМЯ ОТЧЕСТВО]', after=10)
    add_sig_line('Руководитель:')
    add_sig_line('[УЧЕНАЯ СТЕПЕНЬ, ЗВАНИЕ]')
    add_sig_line('[ФАМИЛИЯ ИМЯ ОТЧЕСТВО]')

    for _ in range(7):
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(6)

    centered('[ГОРОД] — 2026', size=14, bold=False, after=0)


def add_toc_page(doc, toc_entries):
    add_major_heading(doc, 'СОДЕРЖАНИЕ', page_break=True)

    # Word auto-TOC field with pre-populated fallback lines (auto-updates on F9 in MS Word)
    p0 = doc.add_paragraph()
    p0.paragraph_format.first_line_indent = Cm(0)
    p0.paragraph_format.space_after = Pt(2)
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
        p.paragraph_format.line_spacing = 1.25
        p.paragraph_format.space_before = Pt(1)
        p.paragraph_format.space_after = Pt(2)
        p.paragraph_format.tab_stops.add_tab_stop(Cm(16.5), WD_ALIGN_PARAGRAPH.RIGHT)
        r = p.add_run(f'{title}\t{page_est}')
        set_run_font(r, size_pt=13 if level == 1 else 12, bold=(level == 1))

    p_end = doc.add_paragraph()
    p_end.paragraph_format.first_line_indent = Cm(0)
    r_end = p_end.add_run()
    r_end._element.append(parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="end"/>'))

    p_hint = doc.add_paragraph()
    p_hint.paragraph_format.first_line_indent = Cm(0)
    p_hint.paragraph_format.space_before = Pt(8)
    r_h = p_hint.add_run(
        '(Примечание: при открытии документа в Microsoft Word нажмите правую кнопку мыши '
        'на «Содержании» → «Обновить поле» → «Обновить целиком», чтобы автоматически проставить '
        'точные номера страниц для вашего принтера и шрифтов.)'
    )
    set_run_font(r_h, size_pt=10, italic=True, color_hex='666666')
