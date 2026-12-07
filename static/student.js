/**
 * ProctorPulse — Student Portal & Anti-Cheat Engine
 */
const studentApp = (() => {
  let state = {
    sessionToken: null,
    attempt: null,
    quiz: null,
    questions: [],
    currentIndex: 0,
    remainingSeconds: 0,
    timerInterval: null,
    heartbeatInterval: null,
    guardActive: false,
    wakeLock: null,
    baselineWidth: 0,
    baselineHeight: 0,
    lastViolationAt: 0,
    avatarData: '',
  };

  function getDeviceFingerprint() {
    let fp = localStorage.getItem('pp_device_fp');
    if (!fp) {
      const raw = [
        navigator.userAgent,
        navigator.language,
        screen.width + 'x' + screen.height,
        Intl.DateTimeFormat().resolvedOptions().timeZone,
        Math.random().toString(36).slice(2, 10),
      ].join('|');
      let hash = 0;
      for (let i = 0; i < raw.length; i++) {
        hash = (hash << 5) - hash + raw.charCodeAt(i);
        hash |= 0;
      }
      fp = 'DEV-' + Math.abs(hash).toString(16).toUpperCase() + '-' + Date.now().toString(36).slice(-4);
      localStorage.setItem('pp_device_fp', fp);
    }
    return fp;
  }

  function showScreen(screenId) {
    ['studentJoinScreen', 'studentBriefingScreen', 'studentExamScreen', 'studentResultScreen'].forEach((id) => {
      document.getElementById(id).classList.toggle('hidden', id !== screenId);
    });
    document.getElementById('studentView').classList.toggle('exam-wide', screenId === 'studentExamScreen');
  }

  async function joinQuiz(e) {
    e.preventDefault();
    const joinCode = document.getElementById('joinCodeInput').value.trim().toUpperCase();
    const studentName = document.getElementById('studentNameInput').value.trim().toUpperCase();
    const division = document.getElementById('studentDivInput').value.trim().toUpperCase();
    const batch = document.getElementById('studentBatchInput').value.trim().toUpperCase();
    const rollNo = document.getElementById('studentRollInput').value.trim().toUpperCase();
    const btn = document.getElementById('joinSubmitBtn');

    btn.disabled = true;
    try {
      const res = await fetch('/api/student/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          join_code: joinCode,
          student_name: studentName,
          division,
          batch,
          roll_no: rollNo,
          avatar_data: state.avatarData || '',
          device_fingerprint: getDeviceFingerprint(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not join quiz', 'error');
        return;
      }
      loadAttemptPayload(data, true);
    } catch (err) {
      showToast('Network error connecting to quiz server', 'error');
    } finally {
      btn.disabled = false;
    }
  }

  function loadAttemptPayload(data, showBriefingFirst = false) {
    state.sessionToken = data.session_token;
    state.attempt = data.attempt;
    state.quiz = data.quiz;
    state.questions = data.questions;
    state.currentIndex = Math.min(data.attempt.current_question_index || 0, Math.max(0, data.questions.length - 1));
    state.remainingSeconds = data.attempt.remaining_seconds;

    if (data.attempt.status === 'submitted' || data.attempt.status === 'locked') {
      stopProctoring();
      renderResults();
      return;
    }

    if (showBriefingFirst) {
      document.getElementById('briefingQuizTitle').textContent = state.quiz.title;
      document.getElementById('briefingQuizDesc').textContent = state.quiz.description || 'Answer all questions before the timer runs out.';
      document.getElementById('briefingQCount').textContent = state.questions.length;
      document.getElementById('briefingTime').textContent = state.quiz.time_limit_minutes + 'm';
      document.getElementById('briefingStrikes').textContent = state.quiz.max_violations;
      showScreen('studentBriefingScreen');
    } else {
      beginExamSession();
    }
  }

  async function beginExamSession() {
    showScreen('studentExamScreen');
    document.getElementById('topbar').classList.add('hidden');
    renderWatermark();

    // Request Fullscreen & WakeLock (best effort; mobile browsers vary)
    try {
      const el = document.documentElement;
      if (el.requestFullscreen) await el.requestFullscreen();
      else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
    } catch (_) {}

    try {
      if ('wakeLock' in navigator) {
        state.wakeLock = await navigator.wakeLock.request('screen');
      }
    } catch (_) {}

    state.baselineWidth = window.innerWidth;
    state.baselineHeight = window.innerHeight;

    renderQuestion();
    updateStrikeHud();
    startTimer();
    startHeartbeat();
    // Small delay before arming anti-cheat so fullscreen transition doesn't trigger resize/blur
    setTimeout(() => {
      state.guardActive = true;
    }, 900);
  }

  function startTimer() {
    clearInterval(state.timerInterval);
    updateTimerDisplay();
    state.timerInterval = setInterval(() => {
      state.remainingSeconds = Math.max(0, state.remainingSeconds - 1);
      updateTimerDisplay();
      if (state.remainingSeconds <= 0) {
        clearInterval(state.timerInterval);
        submitExam(true);
      }
    }, 1000);
  }

  function updateTimerDisplay() {
    const mins = Math.floor(state.remainingSeconds / 60);
    const secs = state.remainingSeconds % 60;
    const text = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    document.getElementById('timerText').textContent = text;
    const pill = document.getElementById('timerPill');
    pill.classList.toggle('urgent', state.remainingSeconds <= 60);
  }

  function startHeartbeat() {
    clearInterval(state.heartbeatInterval);
    state.heartbeatInterval = setInterval(async () => {
      if (!state.sessionToken) return;
      try {
        const res = await fetch('/api/student/heartbeat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Session-Token': state.sessionToken },
          body: JSON.stringify({ current_question_index: state.currentIndex }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (data.status === 'submitted' || data.status === 'locked') {
          await refreshAttemptAndShowResults();
        }
      } catch (_) {}
    }, 5000);
  }

  function updateStrikeHud() {
    const count = state.attempt?.violation_count || 0;
    const max = state.quiz?.max_violations || 3;
    document.getElementById('strikeCountText').textContent = `${count}/${max}`;
    const pill = document.getElementById('strikePill');
    pill.classList.remove('warn', 'danger');
    if (count >= max - 1 && count > 0) pill.classList.add('danger');
    else if (count > 0) pill.classList.add('warn');
  }

  function renderQuestion() {
    const q = state.questions[state.currentIndex];
    if (!q) return;

    const total = state.questions.length;
    document.getElementById('qNumberLabel').textContent = `Question ${state.currentIndex + 1} of ${total}`;
    document.getElementById('qPointsLabel').textContent = `${q.points} pts`;
    document.getElementById('qPromptText').textContent = q.prompt;

    const answeredCount = state.questions.filter((item) => item.selected_index !== null && item.selected_index !== undefined).length;
    document.getElementById('examProgressFill').style.width = `${Math.round((answeredCount / total) * 100)}%`;

    const list = document.getElementById('optionsList');
    list.innerHTML = '';
    const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
    q.options.forEach((optText, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'option-btn' + (q.selected_index === idx ? ' selected' : '');
      btn.innerHTML = `<span class="opt-letter">${letters[idx] || idx + 1}</span><span>${escapeHtml(optText)}</span>`;
      btn.onclick = () => selectOption(q.id, idx);
      list.appendChild(btn);
    });

    // Dots
    const dots = document.getElementById('qDots');
    dots.innerHTML = '';
    state.questions.forEach((item, idx) => {
      const d = document.createElement('span');
      d.className = 'q-dot' + (idx === state.currentIndex ? ' current' : '') + (item.selected_index !== null && item.selected_index !== undefined ? ' answered' : '');
      d.onclick = () => {
        state.currentIndex = idx;
        renderQuestion();
      };
      dots.appendChild(d);
    });

    // Laptop Question Palette
    const palette = document.getElementById('qPaletteGrid');
    if (palette) {
      palette.innerHTML = '';
      document.getElementById('paletteProgressText').textContent = `${answeredCount}/${total} answered`;
      state.questions.forEach((item, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        const isAns = item.selected_index !== null && item.selected_index !== undefined;
        btn.className = 'palette-btn' + (idx === state.currentIndex ? ' current' : isAns ? ' answered' : '');
        btn.textContent = idx + 1;
        btn.onclick = () => {
          state.currentIndex = idx;
          renderQuestion();
        };
        palette.appendChild(btn);
      });
    }

    document.getElementById('prevQBtn').disabled = state.currentIndex === 0;
    document.getElementById('nextQBtn').disabled = state.currentIndex === total - 1;
  }

  async function selectOption(questionId, selectedIndex) {
    const q = state.questions[state.currentIndex];
    q.selected_index = selectedIndex;
    renderQuestion();

    try {
      const res = await fetch('/api/student/answer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Session-Token': state.sessionToken },
        body: JSON.stringify({
          question_id: questionId,
          selected_index: selectedIndex,
          current_question_index: state.currentIndex,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        if (err.status === 'submitted' || err.status === 'locked') {
          await refreshAttemptAndShowResults();
        }
      }
    } catch (_) {
      showToast('Connection hiccup — retrying save...', 'error');
    }
  }

  async function submitExam(auto = false) {
    if (!auto) {
      const unanswered = state.questions.filter((q) => q.selected_index === null || q.selected_index === undefined).length;
      if (unanswered > 0 && !confirm(`You have ${unanswered} unanswered question(s). Submit anyway?`)) {
        return;
      }
    }
    stopProctoring();
    try {
      const res = await fetch('/api/student/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Session-Token': state.sessionToken },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      loadAttemptPayload(data, false);
    } catch (_) {
      showToast('Failed to submit exam', 'error');
    }
  }

  async function refreshAttemptAndShowResults() {
    stopProctoring();
    try {
      const res = await fetch('/api/student/attempt', {
        headers: { 'X-Session-Token': state.sessionToken },
      });
      if (res.ok) {
        const data = await res.json();
        loadAttemptPayload(data, false);
      }
    } catch (_) {}
  }

  function renderResults() {
    document.getElementById('topbar').classList.remove('hidden');
    document.getElementById('violationOverlay').classList.add('hidden');
    showScreen('studentResultScreen');

    const att = state.attempt;
    const isLocked = att.status === 'locked';
    const score = att.score || 0;
    const maxScore = att.max_score || 1;
    const pct = Math.round((score / maxScore) * 100);

    document.getElementById('resScore').textContent = `${score} / ${maxScore}`;
    document.getElementById('resAccuracy').textContent = `${pct}%`;
    document.getElementById('resViolations').textContent = att.violation_count;

    const hero = document.getElementById('resultHeaderBadge');
    if (isLocked) {
      hero.innerHTML = `<div class="pill-badge warn">🔒 Exam Locked</div><h2>Session Terminated</h2><p class="subtitle">${escapeHtml(att.student_name)} (${escapeHtml(att.student_id)})</p>`;
    } else if (att.violation_count === 0) {
      hero.innerHTML = `<div class="pill-badge"><span class="dot pulse-green"></span> Verified Clean Attempt</div><h2>Exam Submitted!</h2><p class="subtitle">${escapeHtml(att.student_name)} (${escapeHtml(att.student_id)})</p>`;
    } else {
      hero.innerHTML = `<div class="pill-badge warn">⚠️ Flagged (${att.violation_count} Strikes)</div><h2>Exam Submitted</h2><p class="subtitle">${escapeHtml(att.student_name)} (${escapeHtml(att.student_id)})</p>`;
    }

    document.getElementById('lockedNotice').classList.toggle('hidden', !isLocked);

    const rev = document.getElementById('reviewContainer');
    rev.innerHTML = '';
    state.questions.forEach((q, idx) => {
      const div = document.createElement('div');
      div.className = 'review-item ' + (q.is_correct ? 'correct' : 'wrong');
      const yourAns = q.selected_index !== null && q.selected_index !== undefined ? q.options[q.selected_index] : 'No answer';
      const corrAns = q.options[q.correct_index];
      div.innerHTML = `
        <div style="font-weight:700;margin-bottom:6px">Q${idx + 1}. ${escapeHtml(q.prompt)}</div>
        <div style="font-size:0.85rem;color:${q.is_correct ? '#34d399' : '#fca5a5'}">Your answer: ${escapeHtml(yourAns)}</div>
        ${!q.is_correct ? `<div style="font-size:0.85rem;color:#34d399">Correct answer: ${escapeHtml(corrAns)}</div>` : ''}
        ${q.explanation ? `<div style="font-size:0.8rem;color:#9ca3af;margin-top:4px">${escapeHtml(q.explanation)}</div>` : ''}
      `;
      rev.appendChild(div);
    });
  }

  // ---------------- ANTI-CHEAT ENGINE ---------------- //
  async function reportViolation(eventType, details, severity = 'high') {
    if (!state.guardActive || !state.sessionToken) return;
    const now = Date.now();
    // 1.5s debounce so simultaneous blur + visibilitychange counts as 1 strike
    if (now - state.lastViolationAt < 1500) return;
    state.lastViolationAt = now;

    try {
      if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    } catch (_) {}

    try {
      const res = await fetch('/api/student/violation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Session-Token': state.sessionToken },
        body: JSON.stringify({ event_type: eventType, details, severity }),
      });
      const data = await res.json();
      if (state.attempt) state.attempt.violation_count = data.violation_count;
      updateStrikeHud();

      if (data.locked) {
        await refreshAttemptAndShowResults();
        return;
      }

      document.getElementById('violationReasonText').textContent = `${eventType}: ${details}`;
      document.getElementById('violationStrikeBadge').textContent = `Strike ${data.violation_count} of ${data.max_violations}`;
      document.getElementById('violationOverlay').classList.remove('hidden');
    } catch (_) {}
  }

  function stopProctoring() {
    state.guardActive = false;
    clearInterval(state.timerInterval);
    clearInterval(state.heartbeatInterval);
    try {
      if (state.wakeLock) state.wakeLock.release();
    } catch (_) {}
    try {
      if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen();
    } catch (_) {}
  }

  function resetToJoin() {
    stopProctoring();
    state.sessionToken = null;
    state.attempt = null;
    showScreen('studentJoinScreen');
  }

  // Global Anti-Cheat Listeners
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.guardActive) {
      reportViolation('TAB_OR_APP_SWITCH', 'Browser tab hidden or switched to another app', 'critical');
    }
  });

  window.addEventListener('blur', () => {
    if (state.guardActive) {
      reportViolation('WINDOW_FOCUS_LOST', 'Exam window lost focus (notification shade, split app, or Alt-Tab)', 'high');
    }
  });

  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && state.guardActive) {
      reportViolation('FULLSCREEN_EXIT', 'Exited fullscreen exam mode', 'high');
    }
  });

  window.addEventListener('resize', () => {
    if (!state.guardActive || !state.baselineWidth) return;
    const wRatio = window.innerWidth / state.baselineWidth;
    const hRatio = window.innerHeight / state.baselineHeight;
    if (wRatio < 0.72 || hRatio < 0.62) {
      reportViolation('SPLIT_SCREEN_RESIZE', `Viewport shrunk (${window.innerWidth}x${window.innerHeight})`, 'high');
    }
  });

  ['copy', 'cut', 'paste'].forEach((evt) => {
    document.addEventListener(evt, (e) => {
      if (state.guardActive) {
        e.preventDefault();
        reportViolation('CLIPBOARD_BLOCKED', `Attempted ${evt.toUpperCase()} action`, 'medium');
      }
    });
  });

  document.addEventListener('contextmenu', (e) => {
    if (state.guardActive) {
      e.preventDefault();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (!state.guardActive) return;
    const k = e.key.toLowerCase();
    const blockedCombo =
      e.key === 'F12' ||
      e.key === 'PrintScreen' ||
      ((e.ctrlKey || e.metaKey) && ['c', 'v', 'x', 'u', 's', 'p', 'a'].includes(k)) ||
      ((e.ctrlKey || e.metaKey) && e.shiftKey && ['i', 'j', 'c'].includes(k));

    if (blockedCombo) {
      e.preventDefault();
      reportViolation('BLOCKED_SHORTCUT', `Pressed restricted key (${e.key})`, 'high');
      return;
    }

    // Laptop keyboard navigation & answering (when no modifier keys are held)
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!document.getElementById('violationOverlay').classList.contains('hidden')) return;

    const q = state.questions[state.currentIndex];
    if (!q) return;

    if (e.key === 'ArrowLeft' && state.currentIndex > 0) {
      state.currentIndex--;
      renderQuestion();
    } else if (e.key === 'ArrowRight' && state.currentIndex < state.questions.length - 1) {
      state.currentIndex++;
      renderQuestion();
    } else if (['1', '2', '3', '4'].includes(k)) {
      const idx = parseInt(k, 10) - 1;
      if (idx < q.options.length) selectOption(q.id, idx);
    } else if (['a', 'b', 'c', 'd'].includes(k)) {
      const idx = k.charCodeAt(0) - 97;
      if (idx < q.options.length) selectOption(q.id, idx);
    }
  });

  // 3-finger screenshot gesture detection on mobile
  document.addEventListener('touchstart', (e) => {
    if (state.guardActive && e.touches && e.touches.length >= 3) {
      e.preventDefault();
      reportViolation('SCREENSHOT_GESTURE', 'Multi-finger screenshot gesture detected', 'critical');
    }
  }, { passive: false });

  // Auto-uppercase all join form inputs as the user types
  ['joinCodeInput', 'studentNameInput', 'studentDivInput', 'studentBatchInput', 'studentRollInput'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', () => {
        const pos = el.selectionStart;
        el.value = el.value.toUpperCase();
        if (pos !== null) el.setSelectionRange(pos, pos);
      });
    }
  });

  function renderWatermark() {
    const wm = document.getElementById('examWatermark');
    if (!wm || !state.attempt) return;
    const label = `${state.attempt.student_name} • ${state.attempt.student_id}`;
    wm.innerHTML = Array.from({ length: 12 }, () => `<span>${escapeHtml(label)}</span>`).join('');
  }

  function clearAvatar() {
    state.avatarData = '';
    const input = document.getElementById('avatarInput');
    if (input) input.value = '';
    document.getElementById('avatarPreview').innerHTML =
      '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';
    document.getElementById('avatarClearBtn').classList.add('hidden');
  }

  document.getElementById('avatarInput').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 128;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        state.avatarData = canvas.toDataURL('image/jpeg', 0.78);
        document.getElementById('avatarPreview').innerHTML = `<img src="${state.avatarData}" alt="Profile" />`;
        document.getElementById('avatarClearBtn').classList.remove('hidden');
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });

  // Wire UI Buttons
  document.getElementById('joinForm').addEventListener('submit', joinQuiz);
  document.getElementById('startExamBtn').addEventListener('click', beginExamSession);
  document.getElementById('prevQBtn').addEventListener('click', () => {
    if (state.currentIndex > 0) {
      state.currentIndex--;
      renderQuestion();
    }
  });
  document.getElementById('nextQBtn').addEventListener('click', () => {
    if (state.currentIndex < state.questions.length - 1) {
      state.currentIndex++;
      renderQuestion();
    }
  });
  document.getElementById('submitExamBtn').addEventListener('click', () => submitExam(false));
  document.getElementById('dismissViolationBtn').addEventListener('click', async () => {
    document.getElementById('violationOverlay').classList.add('hidden');
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
    } catch (_) {}
  });

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  return { resetToJoin, clearAvatar };
})();
