"""Transcribe the visible fictional contact-sheet rules, not evaluation predictions."""
import json
from pathlib import Path

from services.api.schemas import Requirement

scope = 'Demo Threadworks Ltd. / Production Unit A'
source = 'User-supplied contact-sheet.png: fictional buyer checklist; manually transcribed (original JSON not supplied)'
items = []
for buyer, prefix, months, attendance in [('buyer-a', 'A', 6, 20), ('buyer-b', 'B', 12, 25)]:
    specs = [
        ('FIRE', 'Fire drill record', 'fire_drill', f'Fire drill record within previous {months} calendar months; safety officer sign-off required.', {'months': months, 'signatures': ['safety_officer']}),
        ('TRAIN', 'Safety training', 'safety_training', f'Safety training within previous 12 months; at least {attendance} attendees; trainer and safety officer sign-off required.', {'months': 12, 'minimum_value': attendance, 'signatures': ['trainer', 'safety_officer']}),
        ('ELEC', 'Electrical inspection', 'electrical_inspection', 'Electrical inspection certificate must be valid on assessment date; inspector sign-off required.', {'mandatory_fields': ['event_date', 'expiry_date'], 'signatures': ['inspector']}),
        ('COMMITTEE', 'Safety committee minutes', 'worker_committee', 'Safety committee minutes within previous 90 days; management chair sign-off required.' if prefix == 'A' else 'Safety committee minutes within previous 90 days; BOTH management chair and worker representative sign-off required.', {'days': 90, 'signatures': ['management_chair'] + (['worker_representative'] if prefix == 'B' else [])}),
        ('WAGE', 'Wage summary', 'wage_register', 'Wage summary covering 2026-09, 2026-10 and 2026-11 must be available.', {'period_start': '2026-09-01', 'period_end': '2026-11-30'}),
    ]
    for code, title, kind, text, constraints in specs:
        items.append(Requirement(id=f'{prefix}-{code}-01', buyer_id=buyer, title=title, text=text,
                                 evidence_type=kind, scope=scope, source_reference=source, **constraints).model_dump(mode='json'))
# Buyer C: a third fictional checklist authored for the multi-format demonstration. Clause types
# are modelled on common social-compliance checks; every value is fictional.
source_c = 'FactoryProof demo: fictional Buyer C checklist authored for the multi-format demonstration (not a real buyer)'
for code, title, kind, text, constraints in [
    ('FIRE', 'Fire drill record', 'fire_drill', 'Fire drill record within previous 12 calendar months; safety officer sign-off required.', {'months': 12, 'signatures': ['safety_officer']}),
    ('ELEC', 'Electrical inspection', 'electrical_inspection', 'Electrical inspection certificate must be valid on assessment date; inspector sign-off required.', {'mandatory_fields': ['event_date', 'expiry_date'], 'signatures': ['inspector']}),
    ('BOILER', 'Boiler inspection certificate', 'boiler_inspection', 'Boiler inspection certificate must be valid on assessment date; inspector sign-off required.', {'mandatory_fields': ['event_date', 'expiry_date'], 'signatures': ['inspector']}),
    ('OT', 'Overtime register', 'overtime_register', 'Overtime register covering 2026-09 through 2026-11; management signature required.', {'mandatory_fields': [], 'period_start': '2026-09-01', 'period_end': '2026-11-30', 'signatures': ['management_chair']}),
    ('PPE', 'PPE distribution record', 'ppe_distribution', 'PPE distribution within previous 90 days covering at least 80 workers.', {'days': 90, 'minimum_value': 80}),
    ('FIRSTAID', 'First-aid box inspection', 'first_aid', 'First-aid box inspection within previous 30 days; safety officer sign-off required.', {'days': 30, 'signatures': ['safety_officer']}),
    ('FIRECERT', 'Fire licence', 'fire_certificate', 'Fire licence must be valid on assessment date.', {'mandatory_fields': ['event_date', 'expiry_date']}),
]:
    items.append(Requirement(id=f'C-{code}-01', buyer_id='buyer-c', title=title, text=text,
                             evidence_type=kind, scope=scope, source_reference=source_c, **constraints).model_dump(mode='json'))
Path('datasets/public-demo/requirements/requirements.json').write_text(json.dumps(items, indent=2), encoding='utf-8')
