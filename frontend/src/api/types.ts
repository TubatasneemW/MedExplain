export type User = { id: string; name: string; email: string; created_at: string };

export type DocKind = "report" | "prescription";

export interface DocBrief {
  id: string;
  kind: DocKind;
  title: string;
  filename: string;
  page_count: number;
  size_bytes: number;
  status: string;
  created_at: string;
  abnormal_count: number;
  medicine_count: number;
  finding_count: number;
}

export interface HighlightRect {
  page: number;
  rects: number[][];
  category: "abnormal" | "finding" | "term" | "normal";
  text: string;
  title: string;
  explanation: string;
  id: number;
  meta?: Record<string, unknown>;
}

export interface TestRow {
  name: string;
  raw_label?: string;
  value: number;
  unit?: string | null;
  reference?: string | null;
  status: string;
  status_label: string;
  page: number;
  measures?: string | null;
  explanation: string;
}

export interface AbnormalRow extends TestRow {}

export interface FindingRow {
  text: string;
  page: number;
  explanation: string;
  normal: boolean;
}

export interface TermRow {
  term: string;
  category: string;
  measures?: string | null;
  explanation: string;
  page: number;
}

export interface MedicineCard {
  name: string;
  drugClass: string;
  purpose: string;
  mechanism: string;
  sideEffects: string[];
  precautions: string[];
  dosage?: string | null;
  frequency?: string | null;
  duration?: string | null;
  quantity?: string | null;
  confidence: number;
  uncertain: boolean;
  raw_line: string;
}

export interface Analysis {
  kind: DocKind;
  page_dimensions?: { index: number; width: number; height: number }[];
  highlights: HighlightRect[];
  sections: {
    summary: string;
    important_findings: FindingRow[];
    abnormal_values: AbnormalRow[];
    terminology: TermRow[];
    test_results: TestRow[];
    discuss: string[];
  };
  medicines: MedicineCard[];
  chunks?: { text: string; page: number }[];
  stats: {
    tests: number;
    abnormal: number;
    normal: number;
    findings: number;
    terms: number;
    medicines: number;
    uncertain_medicines: number;
  };
  warnings: string[];
  ocr_text?: string;
}

export interface DocDetail extends DocBrief {
  analysis: Analysis;
  has_file: boolean;
  is_image: boolean;
  is_typed: boolean;
}

export interface ChatSource { page: number; text: string }
export interface ChatMsg {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources: ChatSource[];
  created_at: string;
}

export interface Stats {
  documents: number;
  reports: number;
  prescriptions: number;
  abnormal_values: number;
  medicines: number;
  chat_messages: number;
  activity: { label: string; documents: number; abnormal: number }[];
}

export interface DictEntry {
  term: string;
  type: "test" | "terminology" | "medicine";
  explanation: string;
  extra?: {
    measures?: string | null;
    unit?: string | null;
    reference?: string | null;
    drugClass?: string;
    sideEffects?: string[];
    precautions?: string[];
  } | null;
}

export interface LocalizedSummary {
  lang: string;
  translated: boolean;
  summary: string;
  important_findings: { text: string; explanation: string; page?: number | null }[];
  discuss: string[];
}

export interface CompareData {
  documents: DocBrief[];
  rows: { test: string; unit?: string | null; reference?: string | null; values: Record<string, string> }[];
  shared_abnormal: string[];
}
