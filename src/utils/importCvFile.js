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
const MARKS_RE = /(?:\b(?:cgpa|gpa|marks|grade|percentage)\b\s*[:-]?\s*[\d.]+%?|\b\d{1,2}(?:\.\d+)?\s*(?:%|cgpa|gpa))/i;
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

const parseCertifications = (lines) => {
  const blocks = paragraphs(lines);
  if (!blocks.length) {
    return splitList(lines).map((heading) => ({ heading, details: '' }));
  }

  return blocks.map((block) => {
    const entry = { heading: '', details: '' };
    const details = [];
    block.forEach((line, index) => {
      const cleaned = line.replace(BULLET_RE, '');
      if (index === 0 && !BULLET_RE.test(line)) {
        entry.heading = cleaned;
        return;
      }
      if (!entry.heading) {
        entry.heading = cleaned;
        return;
      }
      details.push(cleaned);
    });
    entry.details = details.join('\n');
    return entry;
  }).filter((entry) => entry.heading || entry.details);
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
  form.certifications = parseCertifications(sections.certifications || []);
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

const extractPdfContent = async (file) => {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;
  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjs.getDocument({ data }).promise;
  const pages = [];
  let firstPage = null;

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    if (pageNumber === 1) firstPage = page;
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

  let profileImage = null;
  if (firstPage) {
    try {
      profileImage = await Promise.race([
        profileFromPdfPage(firstPage, pdfjs),
        new Promise((resolve) => setTimeout(() => resolve(null), 8000)),
      ]);
    } catch (err) {
      console.warn('CV import could not read a profile picture from the PDF.', err);
    }
  }

  return { text: pages.join('\n'), profileImage };
};

const EMU_PER_INCH = 914400;

const findEocd = (bytes) => {
  const min = Math.max(0, bytes.length - 22 - 65535);
  for (let i = bytes.length - 22; i >= min; i -= 1) {
    if (bytes[i] !== 0x50 || bytes[i + 1] !== 0x4b || bytes[i + 2] !== 0x05 || bytes[i + 3] !== 0x06) continue;
    const commentLength = bytes[i + 20] | (bytes[i + 21] << 8);
    if (i + 22 + commentLength === bytes.length) return i;
  }
  return -1;
};

const inflateRaw = async (compressed) => {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This Word file uses a compression method the browser cannot read. Save it as PDF and try again.');
  }
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
};

const unzip = async (bytes) => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocd = findEocd(bytes);
  if (eocd < 0) {
    throw new Error('Could not read that Word file. Save it as .docx or PDF and try again.');
  }
  const count = view.getUint16(eocd + 10, true);
  const cdOffset = view.getUint32(eocd + 16, true);
  if (count === 0xffff || cdOffset === 0xffffffff) {
    throw new Error('Could not read that Word file. Save it as .docx or PDF and try again.');
  }

  const entries = new Map();
  let offset = cdOffset;
  for (let index = 0; index < count && offset + 46 <= bytes.length; index += 1) {
    if (view.getUint32(offset, true) !== 0x02014b50) break;
    const flags = view.getUint16(offset + 8, true);
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const nameStart = offset + 46;
    const name = new TextDecoder()
      .decode(bytes.subarray(nameStart, nameStart + nameLength))
      .replace(/\\/g, '/')
      .replace(/^\/+/, '');
    offset = nameStart + nameLength + extraLength + commentLength;
    if (!name || name.endsWith('/') || (flags & 0x1)) continue;
    if (localOffset + 30 > bytes.length || view.getUint32(localOffset, true) !== 0x04034b50) continue;
    const localNameLen = view.getUint16(localOffset + 26, true);
    const localExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (compressedSize === 0xffffffff || dataEnd > bytes.length) continue;
    try {
      const compressed = bytes.subarray(dataStart, dataEnd);
      const data = method === 0 ? compressed : method === 8 ? await inflateRaw(compressed) : null;
      if (data) entries.set(name, data);
    } catch (err) {
      if (err && /compression method/i.test(err.message || '')) throw err;
    }
  }
  return entries;
};

const getEntry = (entries, name) => {
  if (!name) return null;
  if (entries.has(name)) return entries.get(name);
  const wanted = name.toLowerCase();
  for (const [key, value] of entries) {
    if (key.toLowerCase() === wanted) return value;
  }
  return null;
};

const decodeXml = (bytes) => new TextDecoder().decode(bytes);

