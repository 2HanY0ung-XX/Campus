(() => {
  const $ = (id) => document.getElementById(id);
  const STORAGE_KEY = 'campus-ai-conversations-v1';
  const MODEL_KEY = 'campus-ai-model-v1';
  let conversations = loadConversations();
  let activeId = null;
  let busy = false;
  let toastTimer;

  const input = $('messageInput');
  const messagesEl = $('messages');
  const welcome = $('welcomeScreen');
  const sendButton = $('sendButton');
  const model = localStorage.getItem(MODEL_KEY) || 'gpt-4o-mini';
  $('modelLabel').textContent = model;
  $('modelInput').value = model;

  function loadConversations() {
    try { const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); return Array.isArray(data) ? data : []; }
    catch { return []; }
  }
  function saveConversations() { localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations)); }
  function makeId() { return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`; }
  function activeConversation() { return conversations.find(c => c.id === activeId); }
  function showToast(message) {
    const toast = $('toast'); toast.textContent = message; toast.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
  }
  function escapeHtml(value) {
    return value.replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  }
  function formatMessage(text) {
    const chunks = text.split(/```([\w-]*)\n?([\s\S]*?)```/g);
    let html = '';
    for (let i = 0; i < chunks.length; i += 3) {
      html += escapeHtml(chunks[i] || '').replace(/`([^`\n]+)`/g, '<code class="inline-code">$1</code>');
      if (chunks[i + 2] !== undefined) html += `<pre><code>${escapeHtml(chunks[i + 2])}</code></pre>`;
    }
    return html;
  }
  function renderHistory() {
    const list = $('historyList'); list.innerHTML = '';
    if (!conversations.length) { list.innerHTML = '<div class="empty-history">아직 대화가 없어요.</div>'; return; }
    [...conversations].reverse().forEach(conversation => {
      const button = document.createElement('button'); button.className = `history-item${conversation.id === activeId ? ' active' : ''}`;
      button.textContent = conversation.title || '새 채팅'; button.title = button.textContent;
      button.addEventListener('click', () => { activeId = conversation.id; renderConversation(); closeSidebar(); });
      list.appendChild(button);
    });
  }
  function addMessage(role, content, options = {}) {
    const row = document.createElement('article'); row.className = `message ${role}`;
    const avatar = document.createElement('div'); avatar.className = 'message-avatar'; avatar.textContent = role === 'assistant' ? 'C' : '나';
    const body = document.createElement('div'); body.className = 'message-body';
    const text = document.createElement('div'); text.className = 'message-content';
    if (options.typing) {
      text.innerHTML = '<div class="typing"><i></i><i></i><i></i></div>';
      text.dataset.typing = 'true';
    } else text.innerHTML = formatMessage(content);
    body.appendChild(text);
    if (role === 'assistant' && !options.typing) {
      const actions = document.createElement('div'); actions.className = 'message-actions';
      const copy = document.createElement('button'); copy.className = 'message-action'; copy.textContent = '복사';
      copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(content); showToast('답변을 복사했어요.'); } catch { showToast('복사할 수 없어요.'); } });
      actions.appendChild(copy); body.appendChild(actions);
    }
    row.append(avatar, body); messagesEl.appendChild(row); messagesEl.scrollTop = messagesEl.scrollHeight;
    return text;
  }
  function renderConversation() {
    messagesEl.innerHTML = '';
    const conversation = activeConversation();
    const hasMessages = Boolean(conversation && conversation.messages.length);
    welcome.hidden = hasMessages;
    if (conversation) conversation.messages.forEach(m => addMessage(m.role, m.content));
    renderHistory();
  }
  function newChat() {
    activeId = null; messagesEl.innerHTML = ''; welcome.hidden = false; renderHistory(); input.focus();
  }
  function ensureConversation(firstText) {
    if (!activeConversation()) {
      const conversation = { id: makeId(), title: firstText.slice(0, 32) || '새 채팅', messages: [], updatedAt: Date.now() };
      conversations.push(conversation); activeId = conversation.id;
    }
    return activeConversation();
  }
  function setBusy(value) { busy = value; sendButton.disabled = value; sendButton.textContent = value ? '…' : '↑'; }
  async function sendMessage() {
    const content = input.value.trim();
    if (!content || busy) return;
    const conversation = ensureConversation(content);
    conversation.messages.push({ role: 'user', content }); conversation.updatedAt = Date.now();
    input.value = ''; resizeInput(); welcome.hidden = true;
    addMessage('user', content); renderHistory(); saveConversations(); setBusy(true);
    const assistantNode = addMessage('assistant', '', { typing: true });
    let answer = '';
    try {
      const response = await fetch('/api/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: localStorage.getItem(MODEL_KEY) || 'gpt-4o-mini', messages: conversation.messages.slice(-30), stream: true })
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `요청에 실패했습니다 (${response.status}).`);
      }
      assistantNode.innerHTML = '';
      const reader = response.body.getReader(); const decoder = new TextDecoder(); let buffer = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n'); buffer = events.pop() || '';
        for (const event of events) {
          const line = event.split('\n').find(part => part.startsWith('data:'));
          if (!line) continue;
          const payload = line.slice(5).trim(); if (!payload || payload === '[DONE]') continue;
          let data; try { data = JSON.parse(payload); } catch { continue; }
          if (data.error) throw new Error(data.error);
          answer += data.choices?.[0]?.delta?.content || '';
          assistantNode.innerHTML = formatMessage(answer);
          messagesEl.scrollTop = messagesEl.scrollHeight;
        }
      }
      if (!answer.trim()) answer = '응답이 비어 있습니다. 다른 모델을 선택하거나 API 설정을 확인해 주세요.';
      assistantNode.innerHTML = formatMessage(answer);
      conversation.messages.push({ role: 'assistant', content: answer });
    } catch (error) {
      answer = `오류: ${error.message}`;
      assistantNode.innerHTML = formatMessage(answer);
      showToast(error.message);
      // Keep failed assistant responses out of conversation history so they are not sent back to the model.
    } finally {
      const row = assistantNode.closest('.message');
      if (row && !row.querySelector('.message-actions')) {
        const body = row.querySelector('.message-body'); const actions = document.createElement('div'); actions.className = 'message-actions';
        const copy = document.createElement('button'); copy.className = 'message-action'; copy.textContent = '복사';
        copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(answer); showToast('답변을 복사했어요.'); } catch { showToast('복사할 수 없어요.'); } });
        actions.appendChild(copy); body.appendChild(actions);
      }
      conversation.updatedAt = Date.now(); saveConversations(); renderHistory(); setBusy(false); input.focus();
    }
  }
  function resizeInput() { input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 170)}px`; }
  async function checkStatus() {
    try {
      const response = await fetch('/api/status'); const data = await response.json();
      const dot = $('statusDot'); const modalDot = $('modalStatusDot');
      dot.className = `status-dot ${data.configured ? 'online' : 'offline'}`; modalDot.className = dot.className;
      $('statusText').textContent = data.configured ? 'AI 연결 준비 완료' : 'API 키 설정 필요';
      $('modalStatus').textContent = data.configured ? '서버 설정 완료' : 'API 키가 설정되지 않았습니다';
      $('modalProvider').textContent = `제공업체: ${data.provider} · 기본 모델: ${data.model}`;
    } catch {
      $('statusText').textContent = '서버 연결 실패'; $('statusDot').className = 'status-dot offline';
      $('modalStatus').textContent = '서버에 연결할 수 없습니다'; $('modalProvider').textContent = 'Node.js 서버가 실행 중인지 확인해 주세요.';
    }
  }
  function openSettings() { $('overlay').classList.add('open'); $('settingsModal').classList.add('open'); checkStatus(); }
  function closeSettings() { $('overlay').classList.remove('open'); $('settingsModal').classList.remove('open'); }
  function closeSidebar() { $('sidebar').classList.remove('open'); $('overlay').classList.remove('sidebar-overlay'); }

  $('newChat').addEventListener('click', newChat);
  $('clearHistory').addEventListener('click', () => {
    if (!conversations.length) return showToast('삭제할 대화가 없어요.');
    if (!confirm('저장된 모든 대화 기록을 삭제할까요?')) return;
    conversations = []; activeId = null; saveConversations(); renderConversation(); showToast('대화 기록을 삭제했어요.');
  });
  $('sendButton').addEventListener('click', sendMessage);
  input.addEventListener('input', resizeInput);
  input.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); sendMessage(); } });
  document.querySelectorAll('.suggestion-card').forEach(button => button.addEventListener('click', () => { input.value = button.dataset.prompt; resizeInput(); sendMessage(); }));
  $('openSettings').addEventListener('click', openSettings); $('topSettings').addEventListener('click', openSettings);
  $('closeSettings').addEventListener('click', closeSettings); $('doneSettings').addEventListener('click', closeSettings);
  $('overlay').addEventListener('click', closeSettings);
  $('saveModel').addEventListener('click', () => {
    const value = $('modelInput').value.trim();
    if (!/^[a-zA-Z0-9._:/-]{1,100}$/.test(value)) return showToast('올바른 모델 ID를 입력해 주세요.');
    localStorage.setItem(MODEL_KEY, value); $('modelLabel').textContent = value; showToast('모델을 저장했어요.');
  });
  $('modelButton').addEventListener('click', openSettings);
  $('openSidebar').addEventListener('click', () => { $('sidebar').classList.add('open'); $('overlay').classList.add('sidebar-overlay'); });
  $('closeSidebar').addEventListener('click', closeSidebar);
  document.querySelectorAll('.nav-item').forEach(button => button.addEventListener('click', () => {
    if (button.dataset.mode !== 'chat') return showToast('이 기능은 다음 개발 단계에서 추가할 예정이에요.');
    document.querySelectorAll('.nav-item').forEach(item => item.classList.toggle('active', item === button));
  }));
  renderConversation(); checkStatus();
})();
