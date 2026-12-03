const SECTION_DEFS = [
  ['summary', /^(professional summary|career summary|summary|profile|personal profile|objective|career objective|about me|about)$/i],
  ['education', /^(education|academic background|academic qualification|academic qualifications|academics|qualifications)$/i],
  ['experience', /^(experience|work experience|professional experience|employment history|employment|work history)$/i],
  ['skills', /^(skills|technical skills|core competencies|key skills|core skills|soft skills)$/i],
  ['certifications', /^(certifications?|certificates?|professional certifications?|licenses?)$/i],
  ['languages', /^(languages|language proficiency)$/i],
  ['hobbies', /^(hobbies|interests|hobbies\s*(?:&|and)\s*interests)$/i],
  ['references', /^references?$/i],
];

const DEGREE_RE = /\b(matric(?:ulation)?|intermediate|f\.?\s?sc|f\.?\s?a|b\.?\s?sc|b\.?\s?a|b\.?\s?com|m\.?\s?sc|m\.?\s?a|m\.?\s?com|bba|mba|phd|d\.?phil|diploma|bachelor|master|associate|o-?levels?|a-?levels?|ssc|hssc|bs|ms|b\.?ed|m\.?ed)\b/i;
const YEAR_RE = /\b(?:19|20)\d{2}\b/;
const RANGE_RE = /((?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s*)?(?:19|20)\d{2}\s*(?:-|–|—|to)\s*((?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s*)?((?:19|20)\d{2}|present|current|now)/i;
const MARKS_RE = /(?:\b(?:cgpa|gpa|marks|grade|percentage)\b\s*[:\-]?\s*[\d.]+%?|\b\d{1,2}(?:\.\d+)?\s*(?:%|cgpa|gpa))/i;
const SCHOOL_RE = /\b(university|college|school|board|institute|institution|academy)\b/i;
const BULLET_RE = /^(?:[-•·*▪‣]|\d+[.)])\s+/;
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_RE = /(?:\+?\d{1,3}[\s-]?)?(?:\(?0?\d{2,4}\)?[\s-]?)?\d{3}[\s-]?\d{4,7}/;
const CNIC_RE = /\b\d{5}-\d{7}-\d\b/;

const KNOWN_LANGUAGES = [
  'English', 'Urdu', 'Punjabi', 'Arabic', 'Pashto', 'Sindhi', 'Hindi',
  'French', 'German', 'Spanish', 'Chinese', 'Turkish', 'Persian', 'Saraiki',
];

const emptyForm = () => ({
  name: '',
  position: '',
  phone: '',
  email: '',
  address: '',
  presentAddress: '',
  permanentAddress: '',
  professionalSummary: '',
  education: [],
  experience: [],
  skills: [],
  certifications: [],
  languages: [],
  hobbies: [],
  references: [],
  otherInfo: [],
  customSection: [],
});

const cleanLine = (line) => String(line || '').replace(/\s+/g, ' ').trim();

const headerKey = (line) => {
  const cleaned = cleanLine(line).replace(/[:.\-–—]+$/g, '').trim();
  if (!cleaned || cleaned.length > 60) return null;
  for (const [key, pattern] of SECTION_DEFS) {
    if (pattern.test(cleaned)) return key;
  }
  return null;
};

const splitSections = (text) => {
  const lines = String(text || '')
    .replace(/\r/g, '')
    .split('\n')
    .map(cleanLine);

  const sections = { header: [] };
  let current = 'header';

  lines.forEach((line) => {
    if (!line) {
      sections[current].push('');
      return;
    }
    const key = headerKey(line);
    if (key) {
      current = key;
      if (!sections[current]) sections[current] = [];
      return;
    }
    if (!sections[current]) sections[current] = [];
    sections[current].push(line);
  });

  return sections;
};

const paragraphs = (lines) => {
  const blocks = [];
  let current = [];
  (lines || []).forEach((line) => {
    if (!line) {
      if (current.length) blocks.push(current);
      current = [];
      return;
    }
    current.push(line);
  });
  if (current.length) blocks.push(current);
  return blocks;
};

const labeledValue = (text, labels) => {
  const pattern = new RegExp(`(?:${labels.join('|')})\\s*[:\\-]\\s*(.+)`, 'i');
  const match = text.match(pattern);
  return match ? cleanLine(match[1]) : '';
};

const parseContact = (lines, form) => {
  const blob = lines.filter(Boolean).join('\n');
  const email = blob.match(EMAIL_RE);
  if (email) form.email = email[0];

  const phoneSource = blob.replace(EMAIL_RE, ' ');
  const phone = phoneSource.match(PHONE_RE);
  if (phone && phone[0].replace(/\D/g, '').length >= 7) {
    form.phone = cleanLine(phone[0]);
  }

  const cnic = blob.match(CNIC_RE);
  const other = [];
  const pushInfo = (label, value) => {
    const cleaned = cleanLine(value);
    if (cleaned) other.push({ label, value: cleaned });
  };
  pushInfo('CNIC', cnic ? cnic[0] : labeledValue(blob, ['cnic', 'c\\.n\\.i\\.c', 'national id']));
  pushInfo("Father's Name", labeledValue(blob, ["father'?s? name", 'father name']));
  pushInfo("Husband's Name", labeledValue(blob, ["husband'?s? name", 'husband name']));
  pushInfo('Date of Birth', labeledValue(blob, ['date of birth', 'd\\.?o\\.?b\\.?', 'dob']));
  pushInfo('Marital Status', labeledValue(blob, ['marital status']));
  pushInfo('Religion', labeledValue(blob, ['religion']));
  form.otherInfo = other.filter((item) => item.value);

  form.presentAddress = labeledValue(blob, ['present address', 'current address']);
  form.permanentAddress = labeledValue(blob, ['permanent address']);
  form.address = labeledValue(blob, ['address']) || form.presentAddress;

  const skip = (line) => {
    if (!line) return true;
    if (EMAIL_RE.test(line) || PHONE_RE.test(line) || CNIC_RE.test(line)) return true;
    if (/^(present address|permanent address|current address|address|phone|email|mobile|contact)\b/i.test(line)) return true;
    if (/^(father|husband|cnic|date of birth|dob|marital|religion)\b/i.test(line)) return true;
    return false;
  };

  const candidates = lines.filter((line) => line && !skip(line));
  if (candidates[0] && candidates[0].length <= 60) form.name = candidates[0];
  if (candidates[1] && candidates[1].length <= 80 && !DEGREE_RE.test(candidates[1])) {
    form.position = candidates[1];
  }
};

const parseEducation = (lines) => {
  const blocks = paragraphs(lines);
  const entries = [];

  const consume = (block) => {
    if (!block.length) return;
    const entry = { degree: '', board: '', year: '', marks: '', details: '' };
    const details = [];
    block.forEach((line, index) => {
      if (!entry.degree && (index === 0 || DEGREE_RE.test(line))) {
        entry.degree = line.replace(BULLET_RE, '');
        return;
      }
      if (!entry.year && (RANGE_RE.test(line) || YEAR_RE.test(line)) && line.length < 40) {
        entry.year = line.match(RANGE_RE)?.[0] || line.match(YEAR_RE)[0];
        const rest = cleanLine(line.replace(entry.year, ''));
        if (rest && SCHOOL_RE.test(rest)) entry.board = rest;
        else if (rest) details.push(rest);
        return;
      }
      if (!entry.marks && MARKS_RE.test(line) && line.length < 40) {
        entry.marks = line.match(MARKS_RE)[0];
        return;
      }
      if (!entry.board && SCHOOL_RE.test(line)) {
        entry.board = line;
        return;
      }
      details.push(line.replace(BULLET_RE, ''));
    });
    if (!entry.degree && details.length) entry.degree = details.shift();
    entry.details = details.join('\n');
    if (Object.values(entry).some((value) => value)) entries.push(entry);
  };

  if (blocks.length) blocks.forEach(consume);
  return entries;
};

const parseExperience = (lines) => {
  const blocks = paragraphs(lines);
  return blocks.map((block) => {
    const entry = { jobTitle: '', company: '', duration: '', jobDetails: '' };
    const details = [];
    block.forEach((line, index) => {
      const range = line.match(RANGE_RE);
      if (!entry.duration && range && line.length < 50) {
        entry.duration = range[0];
        const rest = cleanLine(line.replace(range[0], ''));
        if (rest && !entry.company) entry.company = rest;
        else if (rest) details.push(rest);
        return;
      }
      if (index === 0 && !BULLET_RE.test(line)) {
        entry.jobTitle = line;
        return;
      }
      if (!entry.company && !BULLET_RE.test(line) && line.length < 80) {
        entry.company = line;
        return;
      }
      details.push(line.replace(BULLET_RE, ''));
    });
    entry.jobDetails = details.join('\n');
    return entry;
  }).filter((entry) => entry.jobTitle || entry.company || entry.jobDetails);
};

const splitList = (lines) => {
  const items = [];
  lines.filter(Boolean).forEach((line) => {
    line.replace(BULLET_RE, '').split(/[,;|•·]/).forEach((part) => {
      const value = cleanLine(part);
      if (value && value.length <= 60) items.push(value);
    });
  });
  return [...new Set(items)];
};

const parseLanguages = (lines) => {
  const found = [];
  const blob = lines.join('\n');
  KNOWN_LANGUAGES.forEach((name) => {
    const match = blob.match(new RegExp(`\\b${name}\\b(?:\\s*[-:(]\\s*([^\\n,;]+))?`, 'i'));
    if (match) {
      found.push({ name, level: cleanLine(match[1] || '') });
    }
  });
  if (found.length) return found;
  return splitList(lines).map((name) => ({ name, level: '' }));
};

export function parseCvText(rawText) {
  const form = emptyForm();
  const sections = splitSections(rawText);
  parseContact(sections.header || [], form);

  form.professionalSummary = (sections.summary || []).filter(Boolean).join('\n');
  form.education = parseEducation(sections.education || []);
  form.experience = parseExperience(sections.experience || []);
  form.skills = splitList(sections.skills || []);
  form.certifications = splitList(sections.certifications || []);
  form.languages = parseLanguages(sections.languages || []);
  form.hobbies = splitList(sections.hobbies || []);
  const referenceText = (sections.references || []).filter(Boolean).join('\n');
  form.references = referenceText ? [referenceText] : [];

  const known = new Set(['header', 'summary', 'education', 'experience', 'skills', 'certifications', 'languages', 'hobbies', 'references']);
  Object.keys(sections).forEach((key) => {
    if (known.has(key)) return;
    const details = (sections[key] || []).filter(Boolean);
    if (!details.length) return;
    form.customSection.push({
      heading: key.replace(/^\w/, (letter) => letter.toUpperCase()),
      subHeading: '',
      details,
    });
  });

  if (!form.address) form.address = form.presentAddress;
  return form;
}

const extractPdfText = async (file) => {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;
  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjs.getDocument({ data }).promise;
  const pages = [];

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    const rows = [];
    content.items.forEach((item) => {
      if (!item.str || !String(item.str).trim()) return;
      const y = Math.round(item.transform[5]);
      const x = item.transform[4];
      let row = rows.find((entry) => Math.abs(entry.y - y) < 3);
      if (!row) {
        row = { y, parts: [] };
        rows.push(row);
      }
      row.parts.push({ x, str: item.str });
    });
    rows.sort((a, b) => b.y - a.y);
    const lines = rows.map((row) => row.parts
      .sort((a, b) => a.x - b.x)
      .map((part) => part.str)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()).filter(Boolean);
    pages.push(lines.join('\n'));
  }

  return pages.join('\n');
};

