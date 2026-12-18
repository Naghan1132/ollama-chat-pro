const $ = (selector) => document.querySelector(selector);
const state = { messages: [], controller: null, assistantNode: null };

const elements = {
  form: $('#chat-form'), prompt: $('#prompt'), messages: $('#messages'), welcome: $('#welcome'),
  model: $('#model-select'), modelMini: $('#model-mini'), temperature: $('#temperature'),
  temperatureValue: $('#temperature-value'), systemPrompt: $('#system-prompt'), send: $('#send-button'),
  stop: $('#stop-button'), status: $('#status-dot'), connection: $('#connection-label'),
  settings: $('#settings-panel'), toast: $('#toast'),
};

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add('show');
  window.setTimeout(() => elements.toast.classList.remove('show'), 2600);
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (char) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}

// A deliberately small, safe Markdown renderer: raw HTML is always escaped first.
function renderMarkdown(value) {
  let html = escapeHtml(value);
  html = html.replace(/```([\w-]*)\n?([\s\S]*?)```/g, (_, lang, code) => `<pre><code>${code.trimEnd()}</code></pre>`);
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
  html = html.replace(/^### (.+)$/gm, '<h3>$1</h3>').replace(/^## (.+)$/gm, '<h2>$1</h2>');
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>');
  html = html.replace(/^[-*] (.+)$/gm, '<li>$1</li>');
  html = html.replace(/(?:<li>.*?<\/li>\n?)+/gs, (list) => `<ul>${list}</ul>`);
  return html.split(/\n{2,}/).map((part) => part.startsWith('<pre>') || part.startsWith('<ul>') || /^<h[23]>/.test(part) ? part : `<p>${part.replace(/\n/g, '<br>')}</p>`).join('');
}

function addMessage(role, content = '') {
  const article = document.createElement('article');
  article.className = `message ${role}`;
  const avatar = document.createElement('div'); avatar.className = 'avatar'; avatar.textContent = role === 'assistant' ? 'N' : 'VO';
  const body = document.createElement('div'); body.className = 'message-body';
  const meta = document.createElement('div'); meta.className = 'message-meta'; meta.textContent = role === 'assistant' ? 'NOVA · ASSISTANT' : 'VOUS';
  const text = document.createElement('div'); text.className = 'message-text';
  text.innerHTML = renderMarkdown(content);
  body.append(meta, text); article.append(avatar, body); elements.messages.append(article);
  elements.welcome.classList.add('hidden');
  elements.messages.scrollIntoView({block: 'end', behavior: 'smooth'});
  return text;
}

function setGenerating(active) {
  elements.send.classList.toggle('hidden', active);
  elements.stop.classList.toggle('hidden', !active);
  elements.prompt.disabled = active;
  elements.model.disabled = active;
}

async function loadModels() {
  try {
    const response = await fetch('/api/models');
    if (!response.ok) throw new Error('Ollama indisponible');
    const data = await response.json();
    elements.model.replaceChildren();
    data.models.forEach((name) => {
      const option = document.createElement('option'); option.value = name; option.textContent = name;
      elements.model.append(option);
    });
    if (!data.models.length) {
      const option = document.createElement('option'); option.textContent = 'Aucun modèle installé'; option.value = '';
      elements.model.append(option);
    }
    updateModelLabel();
    elements.status.classList.toggle('online', data.models.length > 0);
    elements.connection.textContent = data.models.length ? 'Ollama connecté' : 'Aucun modèle installé';
  } catch (error) {
    elements.model.innerHTML = '<option value="">Ollama indisponible</option>';
    elements.status.classList.remove('online'); elements.connection.textContent = 'Ollama indisponible';
    showToast('Impossible de joindre Ollama. Vérifie son démarrage.');
  }
}

function updateModelLabel() { elements.modelMini.textContent = elements.model.value || 'Aucun modèle'; }

async function sendMessage(content) {
  const text = content.trim();
  if (!text || state.controller) return;
  if (!elements.model.value) { showToast('Installe ou démarre un modèle Ollama avant de discuter.'); return; }
  state.messages.push({role: 'user', content: text});
  addMessage('user', text);
  elements.prompt.value = ''; resizePrompt();
  const assistantText = addMessage('assistant', '');
  const typing = document.createElement('div'); typing.className = 'typing'; typing.innerHTML = '<span></span><span></span><span></span>';
  assistantText.append(typing);
  state.controller = new AbortController(); setGenerating(true);
  let answer = '';
  try {
    const response = await fetch('/api/chat/stream', {
      method: 'POST', signal: state.controller.signal,
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        model: elements.model.value,
        messages: state.messages,
        system_prompt: elements.systemPrompt.value,
        temperature: Number(elements.temperature.value),
      }),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.detail || `Erreur HTTP ${response.status}`);
    }
    const reader = response.body.getReader(); const decoder = new TextDecoder(); let buffer = '';
    while (true) {
      const {value, done} = await reader.read(); if (done) break;
      buffer += decoder.decode(value, {stream: true});
      const events = buffer.split('\n\n'); buffer = events.pop() || '';
      for (const event of events) {
        const line = event.split('\n').find((entry) => entry.startsWith('data: '));
        if (!line) continue;
        const payload = JSON.parse(line.slice(6));
        if (payload.type === 'token') {
          answer += payload.content;
          assistantText.innerHTML = renderMarkdown(answer);
          elements.messages.lastElementChild?.scrollIntoView({block: 'end', behavior: 'smooth'});
        } else if (payload.type === 'error') throw new Error(payload.message);
      }
    }
    if (answer) state.messages.push({role: 'assistant', content: answer});
    else if (!state.controller.signal.aborted) assistantText.textContent = 'Le modèle n’a renvoyé aucun contenu.';
  } catch (error) {
    if (error.name !== 'AbortError') {
      assistantText.textContent = `Une erreur est survenue : ${error.message}`;
      showToast(error.message);
      state.messages.pop();
    }
  } finally {
    state.controller = null; setGenerating(false); elements.prompt.focus();
  }
}

