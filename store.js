(function (root) {
  'use strict';

  const STORAGE_KEY = 'luna_cycle_state_v1';
  const Pred = root.LunaPrediction;
  const D = Pred.DateUtil;

  function createEmptyState() {
    return {
      schemaVersion: 1,
      profile: {
        onboardingCompleted: false,
        goal: 'track', // 'track' | 'conceive'
        averageCycleLength: 28,
        averagePeriodLength: 5,
        selfReportedRegularity: 'regular', // 'regular' | 'somewhat' | 'irregular'
        birthYear: null,
        createdAt: new Date().toISOString(),
      },
      periodDays: {}, // { 'YYYY-MM-DD': { flow: 'light' | 'medium' | 'heavy' } }
      dailyLogs: {}, // { 'YYYY-MM-DD': { ovulationTest: 'positive' | 'negative' | null, note: string } }
      predictionHistory: [], // [{ createdAt, predictedPeriodStart, modelVersion, confidence }]
    };
  }

  function safeStorageGet(key) {
    try {
      if (typeof localStorage === 'undefined') return null;
      return localStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }

  function safeStorageSet(key, val) {
    try {
      if (typeof localStorage === 'undefined') return false;
      localStorage.setItem(key, val);
      return true;
    } catch (_) {
      return false;
    }
  }

  function sanitizeFlow(flow) {
    return flow === 'light' || flow === 'medium' || flow === 'heavy' ? flow : 'medium';
  }

  function sanitizeState(raw) {
    const base = createEmptyState();
    if (!raw || typeof raw !== 'object') return base;

    const p = raw.profile && typeof raw.profile === 'object' ? raw.profile : {};
    base.profile = {
      onboardingCompleted: Boolean(p.onboardingCompleted),
      goal: p.goal === 'conceive' ? 'conceive' : 'track',
      averageCycleLength: Math.min(45, Math.max(21, Math.round(Number(p.averageCycleLength) || 28))),
      averagePeriodLength: Math.min(10, Math.max(2, Math.round(Number(p.averagePeriodLength) || 5))),
      selfReportedRegularity:
        p.selfReportedRegularity === 'irregular' || p.selfReportedRegularity === 'somewhat'
          ? p.selfReportedRegularity
          : 'regular',
      birthYear:
        Number.isFinite(Number(p.birthYear)) && Number(p.birthYear) >= 1940 && Number(p.birthYear) <= 2018
          ? Math.round(Number(p.birthYear))
          : null,
      createdAt: typeof p.createdAt === 'string' ? p.createdAt : base.profile.createdAt,
    };

    if (raw.periodDays && typeof raw.periodDays === 'object') {
      Object.keys(raw.periodDays).forEach((date) => {
        if (!D.isValidISO(date)) return;
        const entry = raw.periodDays[date];
        if (!entry) return;
        base.periodDays[date] = { flow: sanitizeFlow(entry.flow) };
      });
    }

    if (raw.dailyLogs && typeof raw.dailyLogs === 'object') {
      Object.keys(raw.dailyLogs).forEach((date) => {
        if (!D.isValidISO(date)) return;
        const entry = raw.dailyLogs[date];
        if (!entry || typeof entry !== 'object') return;
        const test =
          entry.ovulationTest === 'positive' || entry.ovulationTest === 'negative'
            ? entry.ovulationTest
            : null;
        const note = typeof entry.note === 'string' ? entry.note.trim().slice(0, 500) : '';
        if (test || note) {
          base.dailyLogs[date] = { ovulationTest: test, note };
        }
      });
    }

    if (Array.isArray(raw.predictionHistory)) {
      base.predictionHistory = raw.predictionHistory
        .filter((h) => h && typeof h.predictedPeriodStart === 'string')
        .slice(-30);
    }

    return base;
  }

  let state = null;

  function load() {
    const raw = safeStorageGet(STORAGE_KEY);
    if (!raw) {
      state = createEmptyState();
      return state;
    }
    try {
      state = sanitizeState(JSON.parse(raw));
    } catch (_) {
      state = createEmptyState();
    }
    return state;
  }

  function recordPredictionSnapshot(targetState, today) {
    const forecast = Pred.computeForecast(targetState, today || D.todayISO());
    if (!forecast.hasHistory || !forecast.predictedPeriodStart) return;
    const hist = targetState.predictionHistory;
    const last = hist.length ? hist[hist.length - 1] : null;
    if (!last || last.predictedPeriodStart !== forecast.predictedPeriodStart || last.confidence !== forecast.confidence) {
      hist.push({
        createdAt: new Date().toISOString(),
        predictedPeriodStart: forecast.predictedPeriodStart,
        modelVersion: forecast.modelVersion,
        confidence: forecast.confidence,
      });
      if (hist.length > 30) {
        targetState.predictionHistory = hist.slice(-30);
      }
    }
  }

  function persist(today) {
    recordPredictionSnapshot(state, today);
    safeStorageSet(STORAGE_KEY, JSON.stringify(state));
  }

  function getState() {
    if (!state) load();
    return state;
  }

  function flowPattern(dayIndex, totalDays, overrideFlow) {
    if (overrideFlow) return sanitizeFlow(overrideFlow);
    if (dayIndex === 0) return 'medium';
    if (dayIndex === 1 || (totalDays >= 4 && dayIndex === 2)) return 'heavy';
    if (dayIndex === totalDays - 1) return 'light';
    return 'medium';
  }

  function writePeriodSpan(periodDays, startDate, lengthDays, today, overrideFlow) {
    const cap = today || D.todayISO();
    for (let i = 0; i < lengthDays; i++) {
      const date = D.addDays(startDate, i);
      if (D.compareISO(date, cap) > 0) break;
      periodDays[date] = { flow: flowPattern(i, lengthDays, overrideFlow) };
    }
  }

  function completeOnboarding(opts) {
    const s = getState();
    const today = D.todayISO();
    const data = opts || {};

    s.profile.onboardingCompleted = true;
    s.profile.goal = data.goal === 'conceive' ? 'conceive' : 'track';
    s.profile.averageCycleLength = Math.min(45, Math.max(21, Math.round(Number(data.averageCycleLength) || 28)));
    s.profile.averagePeriodLength = Math.min(10, Math.max(2, Math.round(Number(data.averagePeriodLength) || 5)));
    s.profile.selfReportedRegularity =
      data.regularity === 'irregular' || data.regularity === 'somewhat' ? data.regularity : 'regular';
    s.profile.birthYear =
      data.birthYear && Number(data.birthYear) >= 1940 && Number(data.birthYear) <= 2018
        ? Math.round(Number(data.birthYear))
        : null;

    if (data.lastPeriodStart && D.isValidISO(data.lastPeriodStart) && D.compareISO(data.lastPeriodStart, today) <= 0) {
      writePeriodSpan(s.periodDays, data.lastPeriodStart, s.profile.averagePeriodLength, today, null);
    }

    persist(today);
    return s;
  }

  function updateProfile(patch) {
    const s = getState();
    if (!patch || typeof patch !== 'object') return s;
    if (patch.goal === 'track' || patch.goal === 'conceive') {
      s.profile.goal = patch.goal;
    }
    if (patch.averageCycleLength !== undefined) {
      s.profile.averageCycleLength = Math.min(45, Math.max(21, Math.round(Number(patch.averageCycleLength) || 28)));
    }
    if (patch.averagePeriodLength !== undefined) {
      s.profile.averagePeriodLength = Math.min(10, Math.max(2, Math.round(Number(patch.averagePeriodLength) || 5)));
    }
    if (
      patch.selfReportedRegularity === 'regular' ||
      patch.selfReportedRegularity === 'somewhat' ||
      patch.selfReportedRegularity === 'irregular'
    ) {
      s.profile.selfReportedRegularity = patch.selfReportedRegularity;
    }
    if (patch.birthYear !== undefined) {
      s.profile.birthYear =
        patch.birthYear && Number(patch.birthYear) >= 1940 && Number(patch.birthYear) <= 2018
          ? Math.round(Number(patch.birthYear))
          : null;
    }
    persist();
    return s;
  }

  function togglePeriodDay(isoDate, flow) {
    const s = getState();
    const today = D.todayISO();
    if (!D.isValidISO(isoDate) || D.compareISO(isoDate, today) > 0) {
      return { ok: false, reason: 'future' };
    }
    if (s.periodDays[isoDate]) {
      delete s.periodDays[isoDate];
    } else {
      s.periodDays[isoDate] = { flow: sanitizeFlow(flow) };
    }
    persist(today);
    return { ok: true, active: Boolean(s.periodDays[isoDate]) };
  }

  function setPeriodDayFlow(isoDate, flow) {
    const s = getState();
    const today = D.todayISO();
    if (!D.isValidISO(isoDate) || D.compareISO(isoDate, today) > 0) {
      return { ok: false, reason: 'future' };
    }
    s.periodDays[isoDate] = { flow: sanitizeFlow(flow) };
    persist(today);
    return { ok: true };
  }

  function logPeriodRange(startDate, endDate, flow) {
    const s = getState();
    const today = D.todayISO();
    if (!D.isValidISO(startDate) || !D.isValidISO(endDate)) {
      return { ok: false, reason: 'invalid' };
    }
    if (D.compareISO(startDate, today) > 0) {
      return { ok: false, reason: 'future' };
    }
    let start = startDate;
    let end = endDate;
    if (D.compareISO(end, start) < 0) {
      const tmp = start;
      start = end;
      end = tmp;
    }
    if (D.compareISO(end, today) > 0) {
      end = today;
    }
    const span = D.diffDays(start, end) + 1;
    if (span > 15) {
      end = D.addDays(start, 14);
    }
    const finalSpan = D.diffDays(start, end) + 1;
    for (let i = 0; i < finalSpan; i++) {
      const d = D.addDays(start, i);
      s.periodDays[d] = { flow: flowPattern(i, finalSpan, flow) };
    }
    persist(today);
    return { ok: true, startDate: start, endDate: end };
  }

  function deletePeriodEpisode(startDate, endDate) {
    const s = getState();
    if (!D.isValidISO(startDate) || !D.isValidISO(endDate)) return { ok: false };
    const keys = Object.keys(s.periodDays);
    for (let i = 0; i < keys.length; i++) {
      const d = keys[i];
      if (D.compareISO(d, startDate) >= 0 && D.compareISO(d, endDate) <= 0) {
        delete s.periodDays[d];
      }
    }
    persist();
    return { ok: true };
  }

  function updatePeriodEpisode(oldStart, oldEnd, newStart, newEnd, flow) {
    const s = getState();
    const today = D.todayISO();
    if (!D.isValidISO(newStart) || !D.isValidISO(newEnd)) {
      return { ok: false, reason: 'invalid' };
    }
    if (D.compareISO(newStart, today) > 0) {
      return { ok: false, reason: 'future' };
    }
    const keys = Object.keys(s.periodDays);
    for (let i = 0; i < keys.length; i++) {
      const d = keys[i];
      if (D.compareISO(d, oldStart) >= 0 && D.compareISO(d, oldEnd) <= 0) {
        delete s.periodDays[d];
      }
    }
    return logPeriodRange(newStart, newEnd, flow);
  }

  function setDailyLog(isoDate, patch) {
    const s = getState();
    if (!D.isValidISO(isoDate)) return { ok: false };
    const prev = s.dailyLogs[isoDate] || { ovulationTest: null, note: '' };
    const nextTest =
      patch.ovulationTest === undefined
        ? prev.ovulationTest
        : patch.ovulationTest === 'positive' || patch.ovulationTest === 'negative'
        ? patch.ovulationTest
        : null;
    const nextNote =
      patch.note === undefined
        ? prev.note
        : String(patch.note || '').trim().slice(0, 500);

    if (!nextTest && !nextNote) {
      delete s.dailyLogs[isoDate];
    } else {
      s.dailyLogs[isoDate] = { ovulationTest: nextTest, note: nextNote };
    }
    persist();
    return { ok: true };
  }

  function buildDemoPreset(kind) {
    const today = D.todayISO();
    const s = createEmptyState();
    s.profile.onboardingCompleted = true;
    s.profile.goal = 'track';

    if (kind === 'irregular') {
      // Matches TZ 3.4 lengths: [27, 35, 29, 39, 26], currently day 14
      const lengths = [27, 35, 29, 39, 26];
      const periodLens = [5, 6, 4, 6, 5, 5];
      let start = D.addDays(today, -13);
      const starts = [start];
      for (let i = lengths.length - 1; i >= 0; i--) {
        start = D.addDays(start, -lengths[i]);
        starts.unshift(start);
      }
      starts.forEach((st, idx) => writePeriodSpan(s.periodDays, st, periodLens[idx] || 5, today, null));
      s.profile.averageCycleLength = 31;
      s.profile.averagePeriodLength = 5;
      s.profile.selfReportedRegularity = 'irregular';
      s.dailyLogs[D.addDays(today, -2)] = {
        ovulationTest: null,
        note: 'Неделя была стрессовой, сон сбился.',
      };
    } else if (kind === 'delayed') {
      // Matches TZ 3.5: regular [28, 28, 27, 28], last started 30 days ago => 2-day delay
      const lengths = [28, 28, 27, 28];
      let start = D.addDays(today, -29); // day 30 today, expected day 29 => 2 days delayed
      const starts = [start];
      for (let i = lengths.length - 1; i >= 0; i--) {
        start = D.addDays(start, -lengths[i]);
        starts.unshift(start);
      }
      starts.forEach((st) => writePeriodSpan(s.periodDays, st, 5, today, null));
      s.profile.averageCycleLength = 28;
      s.profile.averagePeriodLength = 5;
      s.profile.selfReportedRegularity = 'regular';
      s.dailyLogs[today] = {
        ovulationTest: null,
        note: 'Пока не начались, наблюдаю за самочувствием.',
      };
    } else {
      // Regular demo: [28, 27, 29, 28, 28], bleed 5 days, currently Day 17 (luteal)
      const lengths = [28, 27, 29, 28, 28];
      const periodLens = [5, 4, 5, 5, 5, 5];
      let start = D.addDays(today, -16);
      const starts = [start];
      for (let i = lengths.length - 1; i >= 0; i--) {
        start = D.addDays(start, -lengths[i]);
        starts.unshift(start);
      }
      starts.forEach((st, idx) => writePeriodSpan(s.periodDays, st, periodLens[idx] || 5, today, null));
      s.profile.averageCycleLength = 28;
      s.profile.averagePeriodLength = 5;
      s.profile.selfReportedRegularity = 'regular';
      s.dailyLogs[D.addDays(today, -3)] = {
        ovulationTest: 'positive',
        note: 'Положительный тест на овуляцию.',
      };
      s.dailyLogs[today] = {
        ovulationTest: null,
        note: 'Хорошее самочувствие и ровная энергия.',
      };
    }

    state = s;
    persist(today);
    return state;
  }

  function loadDemoRegular() {
    return buildDemoPreset('regular');
  }

  function loadDemoIrregular() {
    return buildDemoPreset('irregular');
  }

  function loadDemoDelayed() {
    return buildDemoPreset('delayed');
  }

  function exportJSON() {
    return JSON.stringify(getState(), null, 2);
  }

  function importJSON(rawString) {
    try {
      const parsed = JSON.parse(rawString);
      if (!parsed || typeof parsed !== 'object' || !parsed.profile) {
        return { ok: false, error: 'Неверный формат файла.' };
      }
      state = sanitizeState(parsed);
      persist();
      return { ok: true };
    } catch (_) {
      return { ok: false, error: 'Не удалось прочитать JSON-файл.' };
    }
  }

  function resetAll() {
    state = createEmptyState();
    safeStorageSet(STORAGE_KEY, JSON.stringify(state));
    return state;
  }

  const API = {
    STORAGE_KEY,
    load,
    getState,
    completeOnboarding,
    updateProfile,
    togglePeriodDay,
    setPeriodDayFlow,
    logPeriodRange,
    deletePeriodEpisode,
    updatePeriodEpisode,
    setDailyLog,
    loadDemoRegular,
    loadDemoIrregular,
    loadDemoDelayed,
    exportJSON,
    importJSON,
    resetAll,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (root) {
    root.LunaStore = API;
  }
})(typeof window !== 'undefined' ? window : globalThis);
