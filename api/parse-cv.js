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

const CORRECTIONS_LIMIT = 4000;

const buildCvParsePrompt = (cvText, corrections) => {
  const notes = String(corrections || '').trim().slice(0, CORRECTIONS_LIMIT);
  const extra = notes
    ? `\nAdministrator corrections. Follow these on every CV. When a correction conflicts with a rule above, follow the correction.\n${notes}\n`
    : '';
  return `${PROMPT_RULES}${extra}\nCV text:\n${cvText}`;
};

const loadStoredCorrections = async () => {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.REACT_APP_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_ANON_KEY || process.env.REACT_APP_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) return { ok: false, corrections: '' };

  try {
    const response = await fetch(
      `${supabaseUrl}/rest/v1/cv_parser_settings?id=eq.default&select=corrections`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
      }
    );
    if (!response.ok) return { ok: false, corrections: '' };
    const rows = await response.json();
    if (!Array.isArray(rows)) return { ok: false, corrections: '' };
    return {
      ok: true,
      corrections: String(rows[0]?.corrections || '').trim().slice(0, CORRECTIONS_LIMIT),
    };
  } catch {
    return { ok: false, corrections: '' };
  }
};

const readJson = (text) => {
  const cleaned = String(text || '').trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1) {
    throw new Error('AI did not return CV data.');
  }
  return JSON.parse(cleaned.slice(start, end + 1));
};

const callOpenAI = async (apiKey, cvText, corrections) => {
  const models = ['gpt-4.1-mini', 'gpt-4o-mini'];
  let lastStatus = 0;

  for (const model of models) {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        max_tokens: 4096,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: 'You extract CV data and reply with one JSON object only.' },
          { role: 'user', content: buildCvParsePrompt(cvText, corrections) },
        ],
      }),
    });
    if (response.status === 404) continue;
    if (!response.ok) {
      lastStatus = response.status;
      continue;
    }
    const payload = await response.json();
    const text = payload.choices?.[0]?.message?.content || '';
    return readJson(text);
  }

  const error = new Error(`AI request failed (${lastStatus || 'unknown'}).`);
  error.status = lastStatus;
  throw error;
};

const callGemini = async (apiKey, cvText, corrections) => {
  const models = ['gemini-2.5-flash', 'gemini-2.0-flash'];
  let lastStatus = 0;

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
      lastStatus = response.status;
      continue;
    }
    const payload = await response.json();
    const text = (payload.candidates?.[0]?.content?.parts || []).map((part) => part.text || '').join('');
    return readJson(text);
  }

  const error = new Error(`AI request failed (${lastStatus || 'unknown'}).`);
  error.status = lastStatus;
  throw error;
};

const parseCv = async (cvText, corrections) => {
  const openaiKey = process.env.OPENAI_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (!openaiKey && !geminiKey) {
    const error = new Error('AI is not configured');
    error.status = 503;
    throw error;
  }

  if (openaiKey) {
    try {
      return await callOpenAI(openaiKey, cvText, corrections);
    } catch (err) {
      if (!geminiKey) throw err;
      console.warn('OpenAI CV parse failed, using Gemini.');
    }
  }

  return callGemini(geminiKey, cvText, corrections);
};

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const text = String(req.body?.text || '').slice(0, 20000);
  if (!text.trim()) {
    res.status(400).json({ error: 'CV text is required' });
    return;
  }

  const stored = await loadStoredCorrections();
  const fromClient = String(req.body?.corrections || '').trim().slice(0, CORRECTIONS_LIMIT);
  const corrections = stored.ok ? stored.corrections : fromClient;

  try {
    const cv = await parseCv(text, corrections);
    res.status(200).json({ cv });
  } catch (err) {
    const status = err.status === 503 ? 503 : 502;
    res.status(status).json({ error: err.message || 'AI could not read this CV' });
  }
};