const xmlToText = (xml) => String(xml || '')
  .replace(/<w:tab\/>/g, '\t')
  .replace(/<w:br\/>/g, '\n')
  .replace(/<\/w:p>/g, '\n')
  .replace(/<[^>]+>/g, '')
  .replace(/&amp;/g, '&')
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'");

const decodeXmlAttr = (value) => String(value || '')
  .replace(/&amp;/g, '&')
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'");

const resolveZipPath = (baseDir, target) => {
  let clean = decodeXmlAttr(target).replace(/\\/g, '/');
  try { clean = decodeURIComponent(clean); } catch { /* keep the raw target */ }
  if (clean.startsWith('/')) return clean.replace(/^\/+/, '');
  const parts = String(baseDir || '').split('/').filter(Boolean);
  clean.split('/').forEach((part) => {
    if (!part || part === '.') return;
    if (part === '..') parts.pop();
    else parts.push(part);
  });
  return parts.join('/');
};

const lookupMedia = (entries, baseDir, target) => {
  const relative = resolveZipPath(baseDir, target);
  const direct = decodeXmlAttr(target).replace(/\\/g, '/').replace(/^\/+/, '');
  const found = getEntry(entries, relative) || getEntry(entries, direct) || getEntry(entries, `word/${direct}`);
  if (found) return found;
  const fileName = direct.split('/').pop();
  if (!fileName) return null;
  const suffix = `/${fileName.toLowerCase()}`;
  for (const [key, value] of entries) {
    const lower = key.toLowerCase();
    if (lower === fileName.toLowerCase() || lower.endsWith(suffix)) return value;
  }
  return null;
};

const lengthToEmu = (value, unit) => {
  const amount = parseFloat(value);
  if (!Number.isFinite(amount)) return 0;
  if (unit === 'in') return amount * EMU_PER_INCH;
  if (unit === 'cm') return amount * 360000;
  if (unit === 'mm') return amount * 36000;
  if (unit === 'pt') return amount * 12700;
  if (unit === 'px') return amount * 9525;
  return 0;
};

