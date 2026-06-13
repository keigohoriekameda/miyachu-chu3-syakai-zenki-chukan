// ===== STATE =====
let questions = { S: [], A: [], B: [] };
let state = {
  currentRank: null,
  currentQuestions: [],
  currentIndex: 0,
  score: 0,
  wrongQuestions: [],
  isReview: false,
  answered: false,
};

const storage = {
  get: (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
  set: (key, val) => { try { localStorage.setItem(key, JSON.stringify(val)); } catch {} },
};

function getProgress() {
  return storage.get('miyamaedaira_progress') || {
    S: { best: 0, played: 0 },
    A: { best: 0, played: 0 },
    B: { best: 0, played: 0 },
    totalPlays: 0,
  };
}

function saveProgress(prog) {
  storage.set('miyamaedaira_progress', prog);
}

function isUnlocked(rank) {
  const prog = getProgress();
  if (rank === 'S') return true;
  if (rank === 'A') return prog.S.best >= 80;
  if (rank === 'B') return prog.A.best >= 80;
  return false;
}

// ===== INIT =====
async function init() {
  try {
    const res = await fetch('./questions.json');
    const data = await res.json();
    questions = data;
    renderTop();
    showScreen('top-screen');
  } catch (e) {
    console.error('問題の読み込みに失敗しました', e);
  }
}

// ===== SCREENS =====
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
}

// ===== TOP SCREEN =====
function renderTop() {
  const prog = getProgress();
  const ranks = ['S', 'A', 'B'];

  ranks.forEach(r => {
    const best = prog[r].best;
    const fill = document.getElementById(`${r.toLowerCase()}-fill`);
    const bestEl = document.getElementById(`${r.toLowerCase()}-best`);
    const goalEl = document.getElementById(`${r.toLowerCase()}-goal`);
    if (fill) fill.style.width = best + '%';
    if (bestEl) bestEl.textContent = `最高 ${best}点`;
    if (goalEl) goalEl.textContent = best >= 80 ? '✅ クリア！' : '目標: 80点以上';

    const card = document.getElementById(`card-${r.toLowerCase()}`);
    if (card) {
      if (!isUnlocked(r)) {
        card.classList.add('locked');
      } else {
        card.classList.remove('locked');
      }
    }
  });

  const totalEl = document.getElementById('total-plays');
  if (totalEl) totalEl.textContent = prog.totalPlays;

  // Check complete
  const completed = ranks.every(r => prog[r].best >= 80);
  if (completed && prog.totalPlays > 0) {
    showComplete();
  }
}

function startRank(rank) {
  if (!isUnlocked(rank)) return;
  state.currentRank = rank;
  state.currentQuestions = shuffle([...questions[rank]]);
  state.currentIndex = 0;
  state.score = 0;
  state.wrongQuestions = [];
  state.isReview = false;

  const prog = getProgress();
  prog.totalPlays++;
  saveProgress(prog);

  setupQuizMode(rank);
  renderQuestion();
  showScreen('quiz-screen');
}

function startReview() {
  if (state.wrongQuestions.length === 0) return;
  state.currentQuestions = shuffle([...state.wrongQuestions]);
  state.currentIndex = 0;
  state.score = 0;
  state.wrongQuestions = [];
  state.isReview = true;
  renderQuestion();
  showScreen('quiz-screen');
}

function setupQuizMode(rank) {
  const quiz = document.getElementById('quiz-screen');
  quiz.className = 'screen';
  quiz.classList.add(`${rank.toLowerCase()}-mode`);
  document.getElementById('quiz-rank-label').textContent = `${rank}ランク — ${rankName(rank)}`;
}

function rankName(r) {
  if (r === 'S') return '選択問題';
  if (r === 'A') return '穴埋め問題';
  if (r === 'B') return '記述問題';
  return '';
}