function resizePrompt() { elements.prompt.style.height = 'auto'; elements.prompt.style.height = `${Math.min(elements.prompt.scrollHeight, 180)}px`; }

elements.form.addEventListener('submit', (event) => { event.preventDefault(); sendMessage(elements.prompt.value); });
elements.prompt.addEventListener('input', resizePrompt);
elements.prompt.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); elements.form.requestSubmit(); }
});
elements.stop.addEventListener('click', () => state.controller?.abort());
elements.model.addEventListener('change', updateModelLabel);
elements.temperature.addEventListener('input', () => { elements.temperatureValue.value = Number(elements.temperature.value).toFixed(1); });
$('#new-chat').addEventListener('click', () => {
  state.controller?.abort(); state.messages = []; elements.messages.replaceChildren(); elements.welcome.classList.remove('hidden');
  elements.prompt.value = ''; resizePrompt(); if (window.innerWidth <= 700) $('#sidebar').classList.remove('open');
});
$('#settings-toggle').addEventListener('click', () => elements.settings.classList.toggle('collapsed'));
$('#close-settings').addEventListener('click', () => elements.settings.classList.add('collapsed'));
$('#mobile-menu').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
document.querySelectorAll('.suggestion').forEach((button) => button.addEventListener('click', () => {
  elements.prompt.value = button.dataset.prompt; resizePrompt(); elements.prompt.focus();
}));

loadModels();
window.setInterval(async () => {
  try {
    const response = await fetch('/api/health'); const data = await response.json();
    elements.status.classList.toggle('online', data.ollama_connected);
    elements.connection.textContent = data.ollama_connected ? 'Ollama connecté' : 'Ollama indisponible';
  } catch { elements.status.classList.remove('online'); elements.connection.textContent = 'API indisponible'; }
}, 30_000);
