export function setupQuiz(panel) {
  const root = panel.querySelector('#quiz-flow');
  const status = panel.querySelector('#quiz-status');
  let csrf;
  let loaded = false;
  function element(tag, text, attrs = {}) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
    return node;
  }
  async function request(payload) {
    const response = await fetch('./quiz/api.php', payload ? {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, csrf }),
    } : { cache: 'no-store' });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.message || 'The quiz is temporarily unavailable. Please try again later.');
    return result;
  }
  function form(buttonText, handler) {
    const node = element('form');
    const button = element('button', buttonText, { type: 'submit', class: 'quiz-button' });
    node.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (button.disabled) return;
      button.disabled = true;
      status.textContent = 'Please wait…';
      try { await handler(node); } catch (error) { status.textContent = error.message; }
      finally { button.disabled = false; }
    });
    node.append(button);
    root.replaceChildren(node);
    return node;
  }
  function field(formNode, labelText, attrs) {
    const label = element('label', labelText);
    const input = element('input', '', { ...attrs, required: '', class: 'quiz-input' });
    label.append(input);
    formNode.insertBefore(label, formNode.lastChild);
    return input;
  }
  function emailForm() {
    status.textContent = '';
    const node = form('Email me a code', async (formNode) => {
      await request({ action: 'send', email: new FormData(formNode).get('email') });
      codeForm();
    });
    field(node, 'Your email address', { name: 'email', type: 'email', autocomplete: 'email', maxlength: '254' });
    node.insertBefore(element('p', 'Your email is used for verification and your one quiz attempt. Enter it below and I’ll send a six-digit code that you must enter here on the website.'), node.firstChild);
  }
  function codeForm() {
    status.textContent = 'Code sent. Check your inbox and spam folder. It expires in 10 minutes.';
    const node = form('Verify email', async (formNode) => {
      await request({ action: 'verify', code: new FormData(formNode).get('code') });
      await load();
    });
    field(node, 'Six-digit code', { name: 'code', type: 'text', inputmode: 'numeric', pattern: '[0-9]{6}', maxlength: '6', autocomplete: 'one-time-code' });
    const back = element('button', 'Request another code / change email', { type: 'button', class: 'quiz-text-button' });
    back.addEventListener('click', emailForm);
    node.append(back);
    node.querySelector('input').focus();
  }
  function renderQuestions(questions, canRetry = false) {
    const node = form(canRetry ? 'Submit answers' : 'Submit my one attempt', async (formNode) => {
      const data = new FormData(formNode);
      const answers = {};
      for (const question of questions) {
        answers[question.id] = question.type === 'choice' ? data.get(question.id)
          : Object.fromEntries(Object.keys(question.items).map(id => [id, data.get(`${question.id}:${id}`)]));
      }
      await request({ action: 'submit', answers });
      await load();
    });
    node.insertBefore(element('p', canRetry ? 'All answers must be correct to unlock the biography. You can retake the quiz with this verified email. No scores or answer feedback will be shown.' : 'All answers must be correct to unlock the biography. Submitting is final. No scores or answer feedback will be shown.'), node.firstChild);
    for (const question of questions) {
      const group = element('fieldset');
      group.append(element('legend', question.prompt));
      if (question.type === 'choice') {
        for (const [id, text] of Object.entries(question.options)) {
          const label = element('label', '', { class: 'quiz-option' });
          label.append(element('input', '', { type: 'radio', name: question.id, value: id, required: '' }), document.createTextNode(text));
          group.append(label);
        }
      } else {
        for (const [id, text] of Object.entries(question.items)) {
          const label = element('label', text);
          const select = element('select', '', { name: `${question.id}:${id}`, required: '', class: 'quiz-input' });
          select.append(element('option', 'Choose a match', { value: '' }));
          for (const [value, title] of Object.entries(question.options)) select.append(element('option', title, { value }));
          label.append(select);
          group.append(label);
        }
      }
      node.insertBefore(group, node.lastChild);
    }
    const confirm = element('label', '', { class: 'quiz-option quiz-confirm' });
    confirm.append(element('input', '', { type: 'checkbox', required: '' }), document.createTextNode(canRetry ? 'I’m ready to submit my answers.' : 'I’m ready to use my one attempt.'));
    node.insertBefore(confirm, node.lastChild);
  }
  async function load() {
    status.textContent = 'Connecting…';
    const result = await request();
    csrf = result.csrf;
    loaded = true;
    status.textContent = '';
    if (result.stage === 'email') emailForm();
    else if (result.stage === 'quiz') renderQuestions(result.questions, result.can_retry);
    else {
      if (result.stage === 'passed') {
        status.textContent = 'Checking quiz answers';
        const loading = element('div', '', { class: 'quiz-loading', 'aria-hidden': 'true' });
        const label = element('span', 'Checking quiz answers', { class: 'quiz-loading-label' });
        loading.append(label, element('span', '', { class: 'quiz-loading-track' }));
        root.replaceChildren(loading);
        await new Promise(resolve => setTimeout(resolve, 5000));
        label.textContent = 'Confirming user clearance';
        status.textContent = 'Confirming user clearance';
        await new Promise(resolve => setTimeout(resolve, 5000));
        status.textContent = '';
      }
      root.replaceChildren(element('p', result.stage === 'passed' ? 'Wow! You really know me. Biography unlocked...' : 'Your attempt has been recorded. Biography access remains locked.'));
      if (result.stage === 'passed') root.append(element('a', 'Read the biography', { href: './quiz/biography.php', class: 'quiz-button' }));
      if (result.can_retry) {
        const retake = element('button', 'Retake the quiz', { type: 'button', class: 'quiz-text-button' });
        retake.addEventListener('click', async () => {
          retake.disabled = true;
          try {
            await request({ action: 'retake' });
            await load();
          } catch (error) { status.textContent = error.message; }
          finally { retake.disabled = false; }
        });
        root.append(retake);
      }
      const change = element('button', 'Use another email', { type: 'button', class: 'quiz-text-button' });
      change.addEventListener('click', emailForm);
      root.append(change);
    }
  }
  return { async load() {
    if (loaded) return;
    try { await load(); }
    catch (error) {
      status.textContent = error.message;
      const retry = element('button', 'Try connecting again', { type: 'button', class: 'quiz-button' });
      retry.addEventListener('click', () => { root.replaceChildren(); this.load(); });
      root.replaceChildren(retry);
    }
  } };
}