// ===== QUESTION RENDER =====
function renderQuestion() {
  const q = state.currentQuestions[state.currentIndex];
  const total = state.currentQuestions.length;
  const current = state.currentIndex + 1;
  state.answered = false;

  // Progress
  document.getElementById('quiz-progress-text').textContent = `${current} / ${total}問`;
  document.getElementById('quiz-score-display').textContent = `${state.score}点`;
  document.getElementById('quiz-progress-fill').style.width = ((current - 1) / total * 100) + '%';

  // Question
  document.getElementById('question-num').textContent = `Q${current}`;
  document.getElementById('question-text').textContent = q.question;

  // Answer area
  const choicesArea = document.getElementById('choices-area');
  const fillArea = document.getElementById('fill-blank-area');
  const feedbackCard = document.getElementById('feedback-card');
  feedbackCard.className = 'feedback-card';
  feedbackCard.innerHTML = '';

  if (q.question_type === 'multiple_choice') {
    choicesArea.style.display = 'flex';
    fillArea.style.display = 'none';
    renderChoices(q);
  } else {
    // fill_blank, text_input, short_answer
    choicesArea.style.display = 'none';
    fillArea.style.display = 'block';
    renderFillBlank(q);
  }
}

function renderChoices(q) {
  const area = document.getElementById('choices-area');
  area.innerHTML = '';
  const labels = ['ア', 'イ', 'ウ', 'エ'];
  q.choices.forEach((choice, i) => {
    const btn = document.createElement('button');
    btn.className = 'choice-btn';
    btn.innerHTML = `<span class="choice-label">${labels[i]}</span><span>${choice}</span>`;
    btn.onclick = () => handleChoice(choice, q, btn);
    area.appendChild(btn);
  });
}

function renderFillBlank(q) {
  const input = document.getElementById('fill-input');
  const answerBtn = document.getElementById('answer-btn');
  input.value = '';
  input.className = 'fill-blank-input';
  input.disabled = false;
  answerBtn.disabled = false;
  answerBtn.textContent = '答え合わせ';
  input.focus();
}

// ===== ANSWER HANDLING =====
function handleChoice(selected, q, btn) {
  if (state.answered) return;
  state.answered = true;

  const correct = selected === q.answer;
  const allBtns = document.querySelectorAll('.choice-btn');

  allBtns.forEach(b => {
    b.disabled = true;
    const text = b.querySelector('span:last-child').textContent;
    if (text === q.answer) b.classList.add('correct');
  });

  if (!correct) {
    btn.classList.add('wrong');
    state.wrongQuestions.push(q);
  } else {
    const pointsPerQ = Math.round(100 / state.currentQuestions.length);
    state.score = Math.min(100, state.score + pointsPerQ);
  }

  showFeedback(correct, q, selected);
}

function handleFillAnswer() {
  if (state.answered) return;
  const q = state.currentQuestions[state.currentIndex];
  const input = document.getElementById('fill-input');
  const userAnswer = input.value.trim();
  if (!userAnswer) return;

  state.answered = true;
  input.disabled = true;
  document.getElementById('answer-btn').disabled = true;

  // Flexible matching for B-rank short answers
  let correct = false;
  if (q.question_type === 'short_answer') {
    // For short answers, check if key terms are present
    const ans = q.answer;
    const keyTerms = ans.replace(/[。、]/g, ' ').split(/\s+/).filter(t => t.length >= 2);
    correct = keyTerms.some(term => userAnswer.includes(term)) || userAnswer === ans;
  } else {
    correct = userAnswer === q.answer;
  }

  input.classList.add(correct ? 'correct' : 'wrong');

  if (!correct) {
    state.wrongQuestions.push(q);
  } else {
    const pointsPerQ = Math.round(100 / state.currentQuestions.length);
    state.score = Math.min(100, state.score + pointsPerQ);
  }

  showFeedback(correct, q, userAnswer);
}

// Enter key on fill-blank
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    const fillArea = document.getElementById('fill-blank-area');
    if (fillArea && fillArea.style.display !== 'none' && !state.answered) {
      handleFillAnswer();
    }
  }
});

