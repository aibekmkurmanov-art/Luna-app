(function (root) {
  'use strict';

  const D = root.LunaPrediction.DateUtil;

  function polar(cx, cy, r, angleDeg) {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad),
    };
  }

  function arcPath(cx, cy, r, startDeg, endDeg) {
    const span = endDeg - startDeg;
    if (span <= 0.1) return '';
    const clampedEnd = span >= 359.9 ? startDeg + 359.9 : endDeg;
    const start = polar(cx, cy, r, clampedEnd);
    const end = polar(cx, cy, r, startDeg);
    const largeArc = clampedEnd - startDeg > 180 ? 1 : 0;
    return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
  }

  function render(forecast, todayInfo) {
    const cx = 130;
    const cy = 130;
    const r = 104;
    const stroke = 18;

    if (!forecast || !forecast.hasHistory) {
      return `
        <div class="hero-ring-wrap">
          <svg class="hero-ring-svg" viewBox="0 0 260 260" aria-hidden="true">
            <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#EFE6E2" stroke-width="${stroke}" />
            <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(229,77,110,0.32)" stroke-width="2" stroke-dasharray="5 9" />
          </svg>
          <div class="hero-ring-center">
            <span class="phase-pill is-neutral">Начало истории</span>
            <div class="hero-ring-value">Нет записей</div>
            <div class="hero-ring-sub">Отметьте первый день<br>последней менструации</div>
          </div>
        </div>
      `;
    }

    const cycleLen = Math.max(forecast.estimatedCycleLength || 28, 18);
    const periodLen = Math.min(forecast.estimatedPeriodLength || 5, cycleLen - 4);
    const dayToAngle = (dayNum) => ((dayNum - 0.5) / cycleLen) * 360;

    // Menstrual arc
    const pStartAngle = 3;
    const pEndAngle = Math.max(pStartAngle + 8, (periodLen / cycleLen) * 360 - 3);

    // Fertile arc & ovulation day
    const ovOffset = D.diffDays(forecast.currentCycle.startDate, forecast.predictedOvulationDate) + 1;
    const clampedOv = Math.max(periodLen + 2, Math.min(cycleLen - 4, ovOffset));
    const fertStartDay = Math.max(periodLen + 1, clampedOv - 5);
    const fertStartAngle = ((fertStartDay - 1) / cycleLen) * 360 + 2;
    const fertEndAngle = (clampedOv / cycleLen) * 360 + 2;
    const ovPt = polar(cx, cy, r, dayToAngle(clampedOv));

    // Upcoming cycle turn subtle dashed arc at top
    const nextArc = arcPath(cx, cy, r, 344, 358);

    // Current day marker dot
    const curDay = forecast.currentCycleDay || 1;
    const markerDay = forecast.isDelayed ? cycleLen : Math.max(1, Math.min(cycleLen, curDay));
    const markerAngle = forecast.isDelayed ? 356 : dayToAngle(markerDay);
    const dot = polar(cx, cy, r, markerAngle);

    let phasePillClass = 'is-neutral';
    let dotFill = '#1F171A';
    let dotHalo = 'rgba(31, 23, 26, 0.14)';
    let phaseText = todayInfo ? todayInfo.phaseLabel : 'Текущий цикл';
    let headline = `${curDay}-й день`;
    let subtitle = '';

    if (forecast.isDelayed) {
      phasePillClass = 'is-delayed';
      dotFill = '#C97A16';
      dotHalo = 'rgba(201, 122, 22, 0.24)';
      phaseText = 'Задержка';
      headline = `+${forecast.delayDays} ${D.pluralRu(forecast.delayDays, 'день', 'дня', 'дней')}`;
      subtitle = `Ожидались ${D.formatDayMonth(forecast.predictedPeriodStart)}<br><span class="hero-ring-daymeta">${curDay}-й день цикла</span>`;
    } else if (todayInfo && todayInfo.phase === 'menstrual') {
      phasePillClass = 'is-period';
      dotFill = '#E54D6E';
      dotHalo = 'rgba(229, 77, 110, 0.26)';
      phaseText = 'Менструация';
      headline = `${curDay}-й день`;
      subtitle = `Прогноз след.: ${D.formatDayMonth(forecast.predictedPeriodStart)}`;
    } else if (todayInfo && todayInfo.phase === 'ovulation') {
      phasePillClass = 'is-ovulation';
      dotFill = '#1D9A8E';
      dotHalo = 'rgba(29, 154, 142, 0.28)';
      phaseText = forecast.ovulationConfirmedByTest ? 'Овуляция · тест +' : 'Овуляция';
      headline = `${curDay}-й день`;
      subtitle = `Пик фертильности сегодня`;
    } else if (todayInfo && todayInfo.phase === 'fertile') {
      phasePillClass = 'is-fertile';
      dotFill = '#1D9A8E';
      dotHalo = 'rgba(29, 154, 142, 0.24)';
      phaseText = 'Фертильное окно';
      headline = `${curDay}-й день`;
      const daysToOv = D.diffDays(forecast.today, forecast.predictedOvulationDate);
      subtitle =
        daysToOv > 0
          ? `Овуляция через ${daysToOv} ${D.pluralRu(daysToOv, 'день', 'дня', 'дней')}`
          : `Повышенная вероятность`;
    } else {
      const daysLeft = forecast.daysUntilPeriod;
      if (todayInfo && todayInfo.phase === 'luteal') {
        phaseText = 'Лютеиновая фаза';
        phasePillClass = 'is-luteal';
        dotFill = '#B0526B';
        dotHalo = 'rgba(176, 82, 107, 0.20)';
      } else {
        phaseText = 'Фолликулярная фаза';
        phasePillClass = 'is-follicular';
        dotFill = '#5E7C83';
        dotHalo = 'rgba(94, 124, 131, 0.20)';
      }
      headline = `${curDay}-й день`;
      if (daysLeft === 0) {
        subtitle = 'Месячные ожидаются сегодня';
      } else if (forecast.regularity === 'irregular' || forecast.confidence === 'low') {
        subtitle = `Окно: ${D.formatDayMonthRange(forecast.predictedPeriodRangeStart, forecast.predictedPeriodRangeEnd)}`;
      } else {
        subtitle = `До месячных ~${daysLeft} ${D.pluralRu(daysLeft, 'день', 'дня', 'дней')}`;
      }
    }

    const delayArc = forecast.isDelayed
      ? `<path d="${arcPath(cx, cy, r, pEndAngle + 4, 355)}" fill="none" stroke="rgba(201,122,22,0.45)" stroke-width="5" stroke-dasharray="5 7" stroke-linecap="round" />`
      : '';

    return `
      <div class="hero-ring-wrap">
        <svg class="hero-ring-svg" viewBox="0 0 260 260" aria-hidden="true">
          <defs>
            <linearGradient id="lunaRoseGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#F06A86" />
              <stop offset="100%" stop-color="#D93B5E" />
            </linearGradient>
            <linearGradient id="lunaTealGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#35B8AC" />
              <stop offset="100%" stop-color="#17877C" />
            </linearGradient>
          </defs>

          <!-- Base track -->
          <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#F1E8E4" stroke-width="${stroke}" />

          <!-- Menstrual phase arc -->
          <path d="${arcPath(cx, cy, r, pStartAngle, pEndAngle)}" fill="none" stroke="url(#lunaRoseGrad)" stroke-width="${stroke}" stroke-linecap="round" />

          <!-- Fertile window arc -->
          <path d="${arcPath(cx, cy, r, fertStartAngle, fertEndAngle)}" fill="none" stroke="url(#lunaTealGrad)" stroke-width="${stroke - 2}" stroke-linecap="round" opacity="0.88" />

          <!-- Subtle preview dash for upcoming cycle -->
          <path d="${nextArc}" fill="none" stroke="rgba(229,77,110,0.42)" stroke-width="3" stroke-dasharray="4 6" stroke-linecap="round" />

          ${delayArc}

          <!-- Ovulation marker ring -->
          <circle cx="${ovPt.x.toFixed(2)}" cy="${ovPt.y.toFixed(2)}" r="6" fill="#FFFFFF" stroke="#1D9A8E" stroke-width="2.5" />

          <!-- Today position indicator -->
          <circle cx="${dot.x.toFixed(2)}" cy="${dot.y.toFixed(2)}" r="15" fill="${dotHalo}" class="${forecast.isDelayed ? 'ring-pulse' : ''}" />
          <circle cx="${dot.x.toFixed(2)}" cy="${dot.y.toFixed(2)}" r="8.5" fill="#FFFFFF" stroke="${dotFill}" stroke-width="3" />
        </svg>

        <div class="hero-ring-center">
          <span class="phase-pill ${phasePillClass}">${phaseText}</span>
          <div class="hero-ring-value">${headline}</div>
          <div class="hero-ring-sub">${subtitle}</div>
        </div>
      </div>
    `;
  }

  root.LunaRing = { render };
})(typeof window !== 'undefined' ? window : globalThis);
