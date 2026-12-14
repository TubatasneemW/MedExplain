"""Generate sample report + prescription PDFs for testing (dev only)."""
from pathlib import Path

from fpdf import FPDF

OUT = Path(__file__).resolve().parent.parent / "samples"
OUT.mkdir(parents=True, exist_ok=True)


class Doc(FPDF):
    def __init__(self, title, subtitle):
        super().__init__()
        self.title, self.subtitle = title, subtitle

    def head(self):
        self.set_font("helvetica", "B", 16)
        self.cell(0, 8, self.title, new_x="LMARGIN", new_y="NEXT")
        self.set_font("helvetica", "", 9)
        self.cell(0, 5, self.subtitle, new_x="LMARGIN", new_y="NEXT")
        self.ln(4)


def build_report():
    pdf = Doc("SUNRISE DIAGNOSTIC CENTRE", "Complete Blood Count, Lipid, Thyroid & Urine Profile  |  Patient: Anita Verma, 34 F")
    pdf.add_page()
    pdf.head()
    rows = [
        ("Hemoglobin", "10.8", "g/dL", "13.0 - 17.0", "Low"),
        ("Hematocrit (PCV)", "35.1", "%", "40 - 50", "Low"),
        ("RBC Count", "4.1", "million/uL", "4.5 - 5.5", ""),
        ("Total Leukocyte Count (TLC)", "11800", "/uL", "4000 - 11000", "High"),
        ("Platelet Count", "265000", "/uL", "150000 - 410000", ""),
        ("MCV", "74.2", "fL", "83 - 101", "Low"),
        ("MCH", "24.9", "pg", "27 - 32", "Low"),
        ("Neutrophils", "72", "%", "40 - 75", ""),
        ("Lymphocytes", "24", "%", "20 - 45", ""),
        ("Eosinophils", "2", "%", "1 - 6", ""),
        ("Monocytes", "4", "%", "2 - 10", ""),
        ("ESR", "38", "mm/hr", "0 - 20", "High"),
    ]
    pdf.set_font("helvetica", "B", 10)
    pdf.cell(78, 6, "Investigation", border=1)
    pdf.cell(30, 6, "Value", border=1)
    pdf.cell(20, 6, "Unit", border=1)
    pdf.cell(34, 6, "Reference", border=1)
    pdf.cell(24, 6, "Flag", border=1, new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("helvetica", "", 10)
    for name, val, unit, ref, flag in rows:
        pdf.cell(78, 6, name, border=1)
        pdf.cell(30, 6, val, border=1)
        pdf.cell(20, 6, unit, border=1)
        pdf.cell(34, 6, ref, border=1)
        pdf.cell(24, 6, flag, border=1, new_x="LMARGIN", new_y="NEXT")
    pdf.ln(6)
    pdf.set_font("helvetica", "B", 11)
    pdf.cell(0, 7, "Metabolic & Lipid Panel", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("helvetica", "", 10)
    rows2 = [
        ("Fasting Blood Sugar", "112", "mg/dL", "70 - 100", "High"),
        ("HbA1c (Glycated Hemoglobin)", "5.9", "%", "4.0 - 5.6", "High"),
        ("Serum Creatinine", "0.9", "mg/dL", "0.7 - 1.3", ""),
        ("Blood Urea", "28", "mg/dL", "15 - 45", ""),
        ("Serum Uric Acid", "6.4", "mg/dL", "3.5 - 7.2", ""),
        ("Total Cholesterol", "224", "mg/dL", "< 200", "High"),
        ("LDL Cholesterol", "148", "mg/dL", "< 100", "High"),
        ("HDL Cholesterol", "38", "mg/dL", "> 40", "Low"),
        ("Triglycerides", "189", "mg/dL", "< 150", "High"),
        ("Serum TSH", "6.8", "uIU/mL", "0.4 - 4.0", "High"),
        ("Serum Ferritin", "9", "ng/mL", "30 - 400", "Low"),
        ("Vitamin B12", "410", "pg/mL", "200 - 900", ""),
    ]
    pdf.set_font("helvetica", "B", 10)
    pdf.cell(78, 6, "Investigation", border=1)
    pdf.cell(30, 6, "Value", border=1)
    pdf.cell(20, 6, "Unit", border=1)
    pdf.cell(34, 6, "Reference", border=1)
    pdf.cell(24, 6, "Flag", border=1, new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("helvetica", "", 10)
    for name, val, unit, ref, flag in rows2:
        pdf.cell(78, 6, name, border=1)
        pdf.cell(30, 6, val, border=1)
        pdf.cell(20, 6, unit, border=1)
        pdf.cell(34, 6, ref, border=1)
        pdf.cell(24, 6, flag, border=1, new_x="LMARGIN", new_y="NEXT")
    pdf.add_page()
    pdf.set_font("helvetica", "B", 12)
    pdf.cell(0, 7, "Urine Routine Examination", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("helvetica", "", 10)
    rows3 = [
        ("Pus Cells", "2 - 4", "/hpf", "0 - 4", ""),
        ("Epithelial Cells", "1 - 2", "/hpf", "0 - 5", ""),
        ("Red Blood Cells in Urine", "Nil", "/hpf", "0 - 2", ""),
        ("Urine Protein", "Nil", "", "Nil", ""),
        ("Specific Gravity", "1.018", "", "1.005 - 1.030", ""),
        ("Urine pH", "6.0", "", "4.6 - 8.0", ""),
    ]
    for name, val, unit, ref, flag in rows3:
        pdf.cell(78, 6, name, border=1)
        pdf.cell(30, 6, val, border=1)
        pdf.cell(20, 6, unit, border=1)
        pdf.cell(34, 6, ref, border=1)
        pdf.cell(24, 6, flag, border=1, new_x="LMARGIN", new_y="NEXT")
    pdf.ln(8)
    pdf.set_font("helvetica", "B", 11)
    pdf.cell(0, 7, "Impression", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("helvetica", "", 10)
    pdf.multi_cell(0, 5.5, "Findings suggest microcytic hypochromic anemia, likely iron deficiency. Mild leukocytosis with raised ESR indicates low-grade inflammation. Dyslipidemia and borderline fasting hyperglycemia noted. Thyroid profile shows mildly elevated TSH warranting correlation with free T4.")
    pdf.ln(4)
    pdf.set_font("helvetica", "B", 11)
    pdf.cell(0, 7, "Advice", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("helvetica", "", 10)
    pdf.multi_cell(0, 5.5, "Iron studies and peripheral smear advised. Repeat lipid profile after 8 weeks. Dietary counseling recommended. Patient advised to follow up with physician for thyroid correlation.")
    (OUT / "sample_report.pdf").write_bytes(pdf.output())


def build_prescription():
    pdf = Doc("CITY CARE CLINIC - Dr. R. Menon, MD", "Prescription  |  Patient: Anita Verma  |  Date: 12 Dec 2026")
    pdf.add_page()
    pdf.head()
    pdf.set_font("helvetica", "B", 11)
    pdf.cell(0, 7, "Rx", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("helvetica", "", 11)
    lines = [
        "Tab Pantoprazole 40 mg  OD  before breakfast  x 14 days",
        "Tab Paracetamol 500 mg  SOS  for fever",
        "Cap Iron + Folic Acid (Orofer-XT)  1-0-1  after food  x 30 days",
        "Tab Levocetirizine 5 mg  HS  x 5 days",
        "Tab Atorvastatin 10 mg  OD  at bedtime  x 30 days",
        "Syp Domperidone 10 ml  TDS  x 3 days",
        "Advice: plenty of fluids, rest, review after 2 weeks with reports.",
        "Follow up: 26 Dec 2026",
    ]
    for ln in lines:
        pdf.multi_cell(0, 7, ln)
        pdf.ln(1)
    (OUT / "sample_prescription.pdf").write_bytes(pdf.output())


if __name__ == "__main__":
    build_report()
    build_prescription()
    print("samples written to", OUT)