const readZipEntry = async (bytes, wantedName) => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 0;

  while (offset + 30 < bytes.length) {
    if (view.getUint32(offset, true) !== 0x04034b50) break;
    const flags = view.getUint16(offset + 6, true);
    const method = view.getUint16(offset + 8, true);
    let compressedSize = view.getUint32(offset + 18, true);
    const nameLength = view.getUint16(offset + 26, true);
    const extraLength = view.getUint16(offset + 28, true);
    const nameStart = offset + 30;
    const name = new TextDecoder().decode(bytes.subarray(nameStart, nameStart + nameLength));
    const dataStart = nameStart + nameLength + extraLength;
    if (flags & 0x8 && compressedSize === 0) break;
    const dataEnd = dataStart + compressedSize;
    if (name === wantedName) {
      const compressed = bytes.subarray(dataStart, dataEnd);
      if (method === 0) return compressed;
      if (method === 8 && typeof DecompressionStream !== 'undefined') {
        const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        return new Uint8Array(await new Response(stream).arrayBuffer());
      }
      throw new Error('This Word file uses a compression method the browser cannot read. Save it as PDF and try again.');
    }
    offset = dataEnd;
  }
  return null;
};

const extractDocxText = async (file) => {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const xmlBytes = await readZipEntry(bytes, 'word/document.xml');
  if (!xmlBytes) {
    throw new Error('Could not read that Word file. Save it as .docx or PDF and try again.');
  }
  const xml = new TextDecoder().decode(xmlBytes);
  return xml
    .replace(/<w:tab\/>/g, '\t')
    .replace(/<w:br\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
};

export async function extractCvText(file) {
  const name = file?.name || '';
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(name);
  const isDocx = file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || /\.docx$/i.test(name);
  const isOldDoc = /\.doc$/i.test(name) && !isDocx;

  if (isOldDoc) {
    throw new Error('Older .doc Word files cannot be read. Save the CV as .docx or PDF and try again.');
  }
  if (!isPdf && !isDocx) {
    throw new Error('Please choose a PDF or Word (.docx) file.');
  }

  const text = isPdf ? await extractPdfText(file) : await extractDocxText(file);
  if (!cleanLine(text)) {
    throw new Error('No text was found in that file. If it is a scanned CV, run it through Document Scanner first.');
  }
  return text;
}

export async function importCvFromFile(file) {
  const text = await extractCvText(file);
  return parseCvText(text);
}
