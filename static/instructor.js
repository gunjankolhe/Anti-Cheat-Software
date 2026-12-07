/**
 * ProctorPulse — Instructor Command Center & Live Proctor
 */
const instructorApp = (() => {
  let pin = sessionStorage.getItem('pp_instructor_pin') || '';
  let selectedQuizId = null;
  let currentQuiz = null;
  let lanBaseUrl = window.location.origin;
  let monitorTimer = null;
  let activeTab = 'proctor';

  function headers() {
    return {
      'Content-Type': 'application/json',
      'X-Instructor-Pin': pin,
    };
  }

  async function init() {
    if (!pin) {
      document.getElementById('instructorAuthScreen').classList.remove('hidden');
      document.getElementById('instructorDashboard').classList.add('hidden');
      return;
    }
    const ok = await verifyPin(pin);
    if (!ok) {
      pin = '';
      sessionStorage.removeItem('pp_instructor_pin');
      document.getElementById('instructorAuthScreen').classList.remove('hidden');
      document.getElementById('instructorDashboard').classList.add('hidden');
      return;
    }
    document.getElementById('instructorAuthScreen').classList.add('hidden');
    document.getElementById('instructorDashboard').classList.remove('hidden');
    await loadServerInfo();
    await loadQuizzes();
  }

  async function verifyPin(candidate) {
    try {
      const res = await fetch('/api/instructor/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: candidate }),
      });
      return res.ok;
    } catch (_) {
      return false;
    }
  }

  async function loadServerInfo() {
    try {
      const res = await fetch('/api/server-info');
      const data = await res.json();
      lanBaseUrl = data.join_base_url;
      document.getElementById('lanUrlBanner').innerHTML =
        `Students (Phones & Laptops) on same Wi-Fi join at: <code style="color:#06b6d4;font-weight:700">${lanBaseUrl}/</code>`;
    } catch (_) {}
  }

  async function loadQuizzes() {
    const res = await fetch('/api/instructor/quizzes', { headers: headers() });
    if (!res.ok) return;
    const quizzes = await res.json();
    const container = document.getElementById('quizListContainer');
    container.innerHTML = '';

    if (quizzes.length === 0) {
      container.innerHTML = '<p class="subtitle">No quizzes yet. Click "+ New Quiz".</p>';
      return;
    }

    quizzes.forEach((q) => {
      const div = document.createElement('div');
      div.className = 'quiz-item' + (q.id === selectedQuizId ? ' active' : '');
      div.innerHTML = `
        <div class="quiz-item-top">
          <span class="status-pill ${q.status}">${q.status}</span>
          <div style="display:flex;align-items:center;gap:6px">
            <span style="font-family:var(--mono);color:#a5b4fc">${q.join_code}</span>
            <button type="button" class="icon-btn" style="width:24px;height:24px;font-size:0.75rem;color:#fca5a5" title="Delete quiz" onclick="event.stopPropagation(); instructorApp.deleteQuiz(${q.id}, '${escapeHtml(q.title).replace(/'/g, "\\'")}')">✕</button>
          </div>
        </div>
        <div class="quiz-item-title">${escapeHtml(q.title)}</div>
        <div class="quiz-item-meta">${q.question_count} Qs · ${q.attempt_count} students · ${q.violation_count} alerts</div>
      `;
      div.onclick = () => selectQuiz(q.id);
      container.appendChild(div);
    });

    if (!selectedQuizId && quizzes.length > 0) {
      selectQuiz(quizzes[0].id);
    }
  }

  async function selectQuiz(quizId) {
    selectedQuizId = quizId;
    document.getElementById('noQuizSelected').classList.add('hidden');
    document.getElementById('quizWorkspace').classList.remove('hidden');

    // Highlight sidebar
    loadQuizzesHighlight();
    await loadQuizDetails();
    await refreshMonitor();

    clearInterval(monitorTimer);
    monitorTimer = setInterval(() => {
      if (selectedQuizId && !document.getElementById('instructorDashboard').classList.contains('hidden')) {
        refreshMonitor();
      }
    }, 2000);
  }

  function loadQuizzesHighlight() {
    // Re-render happens on loadQuizzes; quick visual sync
    const items = document.querySelectorAll('.quiz-item');
    items.forEach((el) => el.classList.remove('active'));
  }

  async function loadQuizDetails() {
    if (!selectedQuizId) return;
    const res = await fetch(`/api/instructor/quizzes/${selectedQuizId}/details`, { headers: headers() });
    if (!res.ok) return;
    const data = await res.json();
    currentQuiz = data.quiz;

    document.getElementById('wsTitle').textContent = currentQuiz.title;
    document.getElementById('wsJoinCode').textContent = 'CODE: ' + currentQuiz.join_code;
    document.getElementById('wsMeta').textContent =
      `${currentQuiz.time_limit_minutes} min · Max ${currentQuiz.max_violations} strikes · ${data.questions.length} questions`;

    const statusPill = document.getElementById('wsStatusPill');
    statusPill.textContent = currentQuiz.status.toUpperCase();
    statusPill.className = `status-pill ${currentQuiz.status}`;

    document.getElementById('btnGoLive').classList.toggle('hidden', currentQuiz.status === 'live');
    document.getElementById('btnEndQuiz').classList.toggle('hidden', currentQuiz.status !== 'live');

    renderQuestionBank(data.questions);
  }

  function renderQuestionBank(questions) {
    document.getElementById('qBankCount').textContent = questions.length;
    const list = document.getElementById('questionBankList');
    list.innerHTML = '';
    if (questions.length === 0) {
      list.innerHTML = '<p class="subtitle">No questions added yet.</p>';
      return;
    }
    questions.forEach((q, idx) => {
      const div = document.createElement('div');
      div.className = 'qbank-item';
      const optsHtml = q.options
        .map((o, i) => `<li class="${i === q.correct_index ? 'is-correct' : ''}">${escapeHtml(o)}</li>`)
        .join('');
      div.innerHTML = `
        <div class="qbank-head">
          <strong>Q${idx + 1}. ${escapeHtml(q.prompt)} <span style="color:var(--accent);font-size:0.78rem">(${q.points} pts)</span></strong>
          <button class="btn btn-danger btn-sm" onclick="instructorApp.deleteQuestion(${q.id})">Delete</button>
        </div>
        <ol class="qbank-opts" type="A">${optsHtml}</ol>
      `;
      list.appendChild(div);
    });
  }

  async function refreshMonitor() {
    if (!selectedQuizId) return;
    const res = await fetch(`/api/instructor/quizzes/${selectedQuizId}/monitor`, { headers: headers() });
    if (!res.ok) return;
    const data = await res.json();

    const attempts = data.attempts;
    const violations = data.violations;

    const activeCount = attempts.filter((a) => a.status === 'in_progress').length;
    const submittedCount = attempts.filter((a) => a.status === 'submitted').length;
    const lockedCount = attempts.filter((a) => a.status === 'locked').length;

    document.getElementById('kpiActive').textContent = activeCount;
    document.getElementById('kpiSubmitted').textContent = submittedCount;
    document.getElementById('kpiLocked').textContent = lockedCount;
    document.getElementById('kpiViolations').textContent = violations.length;

    // Roster table
    const tbody = document.getElementById('rosterTableBody');
    tbody.innerHTML = '';
    if (attempts.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" style="color:var(--text-muted);text-align:center;padding:20px">Waiting for students to join...</td></tr>';
    } else {
      attempts.forEach((a) => {
        const tr = document.createElement('tr');
        const statusBadge =
          a.status === 'locked'
            ? '<span class="status-pill ended" style="color:#fca5a5;border-color:#ef4444">LOCKED</span>'
            : a.status === 'submitted'
            ? '<span class="status-pill live">SUBMITTED</span>'
            : `<span class="status-pill draft">${a.is_online ? '● LIVE' : 'IDLE'}</span>`;

        const deleteBtn = `<button class="btn btn-danger btn-sm" onclick="instructorApp.deleteAttempt(${a.id}, '${escapeHtml(a.student_name).replace(/'/g, "\\'")}')">Delete</button>`;

        const actionBtns =
          a.status === 'locked'
            ? `<button class="btn btn-success btn-sm" onclick="instructorApp.attemptAction(${a.id}, 'unlock')">Unlock</button> ${deleteBtn}`
            : a.status === 'in_progress'
            ? `<button class="btn btn-ghost btn-sm" onclick="instructorApp.attemptAction(${a.id}, 'force_submit')">Submit</button>
               <button class="btn btn-danger btn-sm" onclick="instructorApp.attemptAction(${a.id}, 'lock')">Lock</button>
               ${deleteBtn}`
            : deleteBtn;

        const initials = (a.student_name || '?')
          .split(' ')
          .map((p) => p[0])
          .join('')
          .slice(0, 2)
          .toUpperCase();
        const avatarHtml = a.avatar_data
          ? `<img src="${a.avatar_data}" class="roster-avatar" alt="" />`
          : `<div class="roster-initials">${escapeHtml(initials)}</div>`;

        tr.innerHTML = `
          <td>
            <div class="roster-student">
              ${avatarHtml}
              <div>
                <strong>${escapeHtml(a.student_name)}</strong><br>
                <span style="font-size:0.75rem;color:var(--text-muted)">${escapeHtml(a.student_id)}</span>
              </div>
            </div>
          </td>
          <td>${statusBadge}</td>
          <td>${a.answered_count}/${a.total_questions}</td>
          <td style="font-family:var(--mono);color:${a.violation_count > 0 ? '#ef4444' : '#9ca3af'}">${a.violation_count}/${data.quiz.max_violations}</td>
          <td style="font-family:var(--mono)">${a.score}/${a.max_score}</td>
          <td>${actionBtns}</td>
        `;
        tbody.appendChild(tr);
      });
    }

    // Violation Feed
    const feed = document.getElementById('violationFeedList');
    feed.innerHTML = '';
    if (violations.length === 0) {
      feed.innerHTML = '<p class="subtitle">No anti-cheat violations detected yet.</p>';
    } else {
      violations.forEach((v) => {
        const div = document.createElement('div');
        div.className = 'v-item';
        const timeStr = new Date(v.created_at).toLocaleTimeString();
        div.innerHTML = `
          <div class="v-item-top">
            <span>${escapeHtml(v.student_name)} (${escapeHtml(v.student_id)})</span>
            <span class="v-item-time">${timeStr}</span>
          </div>
          <div><strong>${escapeHtml(v.event_type)}</strong> — ${escapeHtml(v.details)}</div>
        `;
        feed.appendChild(div);
      });
    }

    // Analytics with per-student breakdown
    const aList = document.getElementById('analyticsList');
    aList.innerHTML = '';
    data.question_stats.forEach((s, idx) => {
      const pct = s.total_answers > 0 ? Math.round((s.correct_answers / s.total_answers) * 100) : 0;
      const rightList = s.correct_students || [];
      const wrongList = s.wrong_students || [];
      const rightChips = rightList.length
        ? rightList.map((st) => `<span class="stu-chip right">${escapeHtml(st.student_name)} (${escapeHtml(st.roll_no || st.student_id)})</span>`).join('')
        : '<span class="subtitle" style="font-size:0.75rem;margin:0">None</span>';
      const wrongChips = wrongList.length
        ? wrongList.map((st) => `<span class="stu-chip wrong">${escapeHtml(st.student_name)} (${escapeHtml(st.roll_no || st.student_id)})</span>`).join('')
        : '<span class="subtitle" style="font-size:0.75rem;margin:0">None</span>';

      const div = document.createElement('div');
      div.className = 'qbank-item';
      div.style.marginBottom = '12px';
      div.innerHTML = `
        <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:6px;flex-wrap:wrap">
          <strong>Q${idx + 1}. ${escapeHtml(s.prompt)}</strong>
          <span style="font-family:var(--mono);color:var(--accent)">${pct}% (${s.correct_answers}/${s.total_answers})</span>
        </div>
        <div class="progress-track" style="margin:0"><div class="progress-fill" style="width:${pct}%"></div></div>
        <div class="analytics-breakdown">
          <div class="breakdown-col right">
            <strong style="color:#34d399">✓ Answered Correctly (${rightList.length})</strong>
            <div class="stu-chips">${rightChips}</div>
          </div>
          <div class="breakdown-col wrong">
            <strong style="color:#fca5a5">✕ Answered Wrong (${wrongList.length})</strong>
            <div class="stu-chips">${wrongChips}</div>
          </div>
        </div>
      `;
      aList.appendChild(div);
    });
  }

  async function attemptAction(attemptId, action) {
    const res = await fetch(`/api/instructor/attempts/${attemptId}/action`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      showToast(`Action '${action}' applied`, 'success');
      refreshMonitor();
    }
  }

  async function deleteAttempt(attemptId, studentName) {
    if (!confirm(`Delete ${studentName}'s attempt? They will be able to re-attempt the quiz.`)) {
      return;
    }
    const res = await fetch(`/api/instructor/attempts/${attemptId}`, {
      method: 'DELETE',
      headers: headers(),
    });
    if (res.ok) {
      showToast(`Deleted ${studentName}'s attempt — they can now re-attempt`, 'success');
      refreshMonitor();
    } else {
      showToast('Failed to delete student attempt', 'error');
    }
  }

  async function setQuizStatus(status) {
    if (!selectedQuizId) return;
    const res = await fetch(`/api/instructor/quizzes/${selectedQuizId}/status`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      showToast(`Quiz is now ${status.toUpperCase()}`, 'success');
      await loadQuizDetails();
      await loadQuizzes();
    }
  }

  async function deleteQuestion(qId) {
    const res = await fetch(`/api/instructor/questions/${qId}`, {
      method: 'DELETE',
      headers: headers(),
    });
    if (res.ok) {
      showToast('Question deleted', 'info');
      await loadQuizDetails();
      await loadQuizzes();
    }
  }

  async function deleteQuiz(quizId, title) {
    if (!confirm(`Delete quiz "${title}" and all its questions & student results?`)) {
      return;
    }
    const res = await fetch(`/api/instructor/quizzes/${quizId}`, {
      method: 'DELETE',
      headers: headers(),
    });
    if (res.ok) {
      showToast('Quiz deleted', 'info');
      if (selectedQuizId === quizId) {
        selectedQuizId = null;
        currentQuiz = null;
        clearInterval(monitorTimer);
        document.getElementById('quizWorkspace').classList.add('hidden');
        document.getElementById('noQuizSelected').classList.remove('hidden');
      }
      await loadQuizzes();
    } else {
      showToast('Failed to delete quiz', 'error');
    }
  }

  function deleteSelectedQuiz() {
    if (!currentQuiz) return;
    deleteQuiz(currentQuiz.id, currentQuiz.title);
  }

  async function uploadQuestionFile() {
    if (!selectedQuizId) return;
    const input = document.getElementById('questionFileInput');
    const file = input?.files?.[0];
    if (!file) {
      showToast('Please select a .docx, .xlsx, or .csv file first', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await fetch(`/api/instructor/quizzes/${selectedQuizId}/import-file`, {
          method: 'POST',
          headers: headers(),
          body: JSON.stringify({
            filename: file.name,
            content_base64: reader.result,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          showToast(data.error || 'File import failed', 'error');
          return;
        }
        input.value = '';
        showToast(`Imported ${data.inserted_count} questions from ${file.name}!`, 'success');
        await loadQuizDetails();
        await loadQuizzes();
      } catch (_) {
        showToast('Network error uploading file', 'error');
      }
    };
    reader.readAsDataURL(file);
  }

  function openPasswordModal() {
    document.getElementById('changePasswordModal').classList.remove('hidden');
  }

  function closePasswordModal() {
    document.getElementById('changePasswordModal').classList.add('hidden');
  }

  async function bulkImportQuestions() {
    if (!selectedQuizId) return;
    const raw = document.getElementById('bulkJsonInput').value.trim();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      const res = await fetch(`/api/instructor/quizzes/${selectedQuizId}/questions`, {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({ questions: parsed }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Import failed', 'error');
        return;
      }
      document.getElementById('bulkJsonInput').value = '';
      showToast(`Imported ${data.inserted_ids.length} questions!`, 'success');
      await loadQuizDetails();
      await loadQuizzes();
    } catch (e) {
      showToast('Invalid JSON format', 'error');
    }
  }

  function switchTab(tab) {
    activeTab = tab;
    ['proctor', 'questions', 'analytics'].forEach((t) => {
      document.getElementById('tab' + capitalize(t)).classList.toggle('hidden', t !== tab);
      document.getElementById('tab' + capitalize(t) + 'Btn').classList.toggle('active', t === tab);
    });
  }

  function showQrModal() {
    if (!currentQuiz) return;
    const joinUrl = `${lanBaseUrl}/?code=${currentQuiz.join_code}`;
    document.getElementById('qrUrlText').textContent = joinUrl;
    document.getElementById('qrRoomCodeText').textContent = currentQuiz.join_code;
    document.getElementById('qrCodeBox').innerHTML = QRGen.toSvg(joinUrl, 210);
    document.getElementById('qrModal').classList.remove('hidden');
  }

  function closeQrModal() {
    document.getElementById('qrModal').classList.add('hidden');
  }

  function copyJoinUrl() {
    const url = document.getElementById('qrUrlText').textContent;
    if (!url) return;
    navigator.clipboard?.writeText(url).then(() => {
      showToast('Join link copied!', 'success');
    }).catch(() => {
      showToast('Copy failed — select URL manually', 'error');
    });
  }

  function openCreateQuizModal() {
    document.getElementById('createQuizModal').classList.remove('hidden');
  }

  function closeCreateQuizModal() {
    document.getElementById('createQuizModal').classList.add('hidden');
  }

  async function exportCsv() {
    if (!selectedQuizId) return;
    const res = await fetch(`/api/instructor/quizzes/${selectedQuizId}/export`, { headers: headers() });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quiz_${currentQuiz.join_code}_results.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function logout() {
    pin = '';
    sessionStorage.removeItem('pp_instructor_pin');
    clearInterval(monitorTimer);
    init();
  }

  document.getElementById('changePasswordForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const cur = document.getElementById('curPasswordInput').value.trim();
    const nw = document.getElementById('newPasswordInput').value.trim();
    const cf = document.getElementById('confirmPasswordInput').value.trim();
    if (cur !== pin) {
      showToast('Current password is incorrect', 'error');
      return;
    }
    if (nw !== cf) {
      showToast('New passwords do not match', 'error');
      return;
    }
    const res = await fetch('/api/instructor/change-password', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({ new_password: nw }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Could not update password', 'error');
      return;
    }
    pin = nw;
    sessionStorage.setItem('pp_instructor_pin', pin);
    document.getElementById('changePasswordForm').reset();
    closePasswordModal();
    showToast('Instructor password updated!', 'success');
  });

  // Event Listeners
  document.getElementById('instructorPinForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const candidate = document.getElementById('instructorPinInput').value.trim();
    if (await verifyPin(candidate)) {
      pin = candidate;
      sessionStorage.setItem('pp_instructor_pin', pin);
      document.getElementById('instructorPinInput').value = '';
      init();
    } else {
      showToast('Incorrect PIN', 'error');
    }
  });

  document.getElementById('createQuizForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await fetch('/api/instructor/quizzes', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({
        title: document.getElementById('newQuizTitle').value.trim(),
        description: document.getElementById('newQuizDesc').value.trim(),
        time_limit_minutes: parseInt(document.getElementById('newQuizTime').value, 10),
        max_violations: parseInt(document.getElementById('newQuizStrikes').value, 10),
        shuffle_questions: document.getElementById('newQuizShuffleQ').checked,
        shuffle_options: document.getElementById('newQuizShuffleO').checked,
      }),
    });
    if (res.ok) {
      const created = await res.json();
      closeCreateQuizModal();
      document.getElementById('createQuizForm').reset();
      showToast('Quiz created!', 'success');
      selectedQuizId = created.id;
      await loadQuizzes();
      await selectQuiz(created.id);
      switchTab('questions');
    }
  });

  document.getElementById('addQuestionForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!selectedQuizId) return;
    const options = [
      document.getElementById('opt0').value.trim(),
      document.getElementById('opt1').value.trim(),
      document.getElementById('opt2').value.trim(),
      document.getElementById('opt3').value.trim(),
    ];
    const res = await fetch(`/api/instructor/quizzes/${selectedQuizId}/questions`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({
        prompt: document.getElementById('qPromptInput').value.trim(),
        options,
        correct_index: parseInt(document.getElementById('qCorrectSelect').value, 10),
        points: parseInt(document.getElementById('qPointsInput').value, 10),
        explanation: document.getElementById('qExplanationInput').value.trim(),
      }),
    });
    if (res.ok) {
      document.getElementById('addQuestionForm').reset();
      showToast('Question added', 'success');
      await loadQuizDetails();
      await loadQuizzes();
    }
  });

  function capitalize(s) {
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  return {
    init,
    loadQuizzes,
    selectQuiz,
    setQuizStatus,
    deleteQuestion,
    deleteQuiz,
    deleteSelectedQuiz,
    uploadQuestionFile,
    openPasswordModal,
    closePasswordModal,
    bulkImportQuestions,
    attemptAction,
    deleteAttempt,
    switchTab,
    showQrModal,
    closeQrModal,
    copyJoinUrl,
    openCreateQuizModal,
    closeCreateQuizModal,
    exportCsv,
    logout,
  };
})();