const cssLengthToEmu = (style, prop) => {
  const match = String(style || '').match(new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([\\d.]+)\\s*(in|cm|mm|pt|px)`, 'i'));
  return match ? lengthToEmu(match[1], match[2].toLowerCase()) : 0;
};

const imageRefs = (xml) => {
  const refs = [];
  const seen = new Set();
  const push = (id, cx, cy, label) => {
    if (!id || seen.has(id)) return;
    seen.add(id);
    refs.push({ id, cx: cx || 0, cy: cy || 0, label: label || '' });
  };

  String(xml || '').split(/<(?:w:drawing|w:pict)\b/).slice(1).forEach((chunk) => {
    const end = chunk.search(/<\/(?:w:drawing|w:pict)>/);
    const body = end === -1 ? chunk.slice(0, 12000) : chunk.slice(0, end);
    const id = body.match(/(?:embed|id|relid)="(rId\d+)"/);
    if (!id) return;
    let cx = 0;
    let cy = 0;
    const extent = body.match(/<wp:extent\b([^>]*?)\/?>/);
    if (extent) {
      cx = Number(extent[1].match(/\bcx="(\d+)"/)?.[1] || 0);
      cy = Number(extent[1].match(/\bcy="(\d+)"/)?.[1] || 0);
    }
    if (!cx || !cy) {
      const style = body.match(/\bstyle="([^"]*)"/);
      if (style) {
        cx = cssLengthToEmu(style[1], 'width');
        cy = cssLengthToEmu(style[1], 'height');
      }
    }
    const docPr = body.match(/<wp:docPr\b([^>]*?)\/?>/);
    const label = docPr ? (docPr[1].match(/\bname="([^"]*)"/)?.[1] || '') : '';
    push(id[1], cx, cy, decodeXmlAttr(label));
  });

  const tagRe = /<(?:a:blip|v:imagedata)\b([^>]*)\/?>/g;
  let tag = tagRe.exec(xml);
  while (tag) {
    const id = tag[1].match(/(?:embed|id|relid)="(rId\d+)"/);
    if (id) push(id[1], 0, 0, '');
    tag = tagRe.exec(xml);
  }
  return refs;
};

const parseRels = (xml) => {
  const map = new Map();
  const re = /<Relationship\b([^>]*)\/?>/g;
  let match = re.exec(xml);
  while (match) {
    const attrs = match[1];
    const id = attrs.match(/\bId="([^"]+)"/)?.[1];
    const target = attrs.match(/\bTarget="([^"]+)"/)?.[1];
    const mode = attrs.match(/\bTargetMode="([^"]+)"/)?.[1];
    const type = attrs.match(/\bType="([^"]+)"/)?.[1] || '';
    if (id && target && mode !== 'External' && (/image/i.test(type) || /\.(jpe?g|png|gif|webp|bmp|jfif)$/i.test(target))) {
      map.set(id, target);
    }
    match = re.exec(xml);
  }
  return map;
};

const relsPathFor = (part) => {
  const slash = part.lastIndexOf('/');
  return `${part.slice(0, slash)}/_rels/${part.slice(slash + 1)}.rels`;
};

const jpegSize = (bytes) => {
  let i = 2;
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) {
      i += 1;
      continue;
    }
    const marker = bytes[i + 1];
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      const height = (bytes[i + 5] << 8) | bytes[i + 6];
      const width = (bytes[i + 7] << 8) | bytes[i + 8];
      return width && height ? { width, height } : null;
    }
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    const len = (bytes[i + 2] << 8) | bytes[i + 3];
    if (len < 2) break;
    i += 2 + len;
  }
  return null;
};

const pngSize = (bytes) => {
  if (bytes.length < 24 || bytes[0] !== 0x89) return null;
  const width = ((bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19]) >>> 0;
  const height = ((bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23]) >>> 0;
  return width && height ? { width, height } : null;
};

const sniffImage = (bytes) => {
  if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50) return 'png';
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8) return 'jpeg';
  if (bytes.length > 6 && bytes[0] === 0x47 && bytes[1] === 0x49) return 'gif';
  if (bytes.length > 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[8] === 0x57) return 'webp';
  if (bytes.length > 10 && bytes[0] === 0x42 && bytes[1] === 0x4d) return 'bmp';
  return '';
};

const imageSize = (bytes, kind) => {
  if (kind === 'jpeg') return jpegSize(bytes);
  if (kind === 'png') return pngSize(bytes);
  if (kind === 'gif' && bytes.length >= 10) {
    return { width: bytes[6] | (bytes[7] << 8), height: bytes[8] | (bytes[9] << 8) };
  }
  if (kind === 'bmp' && bytes.length >= 26) {
    const width = (bytes[18] | (bytes[19] << 8) | (bytes[20] << 16) | (bytes[21] << 24)) >>> 0;
    const rawHeight = bytes[22] | (bytes[23] << 8) | (bytes[24] << 16) | (bytes[25] << 24);
    return { width, height: Math.abs(rawHeight | 0) };
  }
  return null;
};

const MIME = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
};

const describeImage = (bytes, path) => {
  if (!bytes || bytes.length < 32 || bytes.length > 15 * 1024 * 1024) return null;
  const kind = sniffImage(bytes);
  if (!kind || !MIME[kind]) return null;
  const size = imageSize(bytes, kind) || { width: 0, height: 0 };
  return {
    bytes,
    mime: MIME[kind],
    ext: kind === 'jpeg' ? 'jpg' : kind,
    width: size.width || 0,
    height: size.height || 0,
    byteLength: bytes.length,
  };
};

const scoreProfile = (candidate) => {
  const { width, height, byteLength, ext, cx, cy, index, label } = candidate;
  if (byteLength < 1800) return null;
  const pixelRatio = width > 0 && height > 0 ? width / height : 0;
  if (width && height && Math.min(width, height) < 60) return null;
  if (pixelRatio && (pixelRatio > 2.8 || pixelRatio < 0.32)) return null;
  if (
    candidate.rejectPageSized
    && width
    && height
    && Math.max(width, height) > 2000
    && Math.min(width, height) > 1400
  ) {
    return null;
  }

  let goodDisplay = false;
  if (cx > 0 && cy > 0) {
    const shortIn = Math.min(cx, cy) / EMU_PER_INCH;
    const longIn = Math.max(cx, cy) / EMU_PER_INCH;
    const ratio = cx / cy;
    if (shortIn < 0.42 && longIn < 1.2) return null;
    if (longIn > 3.6 || ratio > 2.1 || ratio < 0.4) return null;
    if (shortIn >= 0.55 && shortIn <= 2.8) goodDisplay = true;
  } else if ((!width || !height) && byteLength < 10000) {
    return null;
  }

  let score = 70 + Math.max(0, 36 - index * 8);
  if (goodDisplay) score += 80;
  const shape = cx > 0 && cy > 0 ? cx / cy : pixelRatio;
  if (shape >= 0.65 && shape <= 1.4) score += 45;
  else if (shape >= 0.45 && shape <= 1.85) score += 18;
  if (ext === 'jpg' || ext === 'jpeg') score += 12;
  if (label && /logo|icon|banner|watermark|signature|qr\s?code/i.test(label)) score -= 50;
  if (label && /photo|picture|profile|portrait|passport|headshot|head shot/i.test(label)) score += 20;
  if (width && height) score += Math.min(60, Math.sqrt(width * height) / 20);
  return score;
};

const selectProfile = (candidates) => {
  const ranked = candidates
    .map((candidate) => ({ candidate, score: scoreProfile(candidate) }))
    .filter((item) => item.score != null)
    .sort((a, b) => b.score - a.score || a.candidate.index - b.candidate.index);
  return ranked[0]?.candidate || null;
};

const bytesToDataUrl = (bytes, mime) => {
  const chunk = 8192;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + chunk, bytes.length)));
  }
  return `data:${mime};base64,${btoa(binary)}`;
};

const storedProfileImage = (bytes, mime) => {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve({ data: bytesToDataUrl(bytes, mime) });
  }
  return new Promise((resolve) => {
    const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
    const img = new Image();
    const finish = (dataUrl) => {
      URL.revokeObjectURL(url);
      resolve(dataUrl ? { data: dataUrl } : null);
    };
    img.onload = () => {
      try {
        const maxEdge = 1000;
        const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
        const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        finish(canvas.toDataURL('image/jpeg', 0.9));
      } catch {
        finish(bytesToDataUrl(bytes, mime));
      }
    };
    img.onerror = () => finish(bytesToDataUrl(bytes, mime));
    img.src = url;
  });
};

const partRank = (name) => {
  if (/^word\/header\d*\.xml$/i.test(name)) return 0;
  if (/^word\/document\.xml$/i.test(name)) return 1;
  if (/^word\/footer\d*\.xml$/i.test(name)) return 3;
  return 2;
};

const collectDocxImages = (entries) => {
  const parts = [...entries.keys()]
    .filter((name) => /^word\/(?:document|header\d*|footer\d*)\.xml$/i.test(name))
    .sort((a, b) => partRank(a) - partRank(b) || a.localeCompare(b));
  const seen = new Set();
  const candidates = [];

  parts.forEach((part) => {
    const xmlBytes = getEntry(entries, part);
    if (!xmlBytes) return;
    const xml = decodeXml(xmlBytes);
    const relsBytes = getEntry(entries, relsPathFor(part));
    const rels = relsBytes ? parseRels(decodeXml(relsBytes)) : new Map();
    const baseDir = part.slice(0, part.lastIndexOf('/'));
    imageRefs(xml).forEach((ref) => {
      const target = rels.get(ref.id);
      if (!target || seen.has(`${part}:${target}`)) return;
      const bytes = lookupMedia(entries, baseDir, target);
      if (!bytes) return;
      seen.add(`${part}:${target}`);
      const info = describeImage(bytes, target);
      if (!info) return;
      candidates.push({
        ...info,
        cx: ref.cx,
        cy: ref.cy,
        label: ref.label,
        index: candidates.length,
      });
    });
  });

  if (!candidates.length) {
    [...entries.keys()]
      .filter((name) => /^word\/media\/.+\.(jpe?g|png|gif|webp|bmp|jfif)$/i.test(name))
      .sort()
      .forEach((name) => {
        const info = describeImage(getEntry(entries, name), name);
        if (!info) return;
        candidates.push({ ...info, cx: 0, cy: 0, label: '', index: candidates.length });
      });
  }
  return candidates;
};

const profileFromDocxEntries = async (entries) => {
  const picked = selectProfile(collectDocxImages(entries));
  if (!picked?.bytes) return null;
  return storedProfileImage(picked.bytes, picked.mime);
};

const readPdfObject = (page, name) => {
  if (page.objs?.has?.(name)) return page.objs.get(name);
  if (page.commonObjs?.has?.(name)) return page.commonObjs.get(name);
  return null;
};

const canvasFromPdfImage = (img) => {
  if (typeof document === 'undefined' || !img?.width || !img?.height || img.kind === 1) return null;
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  if (img.bitmap) {
    ctx.drawImage(img.bitmap, 0, 0, img.width, img.height);
    return canvas;
  }
  if (!img.data) return null;
  const pixels = img.width * img.height;
  const src = img.data;
  if (src[0] === 0xff && src[1] === 0xd8) return null;
  const imageData = ctx.createImageData(img.width, img.height);
  const dst = imageData.data;
  if (img.kind === 3 || src.length >= pixels * 4) {
    dst.set(src.subarray ? src.subarray(0, pixels * 4) : src);
  } else if (img.kind === 2 || src.length >= pixels * 3) {
    for (let i = 0, j = 0; i < pixels * 3; i += 3, j += 4) {
      dst[j] = src[i];
      dst[j + 1] = src[i + 1];
      dst[j + 2] = src[i + 2];
      dst[j + 3] = 255;
    }
  } else if (src.length >= pixels) {
    for (let i = 0, j = 0; i < pixels; i += 1, j += 4) {
      dst[j] = dst[j + 1] = dst[j + 2] = src[i];
      dst[j + 3] = 255;
    }
  } else {
    return null;
  }
  ctx.putImageData(imageData, 0, 0);
  return canvas;
};

const profileFromPdfPage = async (page, pdfjs) => {
  const paint = pdfjs?.OPS?.paintImageXObject;
  const inline = pdfjs?.OPS?.paintInlineImageXObject;
  if (paint == null && inline == null) return null;
  const opList = await page.getOperatorList();
  const images = [];
  for (let i = 0; i < opList.fnArray.length; i += 1) {
    const fn = opList.fnArray[i];
    const arg = opList.argsArray[i]?.[0];
    if (fn === inline && arg && typeof arg === 'object' && arg.width && arg.height) {
      images.push(arg);
      continue;
    }
    if (fn === paint && typeof arg === 'string') {
      const img = readPdfObject(page, arg);
      if (img?.width && img?.height) images.push(img);
    }
  }

  const candidates = images.map((img, index) => {
    const jpeg = img.data && img.data[0] === 0xff && img.data[1] === 0xd8;
    return {
      img,
      bytes: jpeg ? (img.data instanceof Uint8Array ? img.data : new Uint8Array(img.data)) : null,
      mime: jpeg ? 'image/jpeg' : 'image/png',
      ext: jpeg ? 'jpg' : 'png',
      width: img.width,
      height: img.height,
      byteLength: img.data?.length || img.width * img.height,
      cx: 0,
      cy: 0,
      label: '',
      index,
      rejectPageSized: true,
    };
  });
  const picked = selectProfile(candidates);
  if (!picked) return null;
  if (picked.bytes) return storedProfileImage(picked.bytes, picked.mime);
  const canvas = canvasFromPdfImage(picked.img);
  if (!canvas) return null;
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
  if (!blob) return null;
  return storedProfileImage(new Uint8Array(await blob.arrayBuffer()), 'image/jpeg');
};

const extractDocxContent = async (file) => {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const entries = await unzip(bytes);
  const xmlBytes = getEntry(entries, 'word/document.xml');
  if (!xmlBytes) {
    throw new Error('Could not read that Word file. Save it as .docx or PDF and try again.');
  }
  const text = xmlToText(decodeXml(xmlBytes));
  let profileImage = null;
  try {
    profileImage = await profileFromDocxEntries(entries);
  } catch (err) {
    console.warn('CV import could not read the profile picture.', err);
  }
  return { text, profileImage };
};

const cvFileKind = (file) => {
  const name = file?.name || '';
  const isPdf = file?.type === 'application/pdf' || /\.pdf$/i.test(name);
  const isDocx = file?.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || /\.docx$/i.test(name);
  const isOldDoc = /\.doc$/i.test(name) && !isDocx;
  return { isPdf, isDocx, isOldDoc };
};

export async function extractCvContent(file) {
  const { isPdf, isDocx, isOldDoc } = cvFileKind(file);
  if (isOldDoc) {
    throw new Error('Older .doc Word files cannot be read. Save the CV as .docx or PDF and try again.');
  }
  if (!isPdf && !isDocx) {
    throw new Error('Please choose a PDF or Word (.docx) file.');
  }

  const content = isPdf ? await extractPdfContent(file) : await extractDocxContent(file);
  if (!cleanLine(content.text)) {
    throw new Error('No text was found in that file. If it is a scanned CV, run it through Document Scanner first.');
  }
  return content;
}

export async function extractCvText(file) {
  const { text } = await extractCvContent(file);
  return text;
}

export async function importCvFromFile(file) {
  const { text, profileImage } = await extractCvContent(file);
  const form = parseCvText(text);
  if (profileImage) {
    form.profileImage = profileImage;
    form.profileImageOriginal = profileImage;
  }
  return form;
}
