import { loadCvParserCorrections } from './cvParserCorrections';

const PROMPT_RULES = `You extract structured CV data. Return only JSON, no markdown.
Use empty strings or empty arrays when a value is not in the CV. Do not invent facts.
Keep the original wording. Put job duties in jobDetails, one duty per line.
Put each certification or course as an object with heading and details. Put extra certification notes in details, one point per line.
Map schools, colleges, universities, and boards to education.board.
Map grades, CGPA, GPA, marks, and percentages to education.marks.
otherInfo labels must be exactly one of: Father's Name, Husband's Name, CNIC, Date of Birth, Marital Status, Religion.

JSON shape:
{
  "name": "",
  "position": "",
  "phone": "",
  "email": "",
  "address": "",
  "presentAddress": "",
  "permanentAddress": "",
  "professionalSummary": "",
  "education": [{ "degree": "", "board": "", "year": "", "marks": "", "details": "" }],
  "experience": [{ "jobTitle": "", "company": "", "duration": "", "jobDetails": "" }],
  "skills": [],
  "certifications": [{ "heading": "", "details": "" }],
  "languages": [{ "name": "", "level": "" }],
  "hobbies": [],
  "references": [],
  "otherInfo": [{ "label": "", "value": "" }]
}
`;

export function buildCvParsePrompt(cvText, corrections) {
  const notes = String(corrections || '').trim().slice(0, 4000);
  const extra = notes
    ? `\nAdministrator corrections. Follow these on every CV. When a correction conflicts with a rule above, follow the correction.\n${notes}\n`
    : '';
  return `${PROMPT_RULES}${extra}\nCV text:\n${cvText}`;
}

const asText = (value, max) => {
  if (value == null) return '';
  return String(value).trim().slice(0, max);
};

const asList = (value, maxItems, maxItem) => {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => asText(item, maxItem))
    .filter(Boolean)
    .slice(0, maxItems);
};

const otherLabel = (label) => {
  const key = String(label || '').toLowerCase().replace(/[^a-z]/g, '');
  if (key.includes('father')) return "Father's Name";
  if (key.includes('husband')) return "Husband's Name";
  if (key.includes('cnic') || key.includes('nationalid')) return 'CNIC';
  if (key.includes('birth') || key === 'dob') return 'Date of Birth';
  if (key.includes('marital')) return 'Marital Status';
  if (key.includes('religion')) return 'Religion';
  return '';
};

export function sanitizeCvParse(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const education = Array.isArray(source.education) ? source.education : [];
  const experience = Array.isArray(source.experience) ? source.experience : [];
  const languages = Array.isArray(source.languages) ? source.languages : [];
  const otherInfo = Array.isArray(source.otherInfo) ? source.otherInfo : [];
  const references = Array.isArray(source.references) ? source.references : [];

  const referenceText = references
    .map((item) => {
      if (typeof item === 'string') return asText(item, 400);
      if (!item || typeof item !== 'object') return '';
      return [item.name, item.title, item.company, item.phone, item.email]
        .map((part) => asText(part, 120))
        .filter(Boolean)
        .join(', ');
    })
    .filter(Boolean)
    .join('\n');

  return {
    name: asText(source.name, 80),
    position: asText(source.position, 120),
    phone: asText(source.phone, 40),
    email: asText(source.email, 120),
    address: asText(source.address, 240),
    presentAddress: asText(source.presentAddress, 240),
    permanentAddress: asText(source.permanentAddress, 240),
    professionalSummary: asText(source.professionalSummary, 4000),
    education: education.slice(0, 12).map((item) => ({
      degree: asText(item?.degree, 160),
      board: asText(item?.board, 160),
      year: asText(item?.year, 60),
      marks: asText(item?.marks, 60),
      details: asText(item?.details, 800),
    })).filter((item) => item.degree || item.board || item.details),
    experience: experience.slice(0, 15).map((item) => ({
      jobTitle: asText(item?.jobTitle, 160),
      company: asText(item?.company, 160),
      duration: asText(item?.duration, 80),
      jobDetails: asText(item?.jobDetails, 2000),
    })).filter((item) => item.jobTitle || item.company || item.jobDetails),
    skills: asList(source.skills, 40, 80),
    certifications: (Array.isArray(source.certifications) ? source.certifications : []).slice(0, 20).map((item) => {
      if (typeof item === 'string') return { heading: asText(item, 160), details: '' };
      return {
        heading: asText(item?.heading || item?.title || item?.name || item?.certification, 160),
        details: asText(item?.details || item?.description, 800),
      };
    }).filter((item) => item.heading || item.details),
    languages: languages.slice(0, 12).map((item) => {
      if (typeof item === 'string') return { name: asText(item, 40), level: '' };
      return { name: asText(item?.name, 40), level: asText(item?.level, 40) };
    }).filter((item) => item.name),
    hobbies: asList(source.hobbies, 20, 80),
    references: referenceText ? [referenceText] : [],
    otherInfo: otherInfo.slice(0, 8).map((item) => ({
      label: otherLabel(item?.label),
      value: asText(item?.value, 120),
    })).filter((item) => item.label && item.value),
    customSection: [],
  };
}

