(function () {
  'use strict';

  const Pred = window.LunaPrediction;
  const D = Pred.DateUtil;
  const Store = window.LunaStore;
  const Icons = window.LunaIcons;
  const Ring = window.LunaRing;

  const today = D.todayISO();
  const todayParsed = D.parseISO(today);

  const ui = {
    activeTab: 'home', // 'home' | 'calendar' | 'cycles'
    calendarYear: todayParsed.y,
    calendarMonth: todayParsed.m - 1, // 0..11
    selectedDate: today,
    calendarEditMode: false,
    activeFlow: 'medium',
    onboardingStep: 1,
    onboardingDraft: {
      goal: 'track',
      lastPeriodStart: D.addDays(today, -12),
      skipLastPeriod: false,
      periodLength: 5,
      averageCycleLength: 28,
      regularity: 'regular',
      birthYear: '',
    },
    toastTimer: null,
  };

  const viewRoot = document.getElementById('view-root');
  const appScroll = document.getElementById('app-scroll');
  const glassNav = document.getElementById('glass-nav');
  const bottomFade = document.getElementById('bottom-fade');
  const toastEl = document.getElementById('toast');
  const sheetBackdrop = document.getElementById('sheet-backdrop');
  const sheetContainer = document.getElementById('sheet-container');
  const importFileInput = document.getElementById('import-file-input');

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-visible');
    if (ui.toastTimer) clearTimeout(ui.toastTimer);
    ui.toastTimer = setTimeout(() => {
      toastEl.classList.remove('is-visible');
    }, 2400);
  }

  function flowLabel(flow) {
    if (flow === 'light') return 'Лёгкие';
    if (flow === 'heavy') return 'Обильные';
    return 'Средние';
  }

  function confidenceLabel(conf) {
    if (conf === 'high') return 'Высокая точность';
    if (conf === 'medium') return 'Средняя точность';
    return 'Низкая точность';
  }

  function regularityLabel(reg) {
    if (reg === 'regular') return 'Регулярный';
    if (reg === 'moderate') return 'Умеренный';
    return 'Нерегулярный';
  }

  function phaseInsight(phase, goal, forecast) {
    if (!forecast || !forecast.hasHistory) {
      return {
        title: 'С чего начать',
        text: 'Отметьте фактические дни последней менструации — «Луна» сразу рассчитает текущий день цикла, предварительный прогноз следующих месячных и предполагаемое фертильное окно.',
      };
    }
    switch (phase) {
      case 'menstrual':
        return {
          title: 'Время бережного режима',
          text: 'Уровень эстрогена и прогестерона сейчас минимален. Полезно больше отдыхать, пить тёплую воду, следить за уровнем железа и отмечать интенсивность кровотечения.',
        };
      case 'follicular':
        return {
          title: 'Подъём сил и фокуса',
          text: 'Эстроген постепенно растёт — часто улучшается настроение, концентрация и переносимость нагрузок. Хороший период для планов, спорта и новых задач.',
        };
      case 'fertile':
        return {
          title: goal === 'conceive' ? 'Фертильное окно активно' : 'Повышенная фертильность',
          text: goal === 'conceive'
            ? 'Сейчас вероятность зачатия выше обычного. Для более точного ориентира можно отмечать результаты тестов на овуляцию прямо в этом окне.'
            : 'Ожидается приближение овуляции. Помните, что календарный прогноз — лишь оценка, а не надёжный метод контрацепции.',
        };
      case 'ovulation':
        return {
          title: forecast.ovulationConfirmedByTest ? 'Овуляция уточнена по тесту' : 'Предполагаемый день овуляции',
          text: forecast.ovulationConfirmedByTest
            ? 'Положительный тест на овуляцию учтён моделью: дата предполагаемой овуляции и следующих месячных обновлены.'
            : 'Пик фертильности по календарной модели. Отметка положительного теста на овуляцию помогает точнее определить дату следующего цикла.',
        };
      case 'luteal':
        return {
          title: 'Спокойный ритм',
          text: 'Прогестерон преобладает: тело готовится к новому циклу. Ближе к концу фазы возможны утомляемость, чувствительность груди или смена настроения.',
        };
      case 'delayed':
        return {
          title: 'Ожидаемая дата прошла',
          text: '«Луна» не превращает прогноз в фактическую запись автоматически. Задержка может быть связана со стрессом, сменой режима, перелётом или другими причинами. Как только месячные начнутся, отметьте дату — история и прогноз пересчитаются.',
        };
      default:
        return {
          title: 'Наблюдение за циклом',
          text: 'Чем больше фактических циклов сохранено в истории, тем точнее алгоритм адаптируется к вашей индивидуальной длительности и разбросу.',
        };
    }
  }

  function openSheet(html) {
    sheetContainer.innerHTML = `<div class="sheet-handle"></div>${html}`;
    sheetBackdrop.classList.add('is-open');
    sheetContainer.classList.add('is-open');
    sheetBackdrop.setAttribute('aria-hidden', 'false');
    sheetContainer.setAttribute('aria-hidden', 'false');
  }

  function closeSheet() {
    sheetBackdrop.classList.remove('is-open');
    sheetContainer.classList.remove('is-open');
    sheetBackdrop.setAttribute('aria-hidden', 'true');
    sheetContainer.setAttribute('aria-hidden', 'true');
  }

  function updateNavChrome(showNav) {
    glassNav.classList.toggle('is-hidden', !showNav);
    bottomFade.classList.toggle('is-hidden', !showNav);
    appScroll.classList.toggle('is-onboarding', !showNav);
    if (showNav) {
      glassNav.querySelectorAll('.nav-tab').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.tab === ui.activeTab);
      });
    }
  }

  function render() {
    const state = Store.getState();
    const curToday = D.todayISO();

    if (!state.profile.onboardingCompleted) {
      updateNavChrome(false);
      viewRoot.innerHTML = `<div class="view-panel">${renderOnboarding()}</div>`;
      return;
    }

    updateNavChrome(true);
    const forecast = Pred.computeForecast(state, curToday);

    let html = '';
    if (ui.activeTab === 'home') {
      html = renderHome(state, forecast, curToday);
    } else if (ui.activeTab === 'calendar') {
      html = renderCalendar(state, forecast, curToday);
    } else {
      html = renderCycles(state, forecast, curToday);
    }
    viewRoot.innerHTML = `<div class="view-panel">${html}</div>`;
  }

  /* =========================================================
     ONBOARDING (3 STEPS)
     ========================================================= */

  function renderOnboarding() {
    const d = ui.onboardingDraft;
    const step = ui.onboardingStep;
    const curToday = D.todayISO();

    const dots = [1, 2, 3]
      .map((i) => `<span class="onb-dot ${i === step ? 'is-active' : ''}"></span>`)
      .join('');

    let body = '';
    let footer = '';

    if (step === 1) {
      body = `
        <h1 class="onb-title">Забота о цикле<br>без лишнего шума</h1>
        <p class="onb-desc">Выберите основную цель — от неё зависят подсказки и акценты на главном экране.</p>

        <button type="button" class="goal-card ${d.goal === 'track' ? 'is-selected' : ''}" data-action="onb-goal" data-goal="track">
          <div class="goal-icon">${Icons.droplet(20, true)}</div>
          <div>
            <div class="goal-title">Отслеживание цикла</div>
            <div class="goal-desc">Прогноз месячных, календарь, задержки, история и закономерности.</div>
          </div>
        </button>

        <button type="button" class="goal-card is-teal ${d.goal === 'conceive' ? 'is-selected' : ''}" data-action="onb-goal" data-goal="conceive">
          <div class="goal-icon">${Icons.sparkles(20)}</div>
          <div>
            <div class="goal-title">Планирование беременности</div>
            <div class="goal-desc">Фокус на фертильном окне, овуляции и отметках тестов на овуляцию.</div>
          </div>
        </button>

        <div class="onb-privacy-note">
          ${Icons.shield(18)}
          <span>Все данные хранятся <strong>только на этом устройстве</strong>. Без аккаунта, облака и передачи третьим лицам.</span>
        </div>
      `;
      footer = `
        <button type="button" class="btn btn-primary btn-block" data-action="onb-next">Продолжить</button>
        <button type="button" class="text-link" data-action="load-demo-regular">Посмотреть с демо-данными</button>
      `;
    } else if (step === 2) {
      const quickDates = [
        { label: 'Сегодня', iso: curToday },
        { label: '3 дня назад', iso: D.addDays(curToday, -3) },
        { label: 'Неделю назад', iso: D.addDays(curToday, -7) },
        { label: '2 недели назад', iso: D.addDays(curToday, -14) },
      ];
      body = `
        <h1 class="onb-title">Когда начались<br>последние месячные?</h1>
        <p class="onb-desc">Это поможет определить текущий день цикла и построить первый ориентир.</p>

        <div class="onb-field">
          <label class="onb-field-label" for="onb-last-date">Первый день последней менструации</label>
          <input type="date" id="onb-last-date" class="input-control" value="${esc(d.skipLastPeriod ? '' : d.lastPeriodStart)}" max="${esc(curToday)}" ${d.skipLastPeriod ? 'disabled' : ''} />
          <div class="quick-chips">
            ${quickDates
              .map(
                (q) =>
                  `<button type="button" class="chip ${!d.skipLastPeriod && d.lastPeriodStart === q.iso ? 'is-active' : ''}" data-action="onb-quick-date" data-date="${q.iso}">${q.label}</button>`
              )
              .join('')}
          </div>
        </div>

        <div class="onb-field">
          <span class="onb-field-label">Обычная длительность кровотечения</span>
          <div class="stepper">
            <button type="button" class="stepper-btn" data-action="onb-period-dec" aria-label="Меньше">${Icons.minus(18)}</button>
            <div class="stepper-val tabular">${d.periodLength}<span class="stepper-unit">${D.pluralRu(d.periodLength, 'день', 'дня', 'дней')}</span></div>
            <button type="button" class="stepper-btn" data-action="onb-period-inc" aria-label="Больше">${Icons.plus(18)}</button>
          </div>
        </div>

        <button type="button" class="text-link" data-action="onb-toggle-skip">
          ${d.skipLastPeriod ? '✓ Укажу дату позже (начну с пустой истории)' : 'Не помню дату — пропустить пока'}
        </button>
      `;
      footer = `
        <div class="onb-footer-row">
          <button type="button" class="btn btn-ghost" data-action="onb-back">Назад</button>
          <button type="button" class="btn btn-primary" style="flex:1" data-action="onb-next">Далее</button>
        </div>
      `;
    } else {
      body = `
        <h1 class="onb-title">Немного о вашем<br>обычном цикле</h1>
        <p class="onb-desc">Не страшно, если не знаете точно: по мере записей алгоритм сам подстроится под ваши данные.</p>

        <div class="onb-field">
          <span class="onb-field-label">Средняя длина цикла (от 1-го дня до следующего)</span>
          <div class="stepper">
            <button type="button" class="stepper-btn" data-action="onb-cycle-dec" aria-label="Меньше">${Icons.minus(18)}</button>
            <div class="stepper-val tabular">${d.averageCycleLength}<span class="stepper-unit">${D.pluralRu(d.averageCycleLength, 'день', 'дня', 'дней')}</span></div>
            <button type="button" class="stepper-btn" data-action="onb-cycle-inc" aria-label="Больше">${Icons.plus(18)}</button>
          </div>
        </div>

        <div class="onb-field">
          <span class="onb-field-label">Насколько цикл регулярен?</span>
          <div class="reg-grid">
            <button type="button" class="reg-pill ${d.regularity === 'regular' ? 'is-active' : ''}" data-action="onb-reg" data-reg="regular">Регулярный</button>
            <button type="button" class="reg-pill ${d.regularity === 'somewhat' ? 'is-active' : ''}" data-action="onb-reg" data-reg="somewhat">Плавает</button>
            <button type="button" class="reg-pill ${d.regularity === 'irregular' ? 'is-active' : ''}" data-action="onb-reg" data-reg="irregular">Нерегулярный</button>
          </div>
        </div>

        <div class="onb-field">
          <label class="onb-field-label" for="onb-birth-year">Год рождения (необязательно)</label>
          <input type="number" id="onb-birth-year" class="input-control tabular" placeholder="Например, 1998" min="1940" max="2018" value="${esc(d.birthYear)}" />
        </div>
      `;
      footer = `
        <div class="onb-footer-row">
          <button type="button" class="btn btn-ghost" data-action="onb-back">Назад</button>
          <button type="button" class="btn btn-primary" style="flex:1" data-action="onb-finish">Начать</button>
        </div>
      `;
    }

    return `
      <div class="onb-shell">
        <div class="onb-top">
          <div class="onb-brand">${Icons.logo(24)}<span>Луна</span></div>
          <div class="onb-dots">${dots}</div>
        </div>
        <div class="onb-body">${body}</div>
        <div class="onb-footer">${footer}</div>
      </div>
    `;
  }

  /* =========================================================
     HOME TAB («Сегодня»)
     ========================================================= */

  function renderHome(state, forecast, curToday) {
    const todayInfo = Pred.getDayInfo(curToday, state, forecast, curToday);
    const goal = state.profile.goal;
    const isBleeding = Boolean(state.periodDays[curToday]);
    const todayLog = state.dailyLogs[curToday] || { ovulationTest: null, note: '' };

    const primaryCtaLabel = isBleeding
      ? 'Изменить месячные'
      : forecast.isDelayed
      ? 'Месячные начались'
      : 'Отметить месячные';

    const confClass =
      forecast.confidence === 'high' ? 'is-high' : forecast.confidence === 'medium' ? 'is-medium' : 'is-low';

    let statusBanner = '';
    if (forecast.hasHistory && forecast.isDelayed) {
      statusBanner = `
        <div class="delay-banner">
          ${Icons.alert(18)}
          <div>
            <strong>Задержка ${forecast.delayDays} ${D.pluralRu(forecast.delayDays, 'день', 'дня', 'дней')}.</strong>
            Прогноз на ${D.formatDayMonth(forecast.predictedPeriodStart)} не сохраняется автоматически как факт — отметьте начало, когда оно произойдёт.
          </div>
        </div>
      `;
    } else if (forecast.hasHistory && (forecast.regularity === 'irregular' || forecast.confidence === 'low')) {
      statusBanner = `
        <div class="uncertainty-banner">
          ${Icons.alert(18)}
          <div>
            <strong>${forecast.regularity === 'irregular' ? 'Нерегулярный цикл' : 'Мало завершённых циклов'}.</strong>
            Вместо одной точной даты показываем диапазон: <strong>${D.formatDayMonthRange(forecast.predictedPeriodRangeStart, forecast.predictedPeriodRangeEnd)}</strong> (±${forecast.uncertaintyDays} дн.).
          </div>
        </div>
      `;
    }

    const insight = phaseInsight(todayInfo.phase, goal, forecast);

    const recentCompleted = forecast.completedCycles.slice(-3).reverse();
    const maxBarLen = Math.max(
      35,
      ...recentCompleted.map((c) => c.length),
      forecast.estimatedCycleLength || 28
    );

    const recentHtml = recentCompleted.length
      ? recentCompleted
          .map((c) => {
            const pPct = Math.max(10, Math.round((c.periodLength / maxBarLen) * 100));
            const restPct = Math.max(12, Math.round(((c.length - c.periodLength) / maxBarLen) * 100));
            return `
              <div class="mini-cycle-row">
                <div class="mini-cycle-meta">
                  <div class="mini-cycle-title">${D.formatShortMonth(c.startDate)}</div>
                  <div class="mini-cycle-dates">${D.formatDayMonth(c.startDate)}</div>
                </div>
                <div class="cycle-bar-track">
                  <div class="cycle-bar-period" style="width:${pPct}%"></div>
                  <div class="cycle-bar-rest ${c.isOutlier ? 'is-outlier' : ''}" style="width:${restPct}%"></div>
                </div>
                <div class="mini-cycle-len tabular">${c.length} дн.</div>
              </div>
            `;
          })
          .join('')
      : `<div class="empty-state">Завершённые циклы появятся после записи двух и более менструаций.</div>`;

    const fertCard = `
      <div class="card">
        <div class="card-header-row">
          <h2 class="card-title">
            <span class="card-title-icon is-teal">${Icons.sparkles(16)}</span>
            Овуляция и фертильность
          </h2>
          <span class="conf-badge ${confClass}">${confidenceLabel(forecast.confidence)}</span>
        </div>
        ${
          forecast.hasHistory
            ? `
              <div class="kv-grid">
                <div class="kv-box">
                  <div class="kv-label">${forecast.ovulationConfirmedByTest ? 'Овуляция (по тесту)' : 'Прогноз овуляции'}</div>
                  <div class="kv-value tabular">${D.formatDayMonth(forecast.predictedOvulationDate)}</div>
                </div>
                <div class="kv-box">
                  <div class="kv-label">Фертильное окно</div>
                  <div class="kv-value tabular">${D.formatDayMonthRange(forecast.fertileWindowStart, forecast.fertileWindowEnd)}</div>
                </div>
              </div>
              <div class="ov-test-bar">
                <span class="ov-test-label">Тест на овуляцию сегодня</span>
                <div class="ov-test-btns">
                  <button type="button" class="chip is-teal ${todayLog.ovulationTest === 'positive' ? 'is-active' : ''}" data-action="quick-ov-test" data-val="positive">+</button>
                  <button type="button" class="chip ${todayLog.ovulationTest === 'negative' ? 'is-active' : ''}" data-action="quick-ov-test" data-val="negative">−</button>
                </div>
              </div>
            `
            : `<div class="empty-state" style="padding:10px 4px">Добавьте дату последней менструации, чтобы увидеть прогноз овуляции.</div>`
        }
        <p class="disclaimer">Прогнозы овуляции и фертильного окна носят справочный характер и не являются надёжным методом контрацепции.</p>
      </div>
    `;

    const insightCard = `
      <div class="card">
        <div class="card-header-row">
          <h2 class="card-title">
            <span class="card-title-icon is-rose">${Icons.heart(15)}</span>
            ${esc(insight.title)}
          </h2>
        </div>
        <p class="insight-text">${esc(insight.text)}</p>
      </div>
    `;

    return `
      <div class="top-bar">
        <div class="top-date-block">
          <div class="top-eyebrow">${Icons.logo(15)}<span>${goal === 'conceive' ? 'Планирование' : 'Трекер цикла'}</span></div>
          <h1 class="top-title">Сегодня</h1>
          <div class="top-subtitle">${D.formatFullDate(curToday)}</div>
        </div>
        <div class="privacy-badge">${Icons.shield(13)}<span>Локально</span></div>
      </div>

      <div class="card hero-card">
        ${Ring.render(forecast, todayInfo)}
        <div class="hero-actions">
          <button type="button" class="btn btn-primary" data-action="open-log-period">
            ${Icons.droplet(16, true)}
            <span>${primaryCtaLabel}</span>
          </button>
          <button type="button" class="btn btn-ghost" data-action="goto-calendar" aria-label="Открыть календарь">
            ${Icons.calendar(18)}
          </button>
        </div>
        ${statusBanner}
      </div>

      ${goal === 'conceive' ? fertCard + insightCard : insightCard + fertCard}

      <div class="card">
        <div class="card-header-row">
          <h2 class="card-title">Последние циклы</h2>
          <button type="button" class="chip" data-action="goto-cycles">История →</button>
        </div>
        <div class="kv-grid" style="margin-bottom:8px">
          <div class="kv-box">
            <div class="kv-label">Оценка цикла</div>
            <div class="kv-value tabular">${forecast.estimatedCycleLength} дн.</div>
          </div>
          <div class="kv-box">
            <div class="kv-label">Кровотечение</div>
            <div class="kv-value tabular">~${forecast.estimatedPeriodLength} дн.</div>
          </div>
        </div>
        ${recentHtml}
      </div>
    `;
  }

  /* =========================================================
     CALENDAR TAB («Календарь»)
     ========================================================= */

  function renderCalendar(state, forecast, curToday) {
    const matrix = D.getMonthMatrix(ui.calendarYear, ui.calendarMonth);
    const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

    const cellsHtml = matrix
      .map((cell) => {
        const info = Pred.getDayInfo(cell.iso, state, forecast, curToday);
        const classes = ['cal-cell'];
        if (!cell.inCurrentMonth) classes.push('is-outside');
        if (info.isActualPeriod) {
          classes.push('is-actual', 'flow-' + (info.flow || 'medium'));
        } else if (info.isDelayedDay) {
          classes.push('is-delayed');
        } else if (info.isPredictedPeriod) {
          classes.push('is-predicted');
        } else if (info.isOvulation) {
          classes.push('is-ovulation');
        } else if (info.isFertile) {
          classes.push('is-fertile');
        }
        if (info.isToday) classes.push('is-today');
        if (!ui.calendarEditMode && ui.selectedDate === cell.iso) classes.push('is-selected');
        if (ui.calendarEditMode) classes.push('is-edit-mode');
        const disabled = ui.calendarEditMode && info.isFuture;
        if (disabled) classes.push('is-future-disabled');

        const dots = [];
        if (info.dailyLog && info.dailyLog.ovulationTest === 'positive') {
          dots.push('<span class="cal-mini-dot is-pos"></span>');
        } else if (info.isOvulation && !info.isActualPeriod) {
          dots.push('<span class="cal-mini-dot is-ov"></span>');
        }
        if (info.dailyLog && info.dailyLog.note) {
          dots.push('<span class="cal-mini-dot is-note"></span>');
        }

        return `
          <button type="button" class="${classes.join(' ')}" data-action="cal-day" data-date="${cell.iso}" ${disabled ? 'disabled' : ''}>
            <div class="cal-day-inner tabular">
              <span>${cell.day}</span>
              ${dots.length ? `<div class="cal-dot-row">${dots.join('')}</div>` : ''}
            </div>
          </button>
        `;
      })
      .join('');

    const editBar = ui.calendarEditMode
      ? `
        <div class="cal-edit-bar">
          <div class="cal-edit-top">
            <span>Нажимайте на дни (сегодня и раньше)</span>
            <button type="button" class="chip is-active" data-action="toggle-cal-edit">Готово</button>
          </div>
          <div class="flow-picker">
            <button type="button" class="flow-btn ${ui.activeFlow === 'light' ? 'is-active' : ''}" data-action="set-active-flow" data-flow="light">${Icons.droplet(13, false)} Лёгкие</button>
            <button type="button" class="flow-btn ${ui.activeFlow === 'medium' ? 'is-active' : ''}" data-action="set-active-flow" data-flow="medium">${Icons.droplet(13, true)} Средние</button>
            <button type="button" class="flow-btn ${ui.activeFlow === 'heavy' ? 'is-active' : ''}" data-action="set-active-flow" data-flow="heavy">${Icons.droplet(15, true)} Обильные</button>
          </div>
        </div>
      `
      : '';

    const selInfo = Pred.getDayInfo(ui.selectedDate, state, forecast, curToday);
    const selLog = selInfo.dailyLog || { ovulationTest: null, note: '' };

    const badgeClass =
      selInfo.phase === 'menstrual'
        ? 'is-period'
        : selInfo.phase === 'delayed'
        ? 'is-delayed'
        : selInfo.phase === 'ovulation' || selInfo.phase === 'fertile'
        ? 'is-ovulation'
        : selInfo.phase === 'predicted_period'
        ? 'is-period'
        : selInfo.phase === 'luteal'
        ? 'is-luteal'
        : selInfo.phase === 'follicular'
        ? 'is-follicular'
        : 'is-neutral';

    const selectedCard = `
      <div class="card" style="margin-top:12px">
        <div class="day-card-header">
          <div>
            <h2 class="day-card-title">${D.formatDayMonth(selInfo.date)}</h2>
            <div class="day-card-meta">
              ${selInfo.cycleDay ? `${selInfo.cycleDay}-й день цикла` : 'Вне зарегистрированных циклов'}
              ${selInfo.isFuture ? ' · Прогноз' : selInfo.isToday ? ' · Сегодня' : ''}
            </div>
          </div>
          <span class="phase-pill ${badgeClass}">${esc(selInfo.phaseLabel)}</span>
        </div>

        <div class="kv-grid">
          <div class="kv-box">
            <div class="kv-label">Фертильность</div>
            <div class="kv-value">${esc(selInfo.fertilityLabel)}</div>
          </div>
          <div class="kv-box">
            <div class="kv-label">Статус записи</div>
            <div class="kv-value">
              ${
                selInfo.isActualPeriod
                  ? `Факт · ${flowLabel(selInfo.flow)}`
                  : selInfo.isDelayedDay
                  ? 'Задержка'
                  : selInfo.isPredictedPeriod
                  ? 'Ожидается'
                  : selInfo.isFuture
                  ? 'Прогноз'
                  : 'Обычный день'
              }
            </div>
          </div>
        </div>

        ${
          selLog.note
            ? `<div style="margin-top:10px;padding:10px 12px;border-radius:12px;background:#FAF7F5;font-size:13px;color:var(--ink-soft);line-height:1.45">${esc(selLog.note)}</div>`
            : ''
        }

        ${
          selInfo.isFuture
            ? `<p class="disclaimer" style="margin-top:10px">Будущие даты отображают прогноз — фактические месячные можно отмечать только за сегодняшний и прошедшие дни.</p>`
            : `
              <div class="day-actions">
                <button type="button" class="btn btn-sm ${selInfo.isActualPeriod ? 'btn-soft' : 'btn-primary'}" data-action="toggle-selected-period">
                  ${Icons.droplet(14, selInfo.isActualPeriod)}
                  <span>${selInfo.isActualPeriod ? 'Убрать отметку' : 'Отметить месячные'}</span>
                </button>
                <button type="button" class="btn btn-sm btn-ghost" data-action="open-day-note" data-date="${selInfo.date}">
                  ${Icons.note(14)}
                  <span>${selLog.note || selLog.ovulationTest ? 'Заметка / тест' : 'Добавить заметку'}</span>
                </button>
              </div>
              <div class="ov-test-bar" style="margin-top:10px">
                <span class="ov-test-label">Тест на овуляцию</span>
                <div class="ov-test-btns">
                  <button type="button" class="chip is-teal ${selLog.ovulationTest === 'positive' ? 'is-active' : ''}" data-action="set-day-ov-test" data-date="${selInfo.date}" data-val="positive">Полож.</button>
                  <button type="button" class="chip ${selLog.ovulationTest === 'negative' ? 'is-active' : ''}" data-action="set-day-ov-test" data-date="${selInfo.date}" data-val="negative">Отриц.</button>
                </div>
              </div>
            `
        }
      </div>
    `;

    return `
      <div class="top-bar" style="margin-bottom:10px">
        <div class="top-date-block">
          <h1 class="top-title">Календарь</h1>
        </div>
        <button type="button" class="btn btn-sm ${ui.calendarEditMode ? 'btn-primary' : 'btn-soft'}" data-action="toggle-cal-edit">
          ${ui.calendarEditMode ? Icons.check(15) : Icons.edit(14)}
          <span>${ui.calendarEditMode ? 'Готово' : 'Отметить дни'}</span>
        </button>
      </div>

      ${editBar}

      <div class="card cal-card">
        <div class="cal-header">
          <div class="cal-month-nav">
            <button type="button" class="icon-btn" data-action="cal-prev" aria-label="Предыдущий месяц">${Icons.chevronLeft(18)}</button>
            <div class="cal-month-title">${D.formatMonthYear(ui.calendarYear, ui.calendarMonth)}</div>
            <button type="button" class="icon-btn" data-action="cal-next" aria-label="Следующий месяц">${Icons.chevronRight(18)}</button>
          </div>
          <button type="button" class="chip" data-action="cal-today">Сегодня</button>
        </div>

        <div class="cal-weekdays">
          ${weekdays.map((w) => `<div>${w}</div>`).join('')}
        </div>

        <div class="cal-grid">
          ${cellsHtml}
        </div>

        <div class="cal-legend">
          <span class="legend-item"><span class="legend-swatch is-actual"></span>Факт</span>
          <span class="legend-item"><span class="legend-swatch is-predicted"></span>Прогноз</span>
          <span class="legend-item"><span class="legend-swatch is-fertile"></span>Фертильно</span>
          <span class="legend-item"><span class="legend-swatch is-ov"></span>Овуляция</span>
          <span class="legend-item"><span class="legend-swatch is-delayed"></span>Задержка</span>
        </div>
      </div>

      ${selectedCard}
    `;
  }

  /* =========================================================
     CYCLES TAB («Циклы»)
     ========================================================= */

  function renderCycles(state, forecast, curToday) {
    const completed = forecast.completedCycles.slice().reverse();
    const maxLen = Math.max(
      35,
      ...completed.map((c) => c.length),
      forecast.currentCycle ? forecast.currentCycle.length : 28
    );

    const historyItems = [];
    if (forecast.currentCycle) {
      const c = forecast.currentCycle;
      const pPct = Math.max(8, Math.round((c.periodLength / maxLen) * 100));
      historyItems.push(`
        <button type="button" class="cycle-item" data-action="open-edit-episode" data-start="${c.periodStart}" data-end="${c.periodEnd}" data-flow="${c.dominantFlow}">
          <div class="cycle-item-top">
            <span class="cycle-item-title">Текущий цикл <span class="tag-current">идёт</span></span>
            <span class="cycle-item-len tabular">${c.currentDay} дн.</span>
          </div>
          <div class="cycle-bar-track">
            <div class="cycle-bar-period" style="width:${pPct}%"></div>
            <div class="cycle-bar-rest" style="width:${Math.max(4, Math.round(((c.currentDay - c.periodLength) / maxLen) * 100))}%"></div>
          </div>
          <div class="cycle-item-dates">
            <span>с ${D.formatDayMonth(c.startDate)} · кровотечение ${c.periodLength} дн.</span>
            <span>Изменить →</span>
          </div>
        </button>
      `);
    }

    completed.forEach((c) => {
      const pPct = Math.max(8, Math.round((c.periodLength / maxLen) * 100));
      const restPct = Math.max(8, Math.round(((c.length - c.periodLength) / maxLen) * 100));
      historyItems.push(`
        <button type="button" class="cycle-item" data-action="open-edit-episode" data-start="${c.periodStart}" data-end="${c.periodEnd}" data-flow="${c.dominantFlow}">
          <div class="cycle-item-top">
            <span class="cycle-item-title">
              ${D.formatShortMonth(c.startDate)} ${D.parseISO(c.startDate).y}
              ${c.isOutlier ? '<span class="tag-outlier">исключён из расчёта</span>' : c.outsideTypicalRange ? '<span class="tag-outlier">вне 21–35 дн.</span>' : ''}
            </span>
            <span class="cycle-item-len tabular">${c.length} дн.</span>
          </div>
          <div class="cycle-bar-track">
            <div class="cycle-bar-period" style="width:${pPct}%"></div>
            <div class="cycle-bar-rest ${c.isOutlier ? 'is-outlier' : ''}" style="width:${restPct}%"></div>
          </div>
          <div class="cycle-item-dates">
            <span>${D.formatDayMonthRange(c.startDate, c.endDate)} · кровотечение ${c.periodLength} дн.</span>
            <span>Изменить →</span>
          </div>
        </button>
      `);
    });

    const levelNames = {
      1: 'Уровень 1 · Базовый профиль',
      2: 'Уровень 2 · Раннее обучение',
      3: 'Уровень 3 · Адаптивная модель',
      4: 'Уровень 4 · С учётом теста на овуляцию',
    };

    const rangeText =
      forecast.minCycleLength !== null && forecast.maxCycleLength !== null
        ? `${forecast.minCycleLength}–${forecast.maxCycleLength} дн.`
        : '—';

    return `
      <div class="top-bar">
        <div class="top-date-block">
          <h1 class="top-title">Циклы</h1>
          <div class="top-subtitle">История и точность прогноза</div>
        </div>
        <button type="button" class="btn btn-sm btn-primary" data-action="open-add-past-cycle">
          ${Icons.plus(15)}
          <span>Прошлый</span>
        </button>
      </div>

      <div class="metrics-row">
        <div class="metric-card">
          <div class="metric-val tabular">${forecast.estimatedCycleLength} дн.</div>
          <div class="metric-label">Оценка цикла</div>
          <div class="metric-sub tabular">Ср.: ${forecast.meanCycleLength}</div>
        </div>
        <div class="metric-card">
          <div class="metric-val tabular">${forecast.estimatedPeriodLength} дн.</div>
          <div class="metric-label">Кровотечение</div>
          <div class="metric-sub tabular">Норма 2–7 дн.</div>
        </div>
        <div class="metric-card">
          <div class="metric-val" style="font-size:16px;padding:4px 0">${regularityLabel(forecast.regularity)}</div>
          <div class="metric-label">Регулярность</div>
          <div class="metric-sub tabular">${rangeText}</div>
        </div>
      </div>

      <div class="card engine-card">
        <div class="card-header-row" style="margin-bottom:6px">
          <h2 class="card-title">
            <span class="card-title-icon is-teal">${Icons.sparkles(15)}</span>
            Prediction Engine
          </h2>
          <span class="conf-badge ${forecast.confidence === 'high' ? 'is-high' : forecast.confidence === 'medium' ? 'is-medium' : 'is-low'}">${confidenceLabel(forecast.confidence)}</span>
        </div>
        <p class="insight-text" style="font-size:12.5px">
          <strong>${levelNames[forecast.level] || levelNames[1]}.</strong>
          Недавние циклы получают больший вес, чтобы прогноз адаптировался при изменении ритма.
          ${forecast.outlierCount ? `Автоматически исключено выбросов (возможный пропуск записи): ${forecast.outlierCount}.` : ''}
        </p>
        <div class="engine-stats">
          <span class="stat-chip tabular">Учтено циклов: ${forecast.validCompletedCount}</span>
          <span class="stat-chip tabular">Разброс σ: ${forecast.stdDev} дн.</span>
          <span class="stat-chip tabular">Погрешность: ±${forecast.uncertaintyDays} дн.</span>
        </div>
        <p class="disclaimer">Общий ориентир для взрослых — цикл 21–35 дней и кровотечение 2–7 дней. Не заменяет консультацию врача.</p>
      </div>

      <div class="section-label">История циклов</div>
      <div class="card">
        ${historyItems.length ? historyItems.join('') : `<div class="empty-state"><strong>Пока нет записей</strong>Добавьте прошлую менструацию кнопкой «+ Прошлый» выше.</div>`}
      </div>

      <div class="section-label">Профиль и данные</div>
      <div class="card">
        <div class="settings-row">
          <div>
            <div>Цель использования</div>
            <div class="settings-row-sub">${state.profile.goal === 'conceive' ? 'Планирование беременности' : 'Отслеживание цикла'}</div>
          </div>
          <button type="button" class="chip is-active" data-action="toggle-goal">Сменить</button>
        </div>

        <button type="button" class="settings-row" data-action="open-profile-sheet">
          <div>
            <div>Базовые параметры</div>
            <div class="settings-row-sub">Цикл ${state.profile.averageCycleLength} дн. · кровотечение ${state.profile.averagePeriodLength} дн.</div>
          </div>
          ${Icons.chevronRight(18)}
        </button>

        <div style="padding:12px 0;border-bottom:1px solid var(--hairline)">
          <div style="font-size:14px;font-weight:500">Демо-сценарии</div>
          <div class="settings-row-sub">Быстро проверить поведение прогноза на разных данных</div>
          <div class="preset-row">
            <button type="button" class="btn btn-sm btn-ghost" data-action="load-demo-regular">Регулярный</button>
            <button type="button" class="btn btn-sm btn-ghost" data-action="load-demo-irregular">Нерегул.</button>
            <button type="button" class="btn btn-sm btn-ghost" data-action="load-demo-delayed">Задержка</button>
          </div>
        </div>

        <div class="data-actions-row">
          <button type="button" class="btn btn-sm btn-outline" data-action="export-json">${Icons.download(14)}<span>Экспорт JSON</span></button>
          <button type="button" class="btn btn-sm btn-outline" data-action="import-json">${Icons.upload(14)}<span>Импорт JSON</span></button>
        </div>

        <button type="button" class="btn btn-sm btn-danger-soft btn-block" style="margin-top:10px" data-action="reset-all">
          ${Icons.trash(14)}<span>Удалить все данные</span>
        </button>
      </div>
    `;
  }

  /* =========================================================
     BOTTOM SHEETS
     ========================================================= */

  function openLogPeriodSheet(isHistorical) {
    const state = Store.getState();
    const curToday = D.todayISO();
    const defLen = state.profile.averagePeriodLength || 5;
    const defaultStart = isHistorical ? D.addDays(curToday, -30) : curToday;
    const defaultEnd = isHistorical ? D.addDays(defaultStart, defLen - 1) : curToday;

    openSheet(`
      <div class="sheet-header">
        <h3 class="sheet-title">${isHistorical ? 'Добавить прошлый цикл' : 'Отметить менструацию'}</h3>
        <button type="button" class="icon-btn" data-action="close-sheet" aria-label="Закрыть">${Icons.close(18)}</button>
      </div>
      <form id="period-range-form">
        <div class="form-group">
          <label class="form-label" for="pr-start">Дата начала</label>
          <input type="date" id="pr-start" class="input-control" value="${esc(defaultStart)}" max="${esc(curToday)}" required />
        </div>
        <div class="form-group">
          <label class="form-label" for="pr-end">Дата окончания (необязательно менять для 1-го дня)</label>
          <input type="date" id="pr-end" class="input-control" value="${esc(defaultEnd)}" max="${esc(curToday)}" required />
        </div>
        <div class="form-group">
          <span class="form-label">Интенсивность</span>
          <div class="flow-picker">
            <button type="button" class="flow-btn" data-sheet-flow="light">Лёгкие</button>
            <button type="button" class="flow-btn is-active" data-sheet-flow="medium">Средние</button>
            <button type="button" class="flow-btn" data-sheet-flow="heavy">Обильные</button>
          </div>
          <input type="hidden" id="pr-flow" value="medium" />
        </div>
        <div class="sheet-actions">
          <button type="submit" class="btn btn-primary btn-block">Сохранить запись</button>
        </div>
      </form>
    `);
  }

  function openEditEpisodeSheet(start, end, flow) {
    const curToday = D.todayISO();
    const activeFlow = flow || 'medium';
    openSheet(`
      <div class="sheet-header">
        <h3 class="sheet-title">Изменить менструацию</h3>
        <button type="button" class="icon-btn" data-action="close-sheet" aria-label="Закрыть">${Icons.close(18)}</button>
      </div>
      <form id="episode-edit-form" data-old-start="${esc(start)}" data-old-end="${esc(end)}">
        <div class="form-group">
          <label class="form-label" for="ep-start">Дата начала</label>
          <input type="date" id="ep-start" class="input-control" value="${esc(start)}" max="${esc(curToday)}" required />
        </div>
        <div class="form-group">
          <label class="form-label" for="ep-end">Дата окончания</label>
          <input type="date" id="ep-end" class="input-control" value="${esc(end)}" max="${esc(curToday)}" required />
        </div>
        <div class="form-group">
          <span class="form-label">Интенсивность</span>
          <div class="flow-picker">
            <button type="button" class="flow-btn ${activeFlow === 'light' ? 'is-active' : ''}" data-sheet-flow="light">Лёгкие</button>
            <button type="button" class="flow-btn ${activeFlow === 'medium' ? 'is-active' : ''}" data-sheet-flow="medium">Средние</button>
            <button type="button" class="flow-btn ${activeFlow === 'heavy' ? 'is-active' : ''}" data-sheet-flow="heavy">Обильные</button>
          </div>
          <input type="hidden" id="pr-flow" value="${esc(activeFlow)}" />
        </div>
        <div class="sheet-actions">
          <button type="submit" class="btn btn-primary btn-block">Сохранить изменения</button>
          <button type="button" class="btn btn-danger-soft btn-block" data-action="delete-episode" data-start="${esc(start)}" data-end="${esc(end)}">${Icons.trash(14)}<span>Удалить эту запись</span></button>
        </div>
      </form>
    `);
  }

  function openDayNoteSheet(date) {
    const state = Store.getState();
    const log = state.dailyLogs[date] || { ovulationTest: null, note: '' };
    openSheet(`
      <div class="sheet-header">
        <h3 class="sheet-title">${D.formatDayMonth(date)}</h3>
        <button type="button" class="icon-btn" data-action="close-sheet" aria-label="Закрыть">${Icons.close(18)}</button>
      </div>
      <form id="day-note-form" data-date="${esc(date)}">
        <div class="form-group">
          <span class="form-label">Тест на овуляцию</span>
          <div class="flow-picker">
            <button type="button" class="flow-btn ${!log.ovulationTest ? 'is-active' : ''}" data-sheet-test="">Не делала</button>
            <button type="button" class="flow-btn ${log.ovulationTest === 'negative' ? 'is-active' : ''}" data-sheet-test="negative">Отриц. (−)</button>
            <button type="button" class="flow-btn ${log.ovulationTest === 'positive' ? 'is-active' : ''}" data-sheet-test="positive">Полож. (+)</button>
          </div>
          <input type="hidden" id="dn-test" value="${esc(log.ovulationTest || '')}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="dn-note">Личная заметка</label>
          <textarea id="dn-note" class="input-control" placeholder="Самочувствие, настроение, сон, любые наблюдения...">${esc(log.note)}</textarea>
        </div>
        <div class="sheet-actions">
          <button type="submit" class="btn btn-primary btn-block">Сохранить</button>
        </div>
      </form>
    `);
  }

  function openProfileSheet() {
    const p = Store.getState().profile;
    openSheet(`
      <div class="sheet-header">
        <h3 class="sheet-title">Базовые параметры</h3>
        <button type="button" class="icon-btn" data-action="close-sheet" aria-label="Закрыть">${Icons.close(18)}</button>
      </div>
      <form id="profile-edit-form">
        <div class="form-group">
          <label class="form-label" for="pf-cycle">Начальная длина цикла (21–45 дн.)</label>
          <input type="number" id="pf-cycle" class="input-control tabular" min="21" max="45" value="${p.averageCycleLength}" required />
        </div>
        <div class="form-group">
          <label class="form-label" for="pf-period">Начальная длина кровотечения (2–10 дн.)</label>
          <input type="number" id="pf-period" class="input-control tabular" min="2" max="10" value="${p.averagePeriodLength}" required />
        </div>
        <div class="form-group">
          <span class="form-label">Оценка регулярности (для первых циклов)</span>
          <div class="reg-grid">
            <button type="button" class="reg-pill ${p.selfReportedRegularity === 'regular' ? 'is-active' : ''}" data-sheet-reg="regular">Регулярный</button>
            <button type="button" class="reg-pill ${p.selfReportedRegularity === 'somewhat' ? 'is-active' : ''}" data-sheet-reg="somewhat">Плавает</button>
            <button type="button" class="reg-pill ${p.selfReportedRegularity === 'irregular' ? 'is-active' : ''}" data-sheet-reg="irregular">Нерегулярный</button>
          </div>
          <input type="hidden" id="pf-reg" value="${esc(p.selfReportedRegularity)}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="pf-birth">Год рождения (необязательно)</label>
          <input type="number" id="pf-birth" class="input-control tabular" min="1940" max="2018" placeholder="Например, 1998" value="${esc(p.birthYear || '')}" />
        </div>
        <div class="sheet-actions">
          <button type="submit" class="btn btn-primary btn-block">Сохранить параметры</button>
        </div>
      </form>
    `);
  }

  /* =========================================================
     EVENT DELEGATION
     ========================================================= */

  function jumpToTodayCalendar() {
    const t = D.todayISO();
    const p = D.parseISO(t);
    ui.calendarYear = p.y;
    ui.calendarMonth = p.m - 1;
    ui.selectedDate = t;
  }

  function applyPreset(preset) {
    if (preset === 'regular') {
      Store.loadDemoRegular();
      showToast('Загружено регулярное демо');
    } else if (preset === 'irregular') {
      Store.loadDemoIrregular();
      showToast('Загружено нерегулярное демо');
    } else if (preset === 'delayed') {
      Store.loadDemoDelayed();
      showToast('Загружен сценарий задержки');
    } else if (preset === 'reset') {
      Store.resetAll();
      ui.onboardingStep = 1;
      ui.calendarEditMode = false;
      showToast('Данные очищены');
    }
    jumpToTodayCalendar();
    ui.activeTab = 'home';
    closeSheet();
    render();
  }

  document.addEventListener('click', (e) => {
    const presetBtn = e.target.closest('[data-preset]');
    if (presetBtn) {
      applyPreset(presetBtn.dataset.preset);
      return;
    }

    const navBtn = e.target.closest('.nav-tab');
    if (navBtn) {
      ui.activeTab = navBtn.dataset.tab;
      if (ui.activeTab !== 'calendar') ui.calendarEditMode = false;
      appScroll.scrollTop = 0;
      render();
      return;
    }

    const sheetFlowBtn = e.target.closest('[data-sheet-flow]');
    if (sheetFlowBtn) {
      const container = sheetFlowBtn.closest('.flow-picker');
      container.querySelectorAll('.flow-btn').forEach((b) => b.classList.remove('is-active'));
      sheetFlowBtn.classList.add('is-active');
      const hidden = document.getElementById('pr-flow');
      if (hidden) hidden.value = sheetFlowBtn.dataset.sheetFlow;
      return;
    }

    const sheetTestBtn = e.target.closest('[data-sheet-test]');
    if (sheetTestBtn) {
      const container = sheetTestBtn.closest('.flow-picker');
      container.querySelectorAll('.flow-btn').forEach((b) => b.classList.remove('is-active'));
      sheetTestBtn.classList.add('is-active');
      const hidden = document.getElementById('dn-test');
      if (hidden) hidden.value = sheetTestBtn.dataset.sheetTest;
      return;
    }

    const sheetRegBtn = e.target.closest('[data-sheet-reg]');
    if (sheetRegBtn) {
      const container = sheetRegBtn.closest('.reg-grid');
      container.querySelectorAll('.reg-pill').forEach((b) => b.classList.remove('is-active'));
      sheetRegBtn.classList.add('is-active');
      const hidden = document.getElementById('pf-reg');
      if (hidden) hidden.value = sheetRegBtn.dataset.sheetReg;
      return;
    }

    if (e.target === sheetBackdrop) {
      closeSheet();
      return;
    }

    const el = e.target.closest('[data-action]');
    if (!el) return;
    const action = el.dataset.action;

    switch (action) {
      case 'close-sheet':
        closeSheet();
        break;

      // Onboarding
      case 'onb-goal':
        ui.onboardingDraft.goal = el.dataset.goal;
        render();
        break;
      case 'onb-next':
        if (ui.onboardingStep === 2) {
          const dateInput = document.getElementById('onb-last-date');
          if (dateInput && dateInput.value) {
            ui.onboardingDraft.lastPeriodStart = dateInput.value;
          }
        }
        ui.onboardingStep = Math.min(3, ui.onboardingStep + 1);
        render();
        break;
      case 'onb-back':
        ui.onboardingStep = Math.max(1, ui.onboardingStep - 1);
        render();
        break;
      case 'onb-quick-date':
        ui.onboardingDraft.skipLastPeriod = false;
        ui.onboardingDraft.lastPeriodStart = el.dataset.date;
        render();
        break;
      case 'onb-toggle-skip':
        ui.onboardingDraft.skipLastPeriod = !ui.onboardingDraft.skipLastPeriod;
        render();
        break;
      case 'onb-period-dec':
        ui.onboardingDraft.periodLength = Math.max(2, ui.onboardingDraft.periodLength - 1);
        render();
        break;
      case 'onb-period-inc':
        ui.onboardingDraft.periodLength = Math.min(10, ui.onboardingDraft.periodLength + 1);
        render();
        break;
      case 'onb-cycle-dec':
        ui.onboardingDraft.averageCycleLength = Math.max(21, ui.onboardingDraft.averageCycleLength - 1);
        render();
        break;
      case 'onb-cycle-inc':
        ui.onboardingDraft.averageCycleLength = Math.min(45, ui.onboardingDraft.averageCycleLength + 1);
        render();
        break;
      case 'onb-reg':
        ui.onboardingDraft.regularity = el.dataset.reg;
        render();
        break;
      case 'onb-finish': {
        const yearInput = document.getElementById('onb-birth-year');
        const by = yearInput && yearInput.value ? Number(yearInput.value) : null;
        Store.completeOnboarding({
          goal: ui.onboardingDraft.goal,
          lastPeriodStart: ui.onboardingDraft.skipLastPeriod ? null : ui.onboardingDraft.lastPeriodStart,
          periodLength: ui.onboardingDraft.periodLength,
          averageCycleLength: ui.onboardingDraft.averageCycleLength,
          regularity: ui.onboardingDraft.regularity,
          birthYear: by,
        });
        jumpToTodayCalendar();
        ui.activeTab = 'home';
        render();
        showToast('Профиль готов!');
        break;
      }

      // Demo presets
      case 'load-demo-regular':
        applyPreset('regular');
        break;
      case 'load-demo-irregular':
        applyPreset('irregular');
        break;
      case 'load-demo-delayed':
        applyPreset('delayed');
        break;

      // Navigation shortcuts
      case 'goto-calendar':
        ui.activeTab = 'calendar';
        appScroll.scrollTop = 0;
        render();
        break;
      case 'goto-cycles':
        ui.activeTab = 'cycles';
        appScroll.scrollTop = 0;
        render();
        break;

      // Home actions
      case 'open-log-period':
        openLogPeriodSheet(false);
        break;
      case 'quick-ov-test': {
        const curToday = D.todayISO();
        const current = Store.getState().dailyLogs[curToday]?.ovulationTest;
        const nextVal = current === el.dataset.val ? null : el.dataset.val;
        Store.setDailyLog(curToday, { ovulationTest: nextVal });
        render();
        showToast(nextVal === 'positive' ? 'Тест + сохранён, прогноз уточнён' : nextVal === 'negative' ? 'Тест − сохранён' : 'Отметка теста снята');
        break;
      }

      // Calendar actions
      case 'cal-prev':
        ui.calendarMonth -= 1;
        if (ui.calendarMonth < 0) {
          ui.calendarMonth = 11;
          ui.calendarYear -= 1;
        }
        render();
        break;
      case 'cal-next':
        ui.calendarMonth += 1;
        if (ui.calendarMonth > 11) {
          ui.calendarMonth = 0;
          ui.calendarYear += 1;
        }
        render();
        break;
      case 'cal-today':
        jumpToTodayCalendar();
        render();
        break;
      case 'toggle-cal-edit':
        ui.calendarEditMode = !ui.calendarEditMode;
        render();
        break;
      case 'set-active-flow':
        ui.activeFlow = el.dataset.flow;
        render();
        break;
      case 'cal-day': {
        const date = el.dataset.date;
        if (ui.calendarEditMode) {
          const res = Store.togglePeriodDay(date, ui.activeFlow);
          if (!res.ok) {
            showToast('Будущие даты нельзя отметить как факт');
          }
          render();
        } else {
          ui.selectedDate = date;
          const p = D.parseISO(date);
          if (p) {
            ui.calendarYear = p.y;
            ui.calendarMonth = p.m - 1;
          }
          render();
        }
        break;
      }
      case 'toggle-selected-period': {
        const res = Store.togglePeriodDay(ui.selectedDate, ui.activeFlow);
        if (!res.ok) {
          showToast('Будущие даты нельзя отметить как факт');
        } else {
          showToast(res.active ? 'День менструации сохранён' : 'Отметка удалена');
        }
        render();
        break;
      }
      case 'set-day-ov-test': {
        const date = el.dataset.date;
        const val = el.dataset.val;
        const current = Store.getState().dailyLogs[date]?.ovulationTest;
        const nextVal = current === val ? null : val;
        Store.setDailyLog(date, { ovulationTest: nextVal });
        render();
        showToast(nextVal === 'positive' ? 'Положительный тест учтён' : nextVal === 'negative' ? 'Тест − сохранён' : 'Отметка снята');
        break;
      }
      case 'open-day-note':
        openDayNoteSheet(el.dataset.date);
        break;

      // Cycles tab actions
      case 'open-add-past-cycle':
        openLogPeriodSheet(true);
        break;
      case 'open-edit-episode':
        openEditEpisodeSheet(el.dataset.start, el.dataset.end, el.dataset.flow);
        break;
      case 'delete-episode':
        Store.deletePeriodEpisode(el.dataset.start, el.dataset.end);
        closeSheet();
        render();
        showToast('Запись удалена, прогноз обновлён');
        break;
      case 'toggle-goal': {
        const cur = Store.getState().profile.goal;
        Store.updateProfile({ goal: cur === 'conceive' ? 'track' : 'conceive' });
        render();
        showToast(cur === 'conceive' ? 'Режим: Отслеживание цикла' : 'Режим: Планирование');
        break;
      }
      case 'open-profile-sheet':
        openProfileSheet();
        break;
      case 'export-json': {
        const data = Store.exportJSON();
        const blob = new Blob([data], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `luna-backup-${D.todayISO()}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showToast('Резервная копия скачана');
        break;
      }
      case 'import-json':
        importFileInput.value = '';
        importFileInput.click();
        break;
      case 'reset-all':
        if (window.confirm('Удалить все локальные данные и начать заново?')) {
          applyPreset('reset');
        }
        break;
    }
  });

  document.addEventListener('change', (e) => {
    if (e.target.id === 'onb-last-date') {
      ui.onboardingDraft.skipLastPeriod = false;
      ui.onboardingDraft.lastPeriodStart = e.target.value;
    }
    if (e.target.id === 'import-file-input' && e.target.files && e.target.files[0]) {
      const reader = new FileReader();
      reader.onload = () => {
        const res = Store.importJSON(String(reader.result || ''));
        if (res.ok) {
          jumpToTodayCalendar();
          render();
          showToast('Данные импортированы');
        } else {
          showToast(res.error || 'Ошибка импорта');
        }
      };
      reader.readAsText(e.target.files[0]);
    }
  });

  document.addEventListener('submit', (e) => {
    e.preventDefault();
    const form = e.target;

    if (form.id === 'period-range-form') {
      const start = document.getElementById('pr-start').value;
      const end = document.getElementById('pr-end').value;
      const flow = document.getElementById('pr-flow').value;
      const res = Store.logPeriodRange(start, end, flow);
      if (!res.ok) {
        showToast('Проверьте даты: нельзя отмечать будущие дни');
        return;
      }
      closeSheet();
      render();
      showToast('Запись сохранена, прогноз обновлён');
    } else if (form.id === 'episode-edit-form') {
      const oldStart = form.dataset.oldStart;
      const oldEnd = form.dataset.oldEnd;
      const newStart = document.getElementById('ep-start').value;
      const newEnd = document.getElementById('ep-end').value;
      const flow = document.getElementById('pr-flow').value;
      const res = Store.updatePeriodEpisode(oldStart, oldEnd, newStart, newEnd, flow);
      if (!res.ok) {
        showToast('Некорректные даты');
        return;
      }
      closeSheet();
      render();
      showToast('Цикл обновлён, прогноз пересчитан');
    } else if (form.id === 'day-note-form') {
      const date = form.dataset.date;
      const testVal = document.getElementById('dn-test').value || null;
      const note = document.getElementById('dn-note').value;
      Store.setDailyLog(date, { ovulationTest: testVal, note });
      closeSheet();
      render();
      showToast('Запись за день сохранена');
    } else if (form.id === 'profile-edit-form') {
      const avgCycle = Number(document.getElementById('pf-cycle').value);
      const avgPeriod = Number(document.getElementById('pf-period').value);
      const reg = document.getElementById('pf-reg').value;
      const birth = document.getElementById('pf-birth').value;
      Store.updateProfile({
        averageCycleLength: avgCycle,
        averagePeriodLength: avgPeriod,
        selfReportedRegularity: reg,
        birthYear: birth ? Number(birth) : null,
      });
      closeSheet();
      render();
      showToast('Параметры сохранены');
    }
  });

  // Boot
  Store.load();
  render();

  // Register Service Worker
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
})();