// ===== FEEDBACK =====
function showFeedback(correct, q, userAnswer) {
  const card = document.getElementById('feedback-card');
  card.className = 'feedback-card show ' + (correct ? 'correct-fb' : 'wrong-fb');

  let html = `<div class="feedback-result">${correct ? '⭕ 正解！' : '✕ 惜しい！'}</div>`;

  if (!correct && q.question_type !== 'multiple_choice') {
    html += `<div class="wrong-answer-show">✅ 正解：${q.answer}</div>`;
  }

  html += `
    <div class="feedback-section">
      <div class="feedback-section-label">💡 ヒント</div>
      <div class="feedback-section-text">${q.hint}</div>
    </div>
    <div class="feedback-section">
      <div class="feedback-section-label">📖 解説</div>
      <div class="feedback-section-text">${q.explanation}</div>
    </div>
    <button class="btn-next" onclick="nextQuestion()">
      ${state.currentIndex + 1 < state.currentQuestions.length ? '次の問題 →' : '結果を見る 🏁'}
    </button>
  `;

  card.innerHTML = html;
  card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ===== NEXT QUESTION =====
function nextQuestion() {
  state.currentIndex++;
  if (state.currentIndex >= state.currentQuestions.length) {
    showResult();
  } else {
    renderQuestion();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

// ===== RESULT =====
function showResult() {
  const rank = state.currentRank;
  const total = state.currentQuestions.length;
  const wrong = state.wrongQuestions.length;
  const correct = total - wrong;
  const pct = Math.round((correct / total) * 100);

  // Save best score
  const prog = getProgress();
  const prev = prog[rank].best;
  if (pct > prev) prog[rank].best = pct;
  prog[rank].played++;
  saveProgress(prog);

  // Score display
  document.getElementById('result-score').innerHTML = `${pct}<span>点</span>`;
  document.getElementById('result-correct').textContent = correct;
  document.getElementById('result-total').textContent = total;
  document.getElementById('result-wrong').textContent = wrong;

  // Emoji & message
  let emoji = '😢';
  let msg = 'もう一度チャレンジ！';
  if (pct >= 90) { emoji = '🏆'; msg = '完璧！すごい！'; }
  else if (pct >= 80) { emoji = '🎉'; msg = '合格！よくできました！'; }
  else if (pct >= 60) { emoji = '😊'; msg = 'もう少し！あと一息！'; }
  else if (pct >= 40) { emoji = '🤔'; msg = '復習して再挑戦！'; }

  document.getElementById('result-emoji').textContent = emoji;
  document.getElementById('result-message').textContent = msg;

  // Rank label
  document.getElementById('result-rank-label').textContent = `${rank}ランク 結果`;
  document.getElementById('result-rank-label').style.color = rankColor(rank);
  document.getElementById('result-score').style.color = rankColor(rank);

  // Unlock message
  const unlockMsg = document.getElementById('result-unlock-msg');
  if (pct >= 80) {
    let next = '';
    if (rank === 'S' && !isUnlocked('A')) next = '🔓 Aランクが解放されました！';
    else if (rank === 'A' && !isUnlocked('B')) next = '🔓 Bランクが解放されました！';
    else if (rank === 'B') next = '🏆 全ランク制覇！';
    if (next) { unlockMsg.textContent = next; unlockMsg.style.display = 'block'; }
    else { unlockMsg.style.display = 'none'; }
  } else {
    unlockMsg.style.display = 'none';
  }

  // Review button
  const reviewBtn = document.getElementById('btn-review');
  if (wrong > 0) {
    reviewBtn.style.display = 'block';
    reviewBtn.textContent = `復習する（${wrong}問）`;
  } else {
    reviewBtn.style.display = 'none';
  }

  showScreen('result-screen');

  // Check complete
  const newProg = getProgress();
  if (['S', 'A', 'B'].every(r => newProg[r].best >= 80)) {
    setTimeout(showComplete, 600);
  }
}

function rankColor(r) {
  if (r === 'S') return '#2563EB';
  if (r === 'A') return '#EA580C';
  if (r === 'B') return '#DC2626';
  return '#1E293B';
}

// ===== COMPLETE =====
function showComplete() {
  document.getElementById('complete-overlay').classList.add('show');
}

function closeComplete() {
  document.getElementById('complete-overlay').classList.remove('show');
}

// ===== UTILS =====
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function goHome() {
  renderTop();
  showScreen('top-screen');
  window.scrollTo({ top: 0 });
}

function retryRank() {
  startRank(state.currentRank);
}

// ===== START =====
init();