const textOr = (primary, fallback) => (primary && String(primary).trim() ? primary : (fallback || ''));
const listOr = (primary, fallback) => (Array.isArray(primary) && primary.length ? primary : (fallback || []));

export function mergeParsedCv(ai, fallback) {
  const base = fallback || {};
  const smart = ai || {};
  return {
    name: textOr(smart.name, base.name),
    position: textOr(smart.position, base.position),
    phone: textOr(smart.phone, base.phone),
    email: textOr(smart.email, base.email),
    address: textOr(smart.address, base.address),
    presentAddress: textOr(smart.presentAddress, base.presentAddress),
    permanentAddress: textOr(smart.permanentAddress, base.permanentAddress),
    professionalSummary: textOr(smart.professionalSummary, base.professionalSummary),
    education: listOr(smart.education, base.education),
    experience: listOr(smart.experience, base.experience),
    skills: listOr(smart.skills, base.skills),
    certifications: listOr(smart.certifications, base.certifications),
    languages: listOr(smart.languages, base.languages),
    hobbies: listOr(smart.hobbies, base.hobbies),
    references: listOr(smart.references, base.references),
    otherInfo: listOr(smart.otherInfo, base.otherInfo),
    customSection: listOr(smart.customSection, base.customSection),
  };
}

const readJson = (text) => {
  const cleaned = String(text || '').trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('AI did not return CV data.');
  return JSON.parse(cleaned.slice(start, end + 1));
};

const callGemini = async (apiKey, cvText, corrections) => {
  const models = ['gemini-2.5-flash', 'gemini-2.0-flash'];
  let lastMessage = 'AI could not read this CV.';

  for (const model of models) {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: buildCvParsePrompt(cvText, corrections) }] }],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json',
          },
        }),
      }
    );
    if (response.status === 404) continue;
    if (!response.ok) {
      lastMessage = `AI request failed (${response.status}).`;
      continue;
    }
    const payload = await response.json();
    const text = (payload.candidates?.[0]?.content?.parts || []).map((part) => part.text || '').join('');
    return sanitizeCvParse(readJson(text));
  }

  throw new Error(lastMessage);
};

const callBuiltInModel = async (cvText, corrections) => {
  const LanguageModelApi = typeof window !== 'undefined' ? window.LanguageModel : null;
  if (!LanguageModelApi) return null;
  const availability = await LanguageModelApi.availability();
  if (availability !== 'available') return null;
  const session = await LanguageModelApi.create({ temperature: 0.1 });
  try {
    const text = await session.prompt(buildCvParsePrompt(cvText, corrections));
    return sanitizeCvParse(readJson(text));
  } finally {
    session.destroy?.();
  }
};

export async function parseCvWithAi(cvText) {
  const text = String(cvText || '').slice(0, 20000);
  if (!text.trim()) return null;

  const { corrections } = await loadCvParserCorrections();

  try {
    const response = await fetch('/api/parse-cv', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, corrections }),
    });
    if (response.ok) {
      const payload = await response.json();
      if (payload?.cv) return sanitizeCvParse(payload.cv);
    }
  } catch (err) {
    console.warn('CV AI API unavailable:', err);
  }

  const devKey = process.env.REACT_APP_GEMINI_API_KEY;
  if (devKey) {
    try {
      return await callGemini(devKey, text, corrections);
    } catch (err) {
      console.warn('Direct Gemini CV parse failed:', err);
    }
  }

  try {
    return await callBuiltInModel(text, corrections);
  } catch (err) {
    console.warn('Built-in AI CV parse failed:', err);
    return null;
  }
}
