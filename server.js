require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

function getConfig() {
  return {
    baseUrl: (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, ''),
    apiKey: process.env.AI_API_KEY || '',
    model: process.env.AI_MODEL || 'gpt-4o-mini',
    systemPrompt: process.env.AI_SYSTEM_PROMPT || 'You are CAMPUS AI, a helpful assistant. Reply in the user\'s language.'
  };
}

app.get('/api/status', (_req, res) => {
  const config = getConfig();
  res.json({
    configured: Boolean(config.apiKey && config.apiKey !== 'replace_with_your_api_key'),
    model: config.model,
    provider: new URL(config.baseUrl).hostname
  });
});

app.post('/api/chat', async (req, res) => {
  const config = getConfig();
  if (!config.apiKey || config.apiKey === 'replace_with_your_api_key') {
    return res.status(503).json({ error: 'API 키가 설정되지 않았습니다. 프로젝트 폴더의 .env 파일에 AI_API_KEY를 입력해 주세요.' });
  }

  const { messages, model, stream = true } = req.body || {};
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 40) {
    return res.status(400).json({ error: '메시지 형식이 올바르지 않습니다.' });
  }

  if (messages.some((message) => !message || !['user', 'assistant'].includes(message.role) || typeof message.content !== 'string')) {
    return res.status(400).json({ error: '메시지 형식이 올바르지 않습니다.' });
  }
  const cleanMessages = messages.map((message) => ({
    role: message.role, content: message.content.slice(0, 20000)
  }));

  const selectedModel = typeof model === 'string' && /^[a-zA-Z0-9._:/-]{1,100}$/.test(model)
    ? model
    : config.model;

  let upstream;
  try {
    upstream = await fetch(`${config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: selectedModel,
        messages: [{ role: 'system', content: config.systemPrompt }, ...cleanMessages],
        stream: Boolean(stream),
        temperature: 0.7
      })
    });
  } catch (error) {
    console.error('AI provider connection failed:', error.message);
    return res.status(502).json({ error: 'AI 서버에 연결하지 못했습니다. AI_BASE_URL과 인터넷 연결을 확인해 주세요.' });
  }

  if (!upstream.ok) {
    const details = await upstream.text().catch(() => '');
    console.error(`AI provider returned ${upstream.status}:`, details.slice(0, 1200));
    return res.status(upstream.status === 401 ? 502 : upstream.status).json({
      error: upstream.status === 401
        ? 'API 인증에 실패했습니다. .env의 AI_API_KEY를 확인해 주세요.'
        : `AI 제공업체 오류 (${upstream.status}). API 주소, 모델 이름 및 사용량을 확인해 주세요.`
    });
  }

  if (!stream) {
    const data = await upstream.json();
    return res.json({ content: data.choices?.[0]?.message?.content || '' });
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      res.write(decoder.decode(value, { stream: true }));
    }
    res.write(decoder.decode());
  } catch (error) {
    console.error('Streaming error:', error.message);
    res.write(`data: ${JSON.stringify({ error: '응답 스트리밍 중 연결이 끊어졌습니다.' })}\n\n`);
  } finally {
    res.end();
  }
});

app.get('*', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.listen(PORT, HOST, () => {
  console.log(`\n  CAMPUS AI is running`);
  console.log(`  Local: http://${HOST}:${PORT}`);
  console.log(`  API configured: ${getConfig().apiKey ? 'yes' : 'no - add AI_API_KEY to .env'}`);
  console.log('');
});
