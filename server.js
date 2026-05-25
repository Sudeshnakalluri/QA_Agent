// AI Test Case Generation Agent — Backend
// Run with: npm start

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const OpenAI = require('openai');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(express.static(path.join(__dirname, '..', 'frontend')));

const OUTPUT_DIR = path.join(__dirname, '..', 'generated-tests');
if (!fs.existsSync(OUTPUT_DIR)) fs.mkdirSync(OUTPUT_DIR, { recursive: true });

// ---- OpenAI client (lazy so server still boots without a key) ----
function getClient() {
  const key = process.env.OPENAI_API_KEY;
  if (!key || key === 'sk-your-key-here') {
    throw new Error('OPENAI_API_KEY not set. Edit your .env file.');
  }
  return new OpenAI({ apiKey: key });
}

// ---- Prompt builder ----
function buildPrompt({ requirements, apiSpec, frontendFlow, testType, language }) {
  return `You are a senior QA engineer. Generate comprehensive ${testType} test cases.

=== PRODUCT REQUIREMENTS ===
${requirements || '(none provided)'}

=== BACKEND API SPEC ===
${apiSpec || '(none provided)'}

=== FRONTEND FLOW ===
${frontendFlow || '(none provided)'}

Produce:
1. A structured list of test cases (ID, title, preconditions, steps, expected result, priority).
2. Edge cases and negative tests (empty inputs, boundary values, auth failures, race conditions, malformed payloads).
3. Runnable ${language} test code skeletons using a popular framework (Jest for JS/TS, Pytest for Python, JUnit for Java).
4. A short coverage summary at the end.

Format the response in clean Markdown.`;
}

// ---- Main endpoint ----
app.post('/api/generate', async (req, res) => {
  try {
    const {
      requirements = '',
      apiSpec = '',
      frontendFlow = '',
      testType = 'unit, integration, and edge-case',
      language = 'JavaScript',
    } = req.body;

    if (!requirements && !apiSpec && !frontendFlow) {
      return res.status(400).json({ error: 'Provide at least one of: requirements, apiSpec, frontendFlow.' });
    }

    const client = getClient();
    const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';

    const completion = await client.chat.completions.create({
      model,
      messages: [
        { role: 'system', content: 'You are an expert QA test engineer.' },
        { role: 'user', content: buildPrompt({ requirements, apiSpec, frontendFlow, testType, language }) },
      ],
      temperature: 0.3,
    });

    const output = completion.choices[0]?.message?.content || '';
    const filename = `tests-${Date.now()}.md`;
    fs.writeFileSync(path.join(OUTPUT_DIR, filename), output);

    res.json({ ok: true, output, savedAs: filename });
  } catch (err) {
    console.error('generate error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/health', (_req, res) => res.json({ ok: true }));

app.listen(PORT, () => {
  console.log(`\n✅ QA Agent running:  http://localhost:${PORT}\n`);
});
