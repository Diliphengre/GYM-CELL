/* 3D Exercise Library (Dilip, 2027-01-01).
   Existing My Trainer stays untouched: this renders in its own box below
   trainerBox, so the 25-second app refresh never destroys the 3D player.
   Heavy player/catalogue chunks load only after the member opens it. */
(function () {
  'use strict';
  var PLAYER_PARTS = 10;
  var CATALOG_PARTS = 3;
  var DATA_BASE = '/exercise3d-data';
  var DATA_FALLBACK = 'https://cihataykas.github.io/talktofit-3d-exercises';
  var CATEGORIES = [
    ['all', 'All', null],
    ['chest', 'Chest', ['Chest']],
    ['back', 'Back', ['Lats', 'Upper Back', 'Lower Back', 'Traps']],
    ['legs', 'Legs', ['Quads', 'Hamstrings', 'Glutes', 'Calves', 'Adductors', 'Abductors', 'Hip Flexors', 'Tibialis']],
    ['arms', 'Arms', ['Biceps', 'Triceps', 'Forearms']],
    ['shoulders', 'Shoulders', ['Front Delts', 'Side Delts', 'Rear Delts']],
    ['core', 'Core', ['Core', 'Obliques']]
  ];
  var state = {
    open: false, loading: false, loaded: false, exercises: [], shown: [],
    category: 'chest', query: '', limit: 40, sex: 'male', current: null,
    player: null, playerCtor: null, speed: 1, wrong: false, mistake: null,
    muscle: 0, wasPlaying: false, dataBase: DATA_BASE, loadToken: 0
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function root() { return document.getElementById('exercise3dBox'); }
  function byId(id) { return document.getElementById(id); }

  function shell() {
    return '<div class="card ex3d-card" data-no-swipe>' +
      '<div class="ex3d-head"><span class="ex3d-new">NEW</span><div>' +
      '<h3>3D Exercise Library</h3>' +
      '<p class="ex3d-sub">684 exercises • Male / Female • Learn correct form</p></div></div>' +
      (state.open ? bodyHtml() :
        '<button class="btn ex3d-open" id="ex3dOpen" type="button">Open 3D Library</button>' +
        '<p class="ex3d-note">The 3D player loads only when you open it, so My Trainer stays fast.</p>') +
      '</div>';
  }

  function bodyHtml() {
    return '<div class="ex3d-body">' +
      '<div class="ex3d-search"><span aria-hidden="true">⌕</span>' +
      '<input id="ex3dSearch" type="search" autocomplete="off" placeholder="Search exercise… e.g. Bench Press" aria-label="Search exercise" value="' + esc(state.query) + '"></div>' +
      '<div class="ex3d-chips" role="group" aria-label="Muscle group">' +
      CATEGORIES.map(function (c) {
        return '<button type="button" class="ex3d-chip' + (state.category === c[0] ? ' on' : '') + '" data-ex3d-cat="' + c[0] + '" aria-pressed="' + (state.category === c[0]) + '">' + c[1] + '</button>';
      }).join('') + '</div>' +
      '<p class="ex3d-count" id="ex3dCount" role="status"></p>' +
      '<div class="ex3d-segment" role="group" aria-label="Body">' +
      '<button type="button" data-ex3d-sex="male" aria-pressed="' + (state.sex === 'male') + '" class="' + (state.sex === 'male' ? 'on' : '') + '">♂ Male</button>' +
      '<button type="button" data-ex3d-sex="female" aria-pressed="' + (state.sex === 'female') + '" class="' + (state.sex === 'female' ? 'on' : '') + '">♀ Female</button></div>' +
      '<div class="ex3d-stage" id="ex3dStage">' +
      '<span class="ex3d-badge">3D</span><span class="ex3d-drag">Drag to rotate</span>' +
      '<canvas id="ex3dCanvas" aria-label="3D exercise. Drag to rotate."></canvas>' +
      '<div class="ex3d-loading" id="ex3dLoading"><div><div class="ex3d-spinner"></div><span id="ex3dLoadingText">Loading 3D library…</span></div></div>' +
      '<div class="ex3d-controls"><button type="button" class="ex3d-play" id="ex3dPlay" aria-label="Pause">❚❚</button>' +
      '<div class="ex3d-now"><b id="ex3dNowName">Barbell Bench Press</b><small id="ex3dNowMeta">Chest</small></div>' +
      '<div class="ex3d-speed" role="group" aria-label="Speed">' +
      '<button type="button" data-ex3d-speed="0.5" aria-pressed="' + (state.speed === 0.5) + '" class="' + (state.speed === 0.5 ? 'on' : '') + '">0.5×</button>' +
      '<button type="button" data-ex3d-speed="1" aria-pressed="' + (state.speed === 1) + '" class="' + (state.speed === 1 ? 'on' : '') + '">1×</button></div></div></div>' +
      '<input class="ex3d-seek" id="ex3dSeek" type="range" min="0" max="100" value="0" aria-label="Exercise frame">' +
      '<div class="ex3d-muscles" id="ex3dMuscles" aria-label="Working muscles"></div>' +
      '<div class="ex3d-segment" role="group" aria-label="Form">' +
      '<button type="button" id="ex3dCorrect" class="ex3d-correct' + (!state.wrong ? ' on' : '') + '" aria-pressed="' + (!state.wrong) + '">✓ Correct form</button>' +
      '<button type="button" id="ex3dWrong" class="ex3d-wrong' + (state.wrong ? ' on' : '') + '" aria-pressed="' + state.wrong + '">✕ Common mistake</button></div>' +
      '<div class="ex3d-mistakes" id="ex3dMistakes" aria-label="Common mistakes"></div>' +
      '<div class="ex3d-error" id="ex3dError" hidden></div>' +
      '<div class="ex3d-list" id="ex3dList"></div>' +
      '<button type="button" class="btn small grey ex3d-more" id="ex3dMore" hidden>Show more exercises</button>' +
      '<p class="ex3d-note">Start light and stop if you feel sharp pain. Muscle colours are a guide, not a measurement. ' +
      '<a href="exercise3d-licenses.txt" target="_blank" rel="noopener">3D library licenses</a></p>' +
      '</div>';
  }

  function render() {
    var box = root();
    if (!box) return;
    box.innerHTML = shell();
    bind();
    if (state.open && state.loaded) { applyFilter(false); renderCurrentMeta(); }
  }

  function bind() {
    var open = byId('ex3dOpen');
    if (open) open.onclick = openLibrary;
    var search = byId('ex3dSearch');
    if (search) search.oninput = function () {
      state.query = search.value;
      state.limit = 40;
      applyFilter(true);
    };
    document.querySelectorAll('[data-ex3d-cat]').forEach(function (b) {
      b.onclick = function () {
        state.category = b.dataset.ex3dCat;
        state.limit = 40;
        document.querySelectorAll('[data-ex3d-cat]').forEach(function (x) {
          var on = x === b;
          x.classList.toggle('on', on);
          x.setAttribute('aria-pressed', String(on));
        });
        applyFilter(true);
      };
    });
    document.querySelectorAll('[data-ex3d-sex]').forEach(function (b) {
      b.onclick = function () {
        if (state.sex === b.dataset.ex3dSex || !state.current) return;
        state.sex = b.dataset.ex3dSex;
        document.querySelectorAll('[data-ex3d-sex]').forEach(function (x) {
          var on = x.dataset.ex3dSex === state.sex;
          x.classList.toggle('on', on);
          x.setAttribute('aria-pressed', String(on));
        });
        loadCurrent();
      };
    });
    document.querySelectorAll('[data-ex3d-speed]').forEach(function (b) {
      b.onclick = function () {
        state.speed = Number(b.dataset.ex3dSpeed);
        if (state.player) state.player.speed = state.speed;
        document.querySelectorAll('[data-ex3d-speed]').forEach(function (x) {
          var on = Number(x.dataset.ex3dSpeed) === state.speed;
          x.classList.toggle('on', on);
          x.setAttribute('aria-pressed', String(on));
        });
      };
    });
    var play = byId('ex3dPlay');
    if (play) play.onclick = togglePlay;
    var seek = byId('ex3dSeek');
    if (seek) seek.oninput = function () {
      if (!state.player || !state.player.frames) return;
      state.player.pause();
      state.player.seek(Math.round(Number(seek.value) / 100 * (state.player.frames - 1)));
      syncPlay();
    };
    var correct = byId('ex3dCorrect'), wrong = byId('ex3dWrong');
    if (correct) correct.onclick = function () { setForm(false); };
    if (wrong) wrong.onclick = function () { setForm(true); };
    var more = byId('ex3dMore');
    if (more) more.onclick = function () { state.limit += 40; renderList(); };
  }

  function fetchParts(prefix, count) {
    var jobs = [];
    for (var i = 0; i < count; i++) {
      jobs.push(fetch(prefix + i + '.txt?v=1').then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.text();
      }));
    }
    return Promise.all(jobs).then(function (parts) { return parts.join(''); });
  }

  function loadCatalog() {
    return fetchParts('exercise3d-catalog-', CATALOG_PARTS).then(function (text) {
      var packed = JSON.parse(text);
      var muscles = packed[0];
      state.exercises = packed[1].map(function (e) {
        return {
          id: e[0], name: e[1],
          muscles: e[2].map(function (m) { return { name: muscles[m[0]], share: m[1] }; }),
          mistakes: e[3].map(function (m) { return { id: m[0], label: m[1], region: m[2] }; }),
          frames: e[4]
        };
      });
    });
  }

  function loadPlayerCtor() {
    if (state.playerCtor) return Promise.resolve(state.playerCtor);
    return fetchParts('exercise3d-player-', PLAYER_PARTS).then(function (code) {
      var factory = new Function(code + '\nreturn Exercise3DPlayer;');
      var bundle = factory();
      state.playerCtor = bundle.ExercisePlayer;
      if (!state.playerCtor) throw new Error('3D player unavailable');
      return state.playerCtor;
    });
  }

  function setLoading(on, text) {
    var el = byId('ex3dLoading');
    if (!el) return;
    el.hidden = !on;
    if (text && byId('ex3dLoadingText')) byId('ex3dLoadingText').textContent = text;
  }
  function setError(text) {
    var el = byId('ex3dError');
    if (!el) return;
    if (!text) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    el.innerHTML = esc(text) + '<br><button type="button" class="btn small" id="ex3dRetry">Try again</button>';
    byId('ex3dRetry').onclick = function () {
      setError('');
      if (!state.loaded) { state.open = false; render(); openLibrary(); }
      else loadCurrent();
    };
  }

  function openLibrary() {
    if (state.loading) return;
    state.open = true;
    state.loading = true;
    render();
    setLoading(true, 'Loading 684 exercises…');
    Promise.all([loadCatalog(), loadPlayerCtor()]).then(function (result) {
      var Ctor = result[1];
      var canvas = byId('ex3dCanvas');
      if (!canvas) return;
      try {
        state.player = new Ctor(canvas, {
          data: state.dataBase,
          accent: 0xff5a4e,
          background: null,
          onFrame: function (frame) {
            var seek = byId('ex3dSeek');
            if (seek && state.player && state.player.frames > 1 && document.activeElement !== seek) {
              seek.value = String(Math.round(frame / (state.player.frames - 1) * 100));
            }
          },
          onMuscle: function (hit) { pickMuscle(hit === state.muscle ? 0 : hit); }
        });
      } catch (e) {
        throw new Error('WebGL is not available on this device/browser.');
      }
      state.player.speed = state.speed;
      state.loaded = true;
      state.current = state.exercises.find(function (e) { return e.id === 'barbell-bench-press'; }) || state.exercises[0];
      applyFilter(false);
      watchVisibility();
      return loadCurrent();
    }).catch(function (err) {
      console.error(err);
      setLoading(false);
      setError('3D library could not be loaded. Check your internet and try again.');
    }).finally(function () { state.loading = false; });
  }

  function categoryMuscles() {
    var found = CATEGORIES.find(function (c) { return c[0] === state.category; });
    return found ? found[2] : null;
  }
  function applyFilter(keepCurrent) {
    var words = state.query.toLowerCase().split(/\s+/).filter(Boolean);
    var allowed = categoryMuscles();
    state.shown = state.exercises.filter(function (e) {
      var inCategory = !allowed || e.muscles.some(function (m) { return allowed.indexOf(m.name) >= 0; });
      var matches = words.every(function (w) {
        return e.name.toLowerCase().indexOf(w) >= 0 ||
          e.muscles.some(function (m) { return m.name.toLowerCase().indexOf(w) >= 0; });
      });
      return inCategory && matches;
    });
    if (allowed) {
      state.shown.sort(function (a, b) {
        function share(e) {
          return Math.max.apply(null, e.muscles.filter(function (m) { return allowed.indexOf(m.name) >= 0; }).map(function (m) { return m.share; }).concat([0]));
        }
        return share(b) - share(a);
      });
    }
    if (words.length) {
      state.shown.sort(function (a, b) {
        function byName(e) { return words.every(function (w) { return e.name.toLowerCase().indexOf(w) >= 0; }); }
        return Number(byName(b)) - Number(byName(a));
      });
    }
    var count = byId('ex3dCount');
    if (count) count.textContent = state.shown.length === 1 ? '1 exercise' : state.shown.length + ' exercises';
    renderList();
    if (!keepCurrent) renderCurrentMeta();
  }

  function renderList() {
    var list = byId('ex3dList');
    if (!list) return;
    var items = state.shown.slice(0, state.limit);
    list.innerHTML = items.length ? items.map(function (e) {
      var meta = e.muscles.slice(0, 2).map(function (m) { return m.name; }).join(' • ') +
        (e.mistakes.length ? ' • ' + e.mistakes.length + ' common mistakes' : '');
      return '<button type="button" class="ex3d-item' + (state.current && state.current.id === e.id ? ' on' : '') +
        '" data-ex3d-id="' + esc(e.id) + '" aria-current="' + Boolean(state.current && state.current.id === e.id) + '">' +
        '<span class="ex3d-thumb" aria-hidden="true">🏋️</span>' +
        '<span class="ex3d-item-main"><b>' + esc(e.name) + '</b><small>' + esc(meta) + '</small></span>' +
        '<span class="ex3d-item-play" aria-hidden="true">▶</span></button>';
    }).join('') : '<p class="muted">No exercise found. Try another name or muscle.</p>';
    list.querySelectorAll('[data-ex3d-id]').forEach(function (b) {
      b.onclick = function () {
        var next = state.exercises.find(function (e) { return e.id === b.dataset.ex3dId; });
        if (!next || (state.current && next.id === state.current.id)) return;
        state.current = next;
        state.wrong = false;
        state.mistake = null;
        state.muscle = 0;
        renderList();
        loadCurrent();
        var stage = byId('ex3dStage');
        if (stage) stage.scrollIntoView({ behavior: 'smooth', block: 'center' });
      };
    });
    var more = byId('ex3dMore');
    if (more) {
      more.hidden = state.shown.length <= state.limit;
      more.textContent = 'Show more exercises (' + Math.max(0, state.shown.length - state.limit) + ' left)';
    }
  }

  function renderCurrentMeta() {
    var e = state.current;
    if (!e) return;
    if (byId('ex3dNowName')) byId('ex3dNowName').textContent = e.name;
    if (byId('ex3dNowMeta')) byId('ex3dNowMeta').textContent = e.muscles.map(function (m) { return m.name; }).join(' • ');
    var muscles = byId('ex3dMuscles');
    if (muscles) {
      muscles.innerHTML = e.muscles.map(function (m, i) {
        return '<button type="button" class="ex3d-muscle' + (state.muscle === i + 1 ? ' on' : '') +
          '" data-ex3d-muscle="' + (i + 1) + '" aria-pressed="' + (state.muscle === i + 1) + '">' + esc(m.name) + '</button>';
      }).join('');
      muscles.querySelectorAll('[data-ex3d-muscle]').forEach(function (b) {
        b.onclick = function () {
          var hit = Number(b.dataset.ex3dMuscle);
          pickMuscle(hit === state.muscle ? 0 : hit);
        };
      });
    }
    renderMistakes();
    syncForm();
    syncPlay();
  }

  function renderMistakes() {
    var box = byId('ex3dMistakes');
    if (!box || !state.current) return;
    box.innerHTML = state.current.mistakes.map(function (m) {
      return '<button type="button" class="ex3d-mistake' + (state.mistake && state.mistake.id === m.id ? ' on' : '') +
        '" data-ex3d-mistake="' + esc(m.id) + '" aria-pressed="' + Boolean(state.mistake && state.mistake.id === m.id) + '">' + esc(m.label) + '</button>';
    }).join('');
    box.querySelectorAll('[data-ex3d-mistake]').forEach(function (b) {
      b.onclick = function () {
        state.mistake = state.current.mistakes.find(function (m) { return m.id === b.dataset.ex3dMistake; }) || null;
        state.wrong = true;
        if (state.player && state.mistake) state.player.compare(state.mistake, true);
        renderMistakes();
        syncForm();
      };
    });
  }

  function pickMuscle(hit) {
    state.muscle = hit;
    if (state.player) state.player.select(hit);
    renderCurrentMeta();
  }
  function setForm(wrong) {
    if (!state.current) return;
    if (wrong && !state.current.mistakes.length) {
      setError('No common-mistake view is available for this exercise.');
      return;
    }
    setError('');
    state.wrong = wrong;
    if (wrong && !state.mistake) state.mistake = state.current.mistakes[0];
    if (state.player) state.player.compare(state.mistake, wrong);
    renderMistakes();
    syncForm();
  }
  function syncForm() {
    var c = byId('ex3dCorrect'), w = byId('ex3dWrong');
    if (c) { c.classList.toggle('on', !state.wrong); c.setAttribute('aria-pressed', String(!state.wrong)); }
    if (w) { w.classList.toggle('on', state.wrong); w.setAttribute('aria-pressed', String(state.wrong)); }
  }
  function syncPlay() {
    var b = byId('ex3dPlay');
    if (!b) return;
    var playing = Boolean(state.player && state.player.playing);
    b.textContent = playing ? '❚❚' : '▶';
    b.setAttribute('aria-label', playing ? 'Pause' : 'Play');
  }
  function togglePlay() {
    if (!state.player) return;
    if (state.player.playing) state.player.pause(); else state.player.play();
    syncPlay();
  }

  function makePlayer(base) {
    var canvas = byId('ex3dCanvas');
    if (state.player) { try { state.player.dispose(); } catch (e) {} }
    state.player = new state.playerCtor(canvas, {
      data: base, accent: 0xff5a4e, background: null,
      onFrame: function (frame) {
        var seek = byId('ex3dSeek');
        if (seek && state.player && state.player.frames > 1 && document.activeElement !== seek) {
          seek.value = String(Math.round(frame / (state.player.frames - 1) * 100));
        }
      },
      onMuscle: function (hit) { pickMuscle(hit === state.muscle ? 0 : hit); }
    });
    state.player.speed = state.speed;
  }

  function loadCurrent() {
    if (!state.player || !state.current) return Promise.resolve();
    var token = ++state.loadToken;
    var exercise = state.current;
    setError('');
    setLoading(true, 'Loading ' + exercise.name + '…');
    renderCurrentMeta();
    return state.player.load(exercise.id, state.sex, exercise.muscles.map(function (m) { return m.share; }))
      .then(function () {
        if (token !== state.loadToken) return;
        state.muscle = 0;
        if (state.mistake && state.wrong) state.player.compare(state.mistake, true);
        else if (state.mistake) state.player.compare(state.mistake, false);
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) state.player.pause();
        else state.player.play();
        setLoading(false);
        renderCurrentMeta();
      })
      .catch(function (err) {
        if (token !== state.loadToken) return;
        console.error(err);
        if (state.dataBase !== DATA_FALLBACK) {
          state.dataBase = DATA_FALLBACK;
          try { makePlayer(DATA_FALLBACK); return loadCurrent(); } catch (e) { console.error(e); }
        }
        setLoading(false);
        setError('This exercise could not be loaded. Check your internet and try again.');
      });
  }

  function watchVisibility() {
    var stage = byId('ex3dStage');
    if (!stage || watchVisibility.done) return;
    watchVisibility.done = true;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        if (!state.player) return;
        if (!entries[0].isIntersecting && state.player.playing) {
          state.wasPlaying = true;
          state.player.pause();
          syncPlay();
        } else if (entries[0].isIntersecting && state.wasPlaying) {
          state.wasPlaying = false;
          state.player.play();
          syncPlay();
        }
      }, { threshold: 0.08 }).observe(stage);
    }
    document.addEventListener('visibilitychange', function () {
      if (!state.player) return;
      if (document.hidden && state.player.playing) {
        state.wasPlaying = true;
        state.player.pause();
        syncPlay();
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render);
  else render();
  window.renderExercise3D = render;
})();
