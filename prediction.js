(function (root) {
  'use strict';

  const MODEL_VERSION = '1.0.0-adaptive';
  const LUTEAL_DAYS = 14;
  const MIN_VALID_CYCLE = 15;
  const MAX_VALID_CYCLE = 60;
  const TYPICAL_MIN_CYCLE = 21;
  const TYPICAL_MAX_CYCLE = 35;
  const MAX_BRIDGE_GAP_SPAN = 10;
  const RECENCY_DECAY = 0.76;

  const MONTHS_NOMINATIVE = [
    'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
    'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
  ];

  const MONTHS_GENITIVE = [
    'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
    'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
  ];

  const WEEKDAYS_FULL = [
    'воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота',
  ];

  const FLOW_WEIGHT = { light: 1, medium: 2, heavy: 3 };

  const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function clamp(val, min, max) {
    return val < min ? min : val > max ? max : val;
  }

  function isValidISO(iso) {
    if (typeof iso !== 'string') return false;
    const m = ISO_RE.exec(iso);
    if (!m) return false;
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
    const dt = new Date(Date.UTC(y, mo - 1, d));
    return (
      dt.getUTCFullYear() === y &&
      dt.getUTCMonth() === mo - 1 &&
      dt.getUTCDate() === d
    );
  }

  function parseISO(iso) {
    const m = ISO_RE.exec(iso);
    if (!m) return null;
    return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
  }

  function toISO(y, m, d) {
    return y + '-' + pad2(m) + '-' + pad2(d);
  }

  function todayISO() {
    const now = new Date();
    return toISO(now.getFullYear(), now.getMonth() + 1, now.getDate());
  }

  function addDays(iso, delta) {
    const p = parseISO(iso);
    if (!p) return iso;
    const dt = new Date(Date.UTC(p.y, p.m - 1, p.d + delta));
    return toISO(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  }

  function diffDays(fromISO, toISO) {
    const a = parseISO(fromISO);
    const b = parseISO(toISO);
    if (!a || !b) return 0;
    const msA = Date.UTC(a.y, a.m - 1, a.d);
    const msB = Date.UTC(b.y, b.m - 1, b.d);
    return Math.round((msB - msA) / 86400000);
  }

  function compareISO(a, b) {
    if (a === b) return 0;
    return a < b ? -1 : 1;
  }

  function getWeekdayMon0(iso) {
    const p = parseISO(iso);
    if (!p) return 0;
    const dow = new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay();
    return (dow + 6) % 7;
  }

  function getMonthMatrix(year, month0) {
    const firstISO = toISO(year, month0 + 1, 1);
    const startOffset = getWeekdayMon0(firstISO);
    const daysInMonth = new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
    const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;
    const cells = [];
    for (let i = 0; i < totalCells; i++) {
      const iso = addDays(firstISO, i - startOffset);
      const p = parseISO(iso);
      cells.push({
        iso,
        day: p.d,
        inCurrentMonth: p.y === year && p.m - 1 === month0,
      });
    }
    return cells;
  }

  function formatDayMonth(iso) {
    const p = parseISO(iso);
    if (!p) return '';
    return p.d + ' ' + MONTHS_GENITIVE[p.m - 1];
  }

  function formatDayMonthRange(startISO, endISO) {
    if (!startISO || !endISO) return '';
    if (startISO === endISO) return formatDayMonth(startISO);
    const a = parseISO(startISO);
    const b = parseISO(endISO);
    if (!a || !b) return '';
    if (a.y === b.y && a.m === b.m) {
      return a.d + '–' + b.d + ' ' + MONTHS_GENITIVE[a.m - 1];
    }
    return formatDayMonth(startISO) + ' – ' + formatDayMonth(endISO);
  }

  function formatFullDate(iso) {
    const p = parseISO(iso);
    if (!p) return '';
    const dow = new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay();
    return p.d + ' ' + MONTHS_GENITIVE[p.m - 1] + ', ' + WEEKDAYS_FULL[dow];
  }

  function formatMonthYear(year, month0) {
    return MONTHS_NOMINATIVE[month0] + ' ' + year;
  }

  function formatShortMonth(iso) {
    const p = parseISO(iso);
    if (!p) return '';
    return MONTHS_NOMINATIVE[p.m - 1];
  }

  function pluralRu(n, one, few, many) {
    const abs = Math.abs(Math.round(n));
    const mod100 = abs % 100;
    const mod10 = abs % 10;
    if (mod100 >= 11 && mod100 <= 19) return many;
    if (mod10 === 1) return one;
    if (mod10 >= 2 && mod10 <= 4) return few;
    return many;
  }

  const DateUtil = {
    isValidISO,
    parseISO,
    toISO,
    todayISO,
    addDays,
    diffDays,
    compareISO,
    getWeekdayMon0,
    getMonthMatrix,
    formatDayMonth,
    formatDayMonthRange,
    formatFullDate,
    formatMonthYear,
    formatShortMonth,
    pluralRu,
  };

  function getDominantFlow(loggedDays, periodDays) {
    const counts = { light: 0, medium: 0, heavy: 0 };
    for (let i = 0; i < loggedDays.length; i++) {
      const entry = periodDays[loggedDays[i]];
      const flow = entry && FLOW_WEIGHT[entry.flow] ? entry.flow : 'medium';
      counts[flow] += 1;
    }
    let best = 'medium';
    let bestScore = -1;
    ['light', 'medium', 'heavy'].forEach((k) => {
      if (counts[k] > bestScore || (counts[k] === bestScore && FLOW_WEIGHT[k] > FLOW_WEIGHT[best])) {
        best = k;
        bestScore = counts[k];
      }
    });
    return best;
  }

  function extractPeriodEpisodes(periodDays) {
    if (!periodDays || typeof periodDays !== 'object') return [];
    const dates = Object.keys(periodDays)
      .filter((k) => isValidISO(k) && periodDays[k])
      .sort(compareISO);

    if (dates.length === 0) return [];

    const groups = [[dates[0]]];
    for (let i = 1; i < dates.length; i++) {
      const d = dates[i];
      const current = groups[groups.length - 1];
      const prev = current[current.length - 1];
      const gap = diffDays(prev, d);
      const mergedSpan = diffDays(current[0], d) + 1;

      if (gap === 1 || (gap === 2 && mergedSpan <= MAX_BRIDGE_GAP_SPAN)) {
        current.push(d);
      } else {
        groups.push([d]);
      }
    }

    return groups.map((loggedDays) => {
      const startDate = loggedDays[0];
      const endDate = loggedDays[loggedDays.length - 1];
      return {
        id: startDate,
        startDate,
        endDate,
        lengthDays: diffDays(startDate, endDate) + 1,
        loggedDays,
        dominantFlow: getDominantFlow(loggedDays, periodDays),
      };
    });
  }

  function extractCycles(episodes, today) {
    const refToday = isValidISO(today) ? today : todayISO();
    const completed = [];
    let current = null;

    if (!Array.isArray(episodes) || episodes.length === 0) {
      return { completed, current, all: [] };
    }

    for (let i = 0; i < episodes.length - 1; i++) {
      const ep = episodes[i];
      const next = episodes[i + 1];
      const length = diffDays(ep.startDate, next.startDate);
      completed.push({
        cycleNumber: i + 1,
        startDate: ep.startDate,
        endDate: addDays(next.startDate, -1),
        length,
        periodStart: ep.startDate,
        periodEnd: ep.endDate,
        periodLength: ep.lengthDays,
        dominantFlow: ep.dominantFlow,
        isCompleted: true,
        isOutlier: length < MIN_VALID_CYCLE || length > MAX_VALID_CYCLE,
        outsideTypicalRange: length < TYPICAL_MIN_CYCLE || length > TYPICAL_MAX_CYCLE,
      });
    }

    const last = episodes[episodes.length - 1];
    const currentDay = diffDays(last.startDate, refToday) + 1;
    current = {
      cycleNumber: episodes.length,
      startDate: last.startDate,
      endDate: null,
      length: currentDay > 0 ? currentDay : 1,
      currentDay: currentDay > 0 ? currentDay : 1,
      periodStart: last.startDate,
      periodEnd: last.endDate,
      periodLength: last.lengthDays,
      dominantFlow: last.dominantFlow,
      isCompleted: false,
      isOutlier: false,
      outsideTypicalRange: false,
    };

    return {
      completed,
      current,
      all: completed.concat([current]),
    };
  }

  function computeMean(arr) {
    if (!arr.length) return 0;
    let sum = 0;
    for (let i = 0; i < arr.length; i++) sum += arr[i];
    return sum / arr.length;
  }

  function computeStdDev(arr, mean) {
    if (!arr.length) return 0;
    let sumSq = 0;
    for (let i = 0; i < arr.length; i++) {
      const d = arr[i] - mean;
      sumSq += d * d;
    }
    return Math.sqrt(sumSq / arr.length);
  }

  function computeWeightedMean(arr, decay) {
    const n = arr.length;
    if (!n) return 0;
    let wSum = 0;
    let vSum = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.pow(decay, n - 1 - i);
      wSum += w;
      vSum += arr[i] * w;
    }
    return vSum / wSum;
  }

  function findPositiveOvulationTest(dailyLogs, cycleStart, today) {
    if (!dailyLogs || typeof dailyLogs !== 'object') return null;
    const minDate = addDays(cycleStart, 6);
    let latest = null;
    const keys = Object.keys(dailyLogs);
    for (let i = 0; i < keys.length; i++) {
      const date = keys[i];
      if (!isValidISO(date)) continue;
      if (compareISO(date, minDate) < 0) continue;
      if (compareISO(date, today) > 0) continue;
      const entry = dailyLogs[date];
      if (entry && entry.ovulationTest === 'positive') {
        if (!latest || compareISO(date, latest) > 0) {
          latest = date;
        }
      }
    }
    return latest;
  }

  function computeForecast(state, today) {
    const refToday = isValidISO(today) ? today : todayISO();
    const profile = (state && state.profile) || {};
    const periodDays = (state && state.periodDays) || {};
    const dailyLogs = (state && state.dailyLogs) || {};

    const baselineCycle = clamp(Math.round(Number(profile.averageCycleLength) || 28), 21, 45);
    const baselinePeriod = clamp(Math.round(Number(profile.averagePeriodLength) || 5), 2, 10);
    const selfRegularity =
      profile.selfReportedRegularity === 'irregular' ||
      profile.selfReportedRegularity === 'somewhat'
        ? profile.selfReportedRegularity
        : 'regular';

    const episodes = extractPeriodEpisodes(periodDays);
    const cycles = extractCycles(episodes, refToday);
    const validCompleted = cycles.completed.filter((c) => !c.isOutlier);
    const outlierCount = cycles.completed.length - validCompleted.length;

    const recentValid = validCompleted.slice(-9);
    const validLengths = recentValid.map((c) => c.length);

    let meanCycleLength = baselineCycle;
    let weightedCycleLength = baselineCycle;
    let estimatedCycleLength = baselineCycle;
    let minCycleLength = null;
    let maxCycleLength = null;
    let cycleRange = 0;
    let stdDev = 0;
    let level = 1;
    let regularity = selfRegularity === 'irregular' ? 'irregular' : selfRegularity === 'somewhat' ? 'moderate' : 'regular';
    let confidence = 'low';
    let uncertaintyDays = selfRegularity === 'irregular' ? 5 : selfRegularity === 'somewhat' ? 3 : 2;

    if (validLengths.length === 0) {
      level = 1;
      estimatedCycleLength = baselineCycle;
      weightedCycleLength = baselineCycle;
      meanCycleLength = baselineCycle;
      confidence = 'low';
      uncertaintyDays = selfRegularity === 'irregular' ? 5 : selfRegularity === 'somewhat' ? 3 : 2;
      regularity =
        selfRegularity === 'irregular'
          ? 'irregular'
          : selfRegularity === 'somewhat'
          ? 'moderate'
          : 'regular';
    } else if (validLengths.length <= 2) {
      level = 2;
      meanCycleLength = computeMean(validLengths);
      minCycleLength = Math.min.apply(null, validLengths);
      maxCycleLength = Math.max.apply(null, validLengths);
      cycleRange = maxCycleLength - minCycleLength;
      stdDev = computeStdDev(validLengths, meanCycleLength);

      const obsWeight = validLengths.length === 1 ? 0.55 : 0.78;
      const obsMean = computeWeightedMean(validLengths, RECENCY_DECAY);
      weightedCycleLength = obsMean * obsWeight + baselineCycle * (1 - obsWeight);
      estimatedCycleLength = clamp(Math.round(weightedCycleLength), 21, 50);

      const jumpFromBaseline = Math.abs(obsMean - baselineCycle);
      if (selfRegularity === 'irregular' || cycleRange >= 7 || jumpFromBaseline >= 6) {
        confidence = 'low';
        regularity = cycleRange >= 7 || selfRegularity === 'irregular' ? 'irregular' : 'moderate';
        uncertaintyDays = clamp(Math.max(3, Math.round(Math.max(stdDev, cycleRange / 2))), 3, 6);
      } else {
        confidence = 'medium';
        regularity = cycleRange >= 4 || selfRegularity === 'somewhat' ? 'moderate' : 'regular';
        uncertaintyDays = regularity === 'moderate' ? 3 : 2;
      }
    } else {
      level = 3;
      meanCycleLength = computeMean(validLengths);
      minCycleLength = Math.min.apply(null, validLengths);
      maxCycleLength = Math.max.apply(null, validLengths);
      cycleRange = maxCycleLength - minCycleLength;
      stdDev = computeStdDev(validLengths, meanCycleLength);
      weightedCycleLength = computeWeightedMean(validLengths, RECENCY_DECAY);
      estimatedCycleLength = clamp(Math.round(weightedCycleLength), 20, 55);

      if (stdDev <= 2.2 && cycleRange <= 6) {
        regularity = 'regular';
        confidence = 'high';
        uncertaintyDays = 1;
      } else if (stdDev <= 4.5 && cycleRange <= 10) {
        regularity = 'moderate';
        confidence = 'medium';
        uncertaintyDays = clamp(Math.round(stdDev), 2, 4);
      } else {
        regularity = 'irregular';
        confidence = 'low';
        uncertaintyDays = clamp(Math.round(stdDev), 3, 7);
      }
    }

    // Period bleeding duration estimate (from valid recent episodes)
    const validPeriodLengths = episodes
      .slice(-6)
      .map((ep) => ep.lengthDays)
      .filter((len) => len >= 1 && len <= 12);

    const estimatedPeriodLength = validPeriodLengths.length
      ? clamp(Math.round(computeWeightedMean(validPeriodLengths, 0.78)), 2, 10)
      : baselinePeriod;

    const meanPeriodLength = validPeriodLengths.length
      ? computeMean(validPeriodLengths)
      : baselinePeriod;

    if (episodes.length === 0 || !cycles.current) {
      return {
        modelVersion: MODEL_VERSION,
        today: refToday,
        hasHistory: false,
        level: 1,
        episodes,
        completedCycles: cycles.completed,
        validCompletedCount: 0,
        outlierCount: 0,
        currentCycle: null,
        estimatedCycleLength,
        weightedCycleLength,
        meanCycleLength,
        estimatedPeriodLength,
        meanPeriodLength,
        minCycleLength: null,
        maxCycleLength: null,
        cycleRange: 0,
        stdDev: 0,
        regularity,
        confidence: 'low',
        uncertaintyDays,
        predictedPeriodStart: null,
        predictedPeriodEnd: null,
        predictedPeriodRangeStart: null,
        predictedPeriodRangeEnd: null,
        predictedOvulationDate: null,
        fertileWindowStart: null,
        fertileWindowEnd: null,
        ovulationConfirmedByTest: false,
        positiveTestDate: null,
        isCurrentlyBleeding: false,
        isDelayed: false,
        delayDays: 0,
        daysUntilPeriod: null,
        currentCycleDay: null,
        futureCycles: [],
      };
    }

    const currentCycle = cycles.current;
    const currentStart = currentCycle.startDate;
    const isCurrentlyBleeding = Boolean(periodDays[refToday]);

    let predictedPeriodStart = addDays(currentStart, estimatedCycleLength);
    let predictedOvulationDate = addDays(predictedPeriodStart, -LUTEAL_DAYS);
    const minOvulationDate = addDays(currentStart, Math.max(estimatedPeriodLength, 5));
    if (compareISO(predictedOvulationDate, minOvulationDate) < 0) {
      predictedOvulationDate = minOvulationDate;
    }

    // Level 4: refine current cycle using positive ovulation test signal
    let ovulationConfirmedByTest = false;
    const positiveTestDate = findPositiveOvulationTest(dailyLogs, currentStart, refToday);
    if (positiveTestDate) {
      const ovByTest = addDays(positiveTestDate, 1);
      const nextByTest = addDays(ovByTest, LUTEAL_DAYS);
      const impliedLen = diffDays(currentStart, nextByTest);
      if (impliedLen >= 18 && impliedLen <= 55) {
        predictedOvulationDate = ovByTest;
        predictedPeriodStart = nextByTest;
        ovulationConfirmedByTest = true;
        level = 4;
      }
    }

    const predictedPeriodEnd = addDays(predictedPeriodStart, estimatedPeriodLength - 1);
    const fertileWindowStart = addDays(predictedOvulationDate, -5);
    const fertileWindowEnd = predictedOvulationDate;

    const rawDaysUntil = diffDays(refToday, predictedPeriodStart);
    const isDelayed = !isCurrentlyBleeding && rawDaysUntil < 0;
    const delayDays = isDelayed ? Math.abs(rawDaysUntil) : 0;

    // Expose honest uncertainty window for moderate/irregular/low-confidence forecasts
    const showRange = uncertaintyDays >= 2 || regularity !== 'regular' || confidence === 'low';
    const predictedPeriodRangeStart = showRange
      ? addDays(predictedPeriodStart, -uncertaintyDays)
      : predictedPeriodStart;
    const predictedPeriodRangeEnd = showRange
      ? addDays(predictedPeriodStart, uncertaintyDays)
      : predictedPeriodStart;

    // Project 6 upcoming cycles so calendar navigation stays rich
    const futureCycles = [];
    let anchorStart = isDelayed ? addDays(refToday, 1) : predictedPeriodStart;
    if (isDelayed) {
      // Keep cycle 0 overdue prediction represented cleanly via delayed flag
      for (let k = 1; k <= 6; k++) {
        const pStart = addDays(anchorStart, (k - 1) * estimatedCycleLength);
        const pEnd = addDays(pStart, estimatedPeriodLength - 1);
        const ovDate = addDays(pStart, -LUTEAL_DAYS);
        futureCycles.push({
          index: k,
          periodStart: pStart,
          periodEnd: pEnd,
          ovulationDate: ovDate,
          fertileStart: addDays(ovDate, -5),
          fertileEnd: ovDate,
          isOverdueAnchor: k === 1,
        });
      }
    } else {
      for (let k = 1; k <= 6; k++) {
        const pStart = addDays(anchorStart, (k - 1) * estimatedCycleLength);
        const pEnd = addDays(pStart, estimatedPeriodLength - 1);
        const nextStart = addDays(pStart, estimatedCycleLength);
        const nextOv = addDays(nextStart, -LUTEAL_DAYS);
        futureCycles.push({
          index: k,
          periodStart: pStart,
          periodEnd: pEnd,
          ovulationDate: nextOv,
          fertileStart: addDays(nextOv, -5),
          fertileEnd: nextOv,
          isOverdueAnchor: false,
        });
      }
    }

    return {
      modelVersion: MODEL_VERSION,
      today: refToday,
      hasHistory: true,
      level,
      episodes,
      completedCycles: cycles.completed,
      validCompletedCount: validCompleted.length,
      outlierCount,
      currentCycle,
      estimatedCycleLength,
      weightedCycleLength: Math.round(weightedCycleLength * 10) / 10,
      meanCycleLength: Math.round(meanCycleLength * 10) / 10,
      estimatedPeriodLength,
      meanPeriodLength: Math.round(meanPeriodLength * 10) / 10,
      minCycleLength,
      maxCycleLength,
      cycleRange,
      stdDev: Math.round(stdDev * 10) / 10,
      regularity,
      confidence,
      uncertaintyDays,
      predictedPeriodStart,
      predictedPeriodEnd,
      predictedPeriodRangeStart,
      predictedPeriodRangeEnd,
      predictedOvulationDate,
      fertileWindowStart,
      fertileWindowEnd,
      ovulationConfirmedByTest,
      positiveTestDate,
      isCurrentlyBleeding,
      isDelayed,
      delayDays,
      daysUntilPeriod: rawDaysUntil,
      currentCycleDay: currentCycle.currentDay,
      futureCycles,
    };
  }

  function inRange(date, start, end) {
    if (!start || !end) return false;
    return compareISO(date, start) >= 0 && compareISO(date, end) <= 0;
  }

  function getDayInfo(isoDate, state, forecast, today) {
    const refToday = isValidISO(today) ? today : (forecast && forecast.today) || todayISO();
    const periodDays = (state && state.periodDays) || {};
    const dailyLogs = (state && state.dailyLogs) || {};
    const entry = periodDays[isoDate] || null;
    const dailyLog = dailyLogs[isoDate] || null;
    const isToday = isoDate === refToday;
    const isFuture = compareISO(isoDate, refToday) > 0;
    const isPast = compareISO(isoDate, refToday) < 0;
    const isActualPeriod = Boolean(entry);
    const flow = isActualPeriod ? entry.flow || 'medium' : null;

    let isPredictedPeriod = false;
    let isDelayedDay = false;
    let isFertile = false;
    let isOvulation = false;
    let cycleDay = null;
    let cycleNumber = null;
    let ovulationConfirmed = false;

    if (forecast && forecast.hasHistory) {
      // Determine cycle day & number relative to completed/current/future cycles
      const completed = forecast.completedCycles || [];
      for (let i = 0; i < completed.length; i++) {
        const c = completed[i];
        if (inRange(isoDate, c.startDate, c.endDate)) {
          cycleDay = diffDays(c.startDate, isoDate) + 1;
          cycleNumber = c.cycleNumber;
          break;
        }
      }

      const cur = forecast.currentCycle;
      if (cycleDay === null && cur && compareISO(isoDate, cur.startDate) >= 0) {
        if (compareISO(isoDate, forecast.predictedPeriodStart) < 0 || forecast.isDelayed && compareISO(isoDate, refToday) <= 0) {
          cycleDay = diffDays(cur.startDate, isoDate) + 1;
          cycleNumber = cur.cycleNumber;
        }
      }

      // Current cycle ovulation & fertile window
      if (isoDate === forecast.predictedOvulationDate) {
        isOvulation = true;
        isFertile = true;
        ovulationConfirmed = forecast.ovulationConfirmedByTest;
      } else if (inRange(isoDate, forecast.fertileWindowStart, forecast.fertileWindowEnd)) {
        isFertile = true;
      }

      // Delay range: predictedPeriodStart .. today when delayed
      if (forecast.isDelayed && !isActualPeriod) {
        if (inRange(isoDate, forecast.predictedPeriodStart, refToday)) {
          isDelayedDay = true;
        }
      }

      // Current cycle predicted period (only non-delayed dates, or future portion)
      if (!isActualPeriod && !forecast.isDelayed) {
        if (inRange(isoDate, forecast.predictedPeriodStart, forecast.predictedPeriodEnd)) {
          isPredictedPeriod = true;
        }
      }

      // Future projected cycles
      const futures = forecast.futureCycles || [];
      for (let i = 0; i < futures.length; i++) {
        const f = futures[i];
        if (!isActualPeriod && !isDelayedDay && !f.isOverdueAnchor && inRange(isoDate, f.periodStart, f.periodEnd)) {
          isPredictedPeriod = true;
        }
        if (f.isOverdueAnchor && !isActualPeriod && !isDelayedDay && inRange(isoDate, f.periodStart, f.periodEnd)) {
          isPredictedPeriod = true;
        }
        if (isoDate === f.ovulationDate) {
          isOvulation = true;
          isFertile = true;
        } else if (inRange(isoDate, f.fertileStart, f.fertileEnd)) {
          isFertile = true;
        }
        if (cycleDay === null && compareISO(isoDate, f.periodStart) >= 0) {
          const nextStart = addDays(f.periodStart, forecast.estimatedCycleLength);
          if (compareISO(isoDate, nextStart) < 0) {
            cycleDay = diffDays(f.periodStart, isoDate) + 1;
            cycleNumber = cur.cycleNumber + f.index;
          }
        }
      }
    }

    // Determine phase with strict precedence:
    // actual period > delayed > predicted period > ovulation > fertile > luteal/follicular
    let phase = 'unknown';
    let phaseLabel = 'Нет данных';
    let fertilityLevel = 'low';
    let fertilityLabel = 'Низкая';

    if (isActualPeriod) {
      phase = 'menstrual';
      phaseLabel = 'Менструация';
      fertilityLevel = 'low';
      fertilityLabel = 'Низкая';
    } else if (isDelayedDay) {
      phase = 'delayed';
      phaseLabel = 'Задержка';
      fertilityLevel = 'low';
      fertilityLabel = 'Ожидание цикла';
    } else if (isPredictedPeriod) {
      phase = 'predicted_period';
      phaseLabel = 'Ожидаемая менструация';
      fertilityLevel = 'low';
      fertilityLabel = 'Низкая';
    } else if (isOvulation) {
      phase = 'ovulation';
      phaseLabel = ovulationConfirmed ? 'Овуляция (по тесту)' : 'Предполагаемая овуляция';
      fertilityLevel = 'peak';
      fertilityLabel = 'Пик фертильности';
    } else if (isFertile) {
      phase = 'fertile';
      phaseLabel = 'Фертильное окно';
      fertilityLevel = 'high';
      fertilityLabel = 'Высокая';
    } else if (forecast && forecast.hasHistory && cycleDay !== null) {
      if (cycleDay <= forecast.estimatedPeriodLength) {
        phase = 'follicular';
        phaseLabel = 'Фолликулярная фаза';
      } else if (forecast.predictedOvulationDate && compareISO(isoDate, forecast.predictedOvulationDate) > 0) {
        phase = 'luteal';
        phaseLabel = 'Лютеиновая фаза';
      } else if (forecast.currentCycle && compareISO(isoDate, forecast.currentCycle.startDate) >= 0 && compareISO(isoDate, forecast.fertileWindowStart) < 0) {
        phase = 'follicular';
        phaseLabel = 'Фолликулярная фаза';
      } else {
        const half = Math.round(forecast.estimatedCycleLength / 2);
        if (cycleDay > half) {
          phase = 'luteal';
          phaseLabel = 'Лютеиновая фаза';
        } else {
          phase = 'follicular';
          phaseLabel = 'Фолликулярная фаза';
        }
      }
      fertilityLevel = 'low';
      fertilityLabel = 'Низкая';
    }

    return {
      date: isoDate,
      isToday,
      isFuture,
      isPast,
      isActualPeriod,
      flow,
      isPredictedPeriod: !isActualPeriod && !isDelayedDay && isPredictedPeriod,
      isDelayedDay: !isActualPeriod && isDelayedDay,
      isFertile: !isActualPeriod && !isDelayedDay && !isPredictedPeriod && isFertile,
      isOvulation: !isActualPeriod && !isDelayedDay && !isPredictedPeriod && isOvulation,
      ovulationConfirmedByTest: ovulationConfirmed,
      cycleDay,
      cycleNumber,
      phase,
      phaseLabel,
      fertilityLevel,
      fertilityLabel,
      dailyLog,
    };
  }

  const API = {
    MODEL_VERSION,
    LUTEAL_DAYS,
    TYPICAL_MIN_CYCLE,
    TYPICAL_MAX_CYCLE,
    DateUtil,
    extractPeriodEpisodes,
    extractCycles,
    computeForecast,
    getDayInfo,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (root) {
    root.LunaPrediction = API;
  }
})(typeof window !== 'undefined' ? window : globalThis);
