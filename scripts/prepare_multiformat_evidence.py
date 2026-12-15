"""Write the fictional Buyer C evidence set in four non-PDF formats, byte-for-byte reproducibly.

Run from the repository root: python scripts/prepare_multiformat_evidence.py
Every record is fictional and labelled synthetic inside the file. Only the Python standard library is used.
"""

import zipfile
from pathlib import Path
from xml.sax.saxutils import escape

OUT = Path('datasets/public-demo/evidence')
SCOPE = 'Demo Threadworks Ltd. / Production Unit A'
NOTE = 'Synthetic demonstration record. Fictional factory. Not a valid certificate or audit record.'


def write(name: str, text: str) -> None:
    (OUT / name).write_bytes(text.encode('utf-8'))


write('05_boiler_inspection_certificate.md', f"""# Boiler Inspection Certificate

_{NOTE}_

| Field | Value |
|---|---|
| Factory code | DEMO-FAC-001 |
| Facility / unit | {SCOPE} |
| Boiler | Steam boiler B-2 (fictional), 2 t/h |
| Inspection date | 2026-06-15 |
| Valid until | 2027-06-14 |
| Inspector sign-off | Present - simulated electronic acknowledgement |

## Observations

- Safety valves tested and sealed.
- Pressure gauge calibration recorded.
""")

write('07_ppe_distribution_record.csv', '\r\n'.join([
    'Field,Value',
    'Record,PPE Distribution Record',
    'Factory code,DEMO-FAC-001',
    f'Facility / unit,{SCOPE}',
    'Distribution date,2026-10-06',
    'Workers issued PPE,"64 workers (masks, gloves, ear protection)"',
    f'Note,"{NOTE}"',
]) + '\r\n')

write('08_first_aid_inspection_bn.txt', '\n'.join([
    'প্রাথমিক চিকিৎসা বাক্স পরিদর্শন',
    'First-aid box inspection (Bangla record). সিনথেটিক প্রদর্শনী রেকর্ড — কাল্পনিক কারখানা।',
    'কারখানা কোড',
    'DEMO-FAC-001',
    'কারখানা / ইউনিট',
    SCOPE,
    'পরিদর্শনের তারিখ',
    '১০/১২/২০২৬',
    'নিরাপত্তা কর্মকর্তার স্বাক্ষর',
    'উপস্থিত - অনুকরণকৃত ইলেকট্রনিক স্বীকৃতি',
    'মন্তব্য',
    'সকল বাক্সে প্রয়োজনীয় সামগ্রী রয়েছে। মেয়াদোত্তীর্ণ ওষুধ পাওয়া যায়নি।',
]) + '\n')


def cell(ref: str, value: str) -> str:
    return f'<c r="{ref}" t="inlineStr"><is><t xml:space="preserve">{escape(value)}</t></is></c>'


def sheet(rows: list[list[str]]) -> str:
    body = ''.join(
        f'<row r="{r}">' + ''.join(cell(f'{"ABCDEFGH"[c]}{r}', v) for c, v in enumerate(row) if v) + '</row>'
        for r, row in enumerate(rows, start=1)
    )
    return ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            f'<sheetData>{body}</sheetData></worksheet>')


summary = [
    ['Overtime Register'],
    [NOTE],
    ['Factory code', 'DEMO-FAC-001'],
    ['Facility / unit', SCOPE],
    ['Period start', '2026-09-01'],
    ['Period end', '2026-11-30'],
    ['Management signature', 'Present - simulated electronic acknowledgement'],
]
monthly = [
    ['Month', 'Workers with overtime', 'Overtime hours (total)', 'Max weekly hours (any worker)'],
    ['2026-09', '212', '3180', '58'],
    ['2026-10', '205', '2990', '57'],
    ['2026-11', '219', '3345', '59'],
]
parts = {
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    '<Default Extension="xml" ContentType="application/xml"/>'
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
    '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
    '<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
    '</Types>',
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
    '</Relationships>',
    'xl/workbook.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'
    '<sheet name="Register" sheetId="1" r:id="rId1"/><sheet name="Monthly totals" sheetId="2" r:id="rId2"/>'
    '</sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>'
    '</Relationships>',
    'xl/worksheets/sheet1.xml': sheet(summary),
    'xl/worksheets/sheet2.xml': sheet(monthly),
}
with zipfile.ZipFile(OUT / '06_overtime_register.xlsx', 'w', zipfile.ZIP_DEFLATED) as book:
    for name, xml in parts.items():
        info = zipfile.ZipInfo(name, date_time=(2026, 12, 1, 0, 0, 0))
        info.compress_type = zipfile.ZIP_DEFLATED
        book.writestr(info, xml)
