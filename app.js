/* TrajSim Companion Paper Website Interactive Logic */

(function () {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const tooltipEl = document.getElementById('chart-tooltip');

  let metricsData = null;
  let manifestData = null;

  function showTooltip(event, html) {
    tooltipEl.innerHTML = html;
    tooltipEl.hidden = false;
    const pad = 14;
    let x = event.clientX + pad;
    let y = event.clientY + pad;
    const rect = tooltipEl.getBoundingClientRect();
    if (x + rect.width > window.innerWidth - 10) {
      x = event.clientX - rect.width - pad;
    }
    if (y + rect.height > window.innerHeight - 10) {
      y = event.clientY - rect.height - pad;
    }
    tooltipEl.style.left = `${x}px`;
    tooltipEl.style.top = `${y}px`;
  }

  function hideTooltip() {
    tooltipEl.hidden = true;
  }

  function svgEl(tag, attrs = {}, text = null) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    if (text !== null) {
      el.textContent = text;
    }
    return el;
  }

  function svgLogTickText(attrs, exp) {
    const el = svgEl('text', attrs);
    el.appendChild(document.createTextNode('10'));
    el.appendChild(svgEl('tspan', { dy: -3.5, 'font-size': 7 }, String(exp)));
    return el;
  }

  function formatRuntime(sec) {
    if (sec < 0.01) return `${(sec * 1000).toFixed(1)} ms`;
    if (sec < 1) return `${sec.toFixed(3)} s`;
    return `${sec.toFixed(2)} s`;
  }

  /* ========================================================================
   * Video Player Controls
   * ====================================================================== */

  function bindPlayerControls(controlsRoot) {
    const videoId = controlsRoot.getAttribute('data-player-for');
    const video = document.getElementById(videoId);
    const playBtn = controlsRoot.querySelector('.ctrl-play');
    const scrub = controlsRoot.querySelector('.ctrl-scrub');
    const timeLabel = controlsRoot.querySelector('.ctrl-time');
    const speedBtns = controlsRoot.querySelectorAll('.speed-btn');

    function updateTimeDisplay() {
      const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 5.0;
      const cur = video.currentTime || 0;
      scrub.value = String(Math.round((cur / dur) * 1000));
      timeLabel.textContent = `${cur.toFixed(2)}s / ${dur.toFixed(2)}s`;
    }

    function updatePlayButton() {
      playBtn.textContent = video.paused ? 'Play' : 'Pause';
    }

    playBtn.addEventListener('click', () => {
      if (video.paused) {
        video.play().catch(() => {});
      } else {
        video.pause();
      }
    });

    video.addEventListener('play', updatePlayButton);
    video.addEventListener('pause', updatePlayButton);
    video.addEventListener('timeupdate', updateTimeDisplay);
    video.addEventListener('loadedmetadata', updateTimeDisplay);

    scrub.addEventListener('input', () => {
      const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 5.0;
      video.currentTime = (Number(scrub.value) / 1000) * dur;
      updateTimeDisplay();
    });

    speedBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const rate = Number(btn.getAttribute('data-speed'));
        video.playbackRate = rate;
        speedBtns.forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    // Clicking the video itself toggles play/pause.
    video.addEventListener('click', () => {
      if (video.paused) {
        video.play().catch(() => {});
      } else {
        video.pause();
      }
    });
  }

  function loadVideoInto(videoEl, ep, autoplay) {
    const prevRate = videoEl.playbackRate || 1;
    videoEl.poster = ep.poster_path;
    videoEl.src = ep.video_path;
    videoEl.load();
    videoEl.playbackRate = prevRate;
    if (autoplay) {
      videoEl.play().catch(() => {});
    }
  }

  function renderEpisodeMetaChips(containerEl, group, epIndex) {
    containerEl.innerHTML = '';
    const ds = metricsData.datasets[group.dataset_key];
    const epStats = ds && ds.curated_episodes ? ds.curated_episodes[String(epIndex)] : null;
    if (epStats) {
      const objChip = document.createElement('span');
      objChip.className = 'meta-chip';
      objChip.textContent = `Episode ${epIndex} · ${epStats.num_objects} objects`;
      containerEl.appendChild(objChip);

      const highlightLabels = ['TrajSim', 'FIGNet*', 'SDFSim'];
      for (const rawLabel of highlightLabels) {
        const inGroup = group.methods.some((m) => m.raw_label === rawLabel);
        if (!inGroup || !epStats.methods[rawLabel]) continue;
        const chip = document.createElement('span');
        chip.className = rawLabel === 'TrajSim' ? 'meta-chip meta-chip-ours' : 'meta-chip';
        const display = rawLabel === 'SDFSim' ? 'SDF-Sim' : rawLabel;
        chip.textContent = `${display}: ${epStats.methods[rawLabel].final_trans_err.toFixed(2)}m`;
        containerEl.appendChild(chip);
      }
    }
  }

  function createShowcaseController({
    tabContainerId,
    titleId,
    descId,
    metaId,
    videoId,
    stripId,
    reelBarId,
    initialGroup,
    autoplayInitial = false,
    onGroupChange = null,
  }) {
    const tabContainer = tabContainerId ? document.getElementById(tabContainerId) : null;
    const titleEl = document.getElementById(titleId);
    const descEl = document.getElementById(descId);
    const metaEl = document.getElementById(metaId);
    const videoEl = document.getElementById(videoId);
    const stripEl = document.getElementById(stripId);
    const reelBarEl = document.getElementById(reelBarId);

    let activeGroupName = initialGroup;
    let activeEpisodePos = 0;

    function selectEpisode(pos, autoplay) {
      const group = manifestData.groups[activeGroupName];
      if (!group || !group.episodes.length) return;
      activeEpisodePos = Math.max(0, Math.min(pos, group.episodes.length - 1));
      const ep = group.episodes[activeEpisodePos];
      loadVideoInto(videoEl, ep, autoplay);
      renderEpisodeMetaChips(metaEl, group, ep.episode_index);

      const thumbs = stripEl.querySelectorAll('.ep-thumb');
      thumbs.forEach((btn, idx) => btn.classList.toggle('active', idx === activeEpisodePos));
    }

    function selectGroup(groupName, autoplay) {
      const group = manifestData.groups[groupName];
      if (!group) return;
      activeGroupName = groupName;
      titleEl.textContent = group.title;
      descEl.textContent = group.description;

      stripEl.innerHTML = '';
      group.episodes.forEach((ep, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ep-thumb' + (idx === 0 ? ' active' : '');
        const img = document.createElement('img');
        img.src = ep.poster_path;
        img.alt = `Episode ${ep.episode_index} preview`;
        img.loading = 'lazy';
        const label = document.createElement('div');
        label.className = 'ep-thumb-label';
        const ds = metricsData.datasets[group.dataset_key];
        const epStats = ds && ds.curated_episodes[String(ep.episode_index)];
        const objText = epStats ? `${epStats.num_objects} objs` : '';
        label.innerHTML = `<span>Ep ${String(ep.episode_index).padStart(3, '0')}</span><span class="ep-thumb-sub">${objText}</span>`;
        btn.appendChild(img);
        btn.appendChild(label);
        btn.addEventListener('click', () => selectEpisode(idx, true));
        stripEl.appendChild(btn);
      });

      reelBarEl.innerHTML = '';
      if (group.full_reel) {
        const link = document.createElement('a');
        link.className = 'reel-link';
        link.href = `reel.html?group=${encodeURIComponent(group.name)}`;
        link.textContent = `Watch all ${group.full_reel.total_episodes} consecutively generated episodes →`;
        reelBarEl.appendChild(link);
        reelBarEl.hidden = false;
      } else {
        reelBarEl.hidden = true;
      }

      selectEpisode(0, autoplay);
      if (onGroupChange) onGroupChange(group);
    }

    videoEl.addEventListener('ended', () => {
      const group = manifestData.groups[activeGroupName];
      if (!group || !group.episodes.length) return;
      const nextPos = (activeEpisodePos + 1) % group.episodes.length;
      selectEpisode(nextPos, true);
    });

    if (tabContainer) {
      const buttons = tabContainer.querySelectorAll('.tab-btn');
      buttons.forEach((btn) => {
        btn.addEventListener('click', () => {
          const groupName = btn.getAttribute('data-group');
          buttons.forEach((b) => b.classList.toggle('active', b === btn));
          selectGroup(groupName, true);
        });
      });
    }

    selectGroup(initialGroup, autoplayInitial);
  }

  /* ========================================================================
   * Interactive SVG Charts (Zero External Dependencies)
   * ====================================================================== */

  function renderTranslationCurveChart(mountEl, ds, methodKeys) {
    mountEl.innerHTML = '';
    const W = 360;
    const H = 250;
    const m = { top: 14, right: 16, bottom: 36, left: 46 };
    const pw = W - m.left - m.right;
    const ph = H - m.top - m.bottom;

    let maxT = 5.0;
    let maxY = 0.0;
    for (const k of methodKeys) {
      const method = ds.methods[k];
      for (const t of method.curve_time_sec) maxT = Math.max(maxT, t);
      for (const v of method.curve_median_trans) maxY = Math.max(maxY, v);
    }
    maxY = maxY > 0 ? maxY * 1.12 : 1.0;

    const xScale = (t) => m.left + (t / maxT) * pw;
    const yScale = (v) => m.top + ph - (v / maxY) * ph;

    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}` });

    // Gridlines
    const yTicks = 5;
    for (let i = 0; i <= yTicks; i++) {
      const val = (maxY * i) / yTicks;
      const y = yScale(val);
      svg.appendChild(svgEl('line', {
        x1: m.left, y1: y, x2: W - m.right, y2: y,
        stroke: '#e2e8f0', 'stroke-dasharray': i === 0 ? '' : '3,3',
      }));
      svg.appendChild(svgEl('text', {
        x: m.left - 7, y: y + 3.5, 'text-anchor': 'end',
        'font-size': 10, fill: '#64748b',
      }, val.toFixed(1)));
    }
    for (let t = 0; t <= Math.round(maxT); t++) {
      const x = xScale(t);
      svg.appendChild(svgEl('line', {
        x1: x, y1: m.top, x2: x, y2: m.top + ph,
        stroke: '#f1f5f9',
      }));
      svg.appendChild(svgEl('text', {
        x, y: m.top + ph + 15, 'text-anchor': 'middle',
        'font-size': 10, fill: '#64748b',
      }, `${t}s`));
    }
    svg.appendChild(svgEl('text', {
      x: m.left + pw / 2, y: H - 4, 'text-anchor': 'middle',
      'font-size': 10.5, 'font-weight': 600, fill: '#475569',
    }, 'Simulated Time (s)'));
    svg.appendChild(svgEl('text', {
      x: 13, y: m.top + ph / 2, 'text-anchor': 'middle',
      'font-size': 10.5, 'font-weight': 600, fill: '#475569',
      transform: `rotate(-90 13 ${m.top + ph / 2})`,
    }, 'Median Error (m)'));

    // Draw baselines first, then TrajSim on top
    const ordered = [...methodKeys].sort((a, b) => {
      const aTs = ds.methods[a].is_marker_series ? 1 : 0;
      const bTs = ds.methods[b].is_marker_series ? 1 : 0;
      return aTs - bTs;
    });

    for (const k of ordered) {
      const method = ds.methods[k];
      const ts = method.curve_time_sec;
      const ys = method.curve_median_trans;
      if (method.is_marker_series) {
        ts.forEach((t, idx) => {
          const cx = xScale(t);
          const cy = yScale(ys[idx]);
          const dot = svgEl('circle', {
            cx, cy, r: 4.5, fill: method.color, stroke: '#ffffff', 'stroke-width': 1.5,
            style: 'cursor:pointer',
          });
          dot.addEventListener('mousemove', (e) => showTooltip(
            e,
            `<strong>${method.display_name}</strong><br/>t = ${t.toFixed(2)}s<br/>Median error: ${ys[idx].toFixed(2)} m`
          ));
          dot.addEventListener('mouseleave', hideTooltip);
          svg.appendChild(dot);
        });
      } else {
        const d = ts.map((t, idx) => `${idx === 0 ? 'M' : 'L'}${xScale(t).toFixed(1)},${yScale(ys[idx]).toFixed(1)}`).join(' ');
        const path = svgEl('path', {
          d, fill: 'none', stroke: method.color, 'stroke-width': 2.1,
          'stroke-dasharray': method.is_dashed ? '5,3' : '',
          style: 'cursor:pointer',
        });
        path.addEventListener('mousemove', (e) => showTooltip(
          e,
          `<strong>${method.display_name}</strong><br/>Final (5s) median: ${method.final_trans_median.toFixed(2)} m<br/>Time-avg: ${method.time_avg_trans.toFixed(2)} m`
        ));
        path.addEventListener('mouseleave', hideTooltip);
        svg.appendChild(path);
      }
    }

    mountEl.appendChild(svg);

    const legend = document.createElement('div');
    legend.className = 'chart-legend';
    for (const k of methodKeys) {
      const method = ds.methods[k];
      const item = document.createElement('span');
      item.className = 'chart-legend-item';
      item.innerHTML = `<span class="chart-legend-swatch" style="background:${method.color}"></span>${method.display_name}`;
      legend.appendChild(item);
    }
    mountEl.appendChild(legend);
  }

  function renderBarChart(mountEl, items, { yLabel, logScale = false, unit = '', decimals = 2 }) {
    mountEl.innerHTML = '';
    const W = 360;
    const H = 265;
    const m = { top: 20, right: 14, bottom: 72, left: 50 };
    const pw = W - m.left - m.right;
    const ph = H - m.top - m.bottom;

    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}` });

    let yScale;
    let yTicks = [];
    if (logScale) {
      const posVals = items.flatMap((it) => [it.val, it.low, it.high]).filter((v) => v > 0);
      const minLog = Math.floor(Math.log10(Math.min(...posVals) * 0.6));
      const maxLog = Math.ceil(Math.log10(Math.max(...posVals) * 1.8));
      yScale = (v) => {
        const lv = Math.log10(Math.max(v, Math.pow(10, minLog)));
        return m.top + ph - ((lv - minLog) / (maxLog - minLog)) * ph;
      };
      for (let p = minLog; p <= maxLog; p++) {
        yTicks.push({ val: Math.pow(10, p), exp: p });
      }
    } else {
      const maxVal = Math.max(...items.map((it) => it.high), 1e-6) * 1.18;
      yScale = (v) => m.top + ph - (Math.max(0, v) / maxVal) * ph;
      for (let i = 0; i <= 4; i++) {
        const v = (maxVal * i) / 4;
        yTicks.push({ val: v, label: v.toFixed(decimals > 1 ? 1 : 0) });
      }
    }

    for (const tick of yTicks) {
      const y = yScale(tick.val);
      svg.appendChild(svgEl('line', {
        x1: m.left, y1: y, x2: W - m.right, y2: y,
        stroke: '#e2e8f0', 'stroke-dasharray': '3,3',
      }));
      const tickAttrs = {
        x: m.left - 7, y: y + 3.5, 'text-anchor': 'end',
        'font-size': 9.5, fill: '#64748b',
      };
      svg.appendChild(
        tick.exp !== undefined
          ? svgLogTickText(tickAttrs, tick.exp)
          : svgEl('text', tickAttrs, tick.label)
      );
    }

    svg.appendChild(svgEl('text', {
      x: 13, y: m.top + ph / 2, 'text-anchor': 'middle',
      'font-size': 10.5, 'font-weight': 600, fill: '#475569',
      transform: `rotate(-90 13 ${m.top + ph / 2})`,
    }, yLabel));

    const slotW = pw / items.length;
    const barW = Math.min(34, slotW * 0.62);

    items.forEach((it, idx) => {
      const cx = m.left + slotW * (idx + 0.5);
      const yTop = yScale(it.val);
      const yBot = m.top + ph;
      const barH = Math.max(2, yBot - yTop);

      const rect = svgEl('rect', {
        x: cx - barW / 2, y: yTop, width: barW, height: barH,
        rx: 4, fill: it.color, opacity: 0.9, style: 'cursor:pointer',
      });
      rect.addEventListener('mousemove', (e) => showTooltip(e, it.tooltipHtml));
      rect.addEventListener('mouseleave', hideTooltip);
      svg.appendChild(rect);

      // Whisker
      const yHi = yScale(it.high);
      const yLo = yScale(it.low);
      svg.appendChild(svgEl('line', {
        x1: cx, y1: yHi, x2: cx, y2: yLo, stroke: '#0f172a', 'stroke-width': 1.4,
      }));
      svg.appendChild(svgEl('line', {
        x1: cx - 4, y1: yHi, x2: cx + 4, y2: yHi, stroke: '#0f172a', 'stroke-width': 1.4,
      }));
      svg.appendChild(svgEl('line', {
        x1: cx - 4, y1: yLo, x2: cx + 4, y2: yLo, stroke: '#0f172a', 'stroke-width': 1.4,
      }));

      // Value label
      const valText = logScale
        ? (it.val < 0.01 ? `${(it.val * 1000).toFixed(1)}ms` : `${it.val.toFixed(2)}s`)
        : `${it.val.toFixed(decimals)}${unit}`;
      svg.appendChild(svgEl('text', {
        x: cx, y: Math.max(11, yHi - 5), 'text-anchor': 'middle',
        'font-size': 8.5, 'font-weight': 600, fill: '#334155',
      }, valText));

      // Rotated X label
      const xLabel = svgEl('text', {
        x: cx, y: yBot + 12, 'text-anchor': 'end',
        'font-size': 9.5, fill: '#334155',
        transform: `rotate(-32 ${cx} ${yBot + 12})`,
      }, it.label);
      svg.appendChild(xLabel);
    });

    mountEl.appendChild(svg);
  }

  function renderParetoChart(mountEl, ds, methodKeys) {
    mountEl.innerHTML = '';
    const W = 360;
    const H = 265;
    const m = { top: 18, right: 20, bottom: 42, left: 48 };
    const pw = W - m.left - m.right;
    const ph = H - m.top - m.bottom;

    const pts = methodKeys.map((k) => ds.methods[k]).filter((p) => p.runtime_median > 0);
    const minLogX = Math.floor(Math.log10(Math.min(...pts.map((p) => p.runtime_median)) * 0.5));
    const maxLogX = Math.ceil(Math.log10(Math.max(...pts.map((p) => p.runtime_median)) * 2.0));
    const maxY = Math.max(...pts.map((p) => p.final_trans_q75), 1.0) * 1.12;

    const xScale = (rt) => {
      const lx = Math.log10(rt);
      return m.left + ((lx - minLogX) / (maxLogX - minLogX)) * pw;
    };
    const yScale = (err) => m.top + ph - (err / maxY) * ph;

    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}` });

    // Grid
    for (let i = 0; i <= 4; i++) {
      const v = (maxY * i) / 4;
      const y = yScale(v);
      svg.appendChild(svgEl('line', {
        x1: m.left, y1: y, x2: W - m.right, y2: y,
        stroke: '#e2e8f0', 'stroke-dasharray': i === 0 ? '' : '3,3',
      }));
      svg.appendChild(svgEl('text', {
        x: m.left - 7, y: y + 3.5, 'text-anchor': 'end', 'font-size': 9.5, fill: '#64748b',
      }, v.toFixed(1)));
    }
    for (let p = minLogX; p <= maxLogX; p++) {
      const x = xScale(Math.pow(10, p));
      svg.appendChild(svgEl('line', {
        x1: x, y1: m.top, x2: x, y2: m.top + ph, stroke: '#f1f5f9',
      }));
      svg.appendChild(svgLogTickText({
        x, y: m.top + ph + 15, 'text-anchor': 'middle', 'font-size': 9.5, fill: '#64748b',
      }, p));
    }

    svg.appendChild(svgEl('text', {
      x: m.left + pw / 2, y: H - 6, 'text-anchor': 'middle',
      'font-size': 10.5, 'font-weight': 600, fill: '#475569',
    }, 'Median Runtime / Episode (s, log)'));
    svg.appendChild(svgEl('text', {
      x: 13, y: m.top + ph / 2, 'text-anchor': 'middle',
      'font-size': 10.5, 'font-weight': 600, fill: '#475569',
      transform: `rotate(-90 13 ${m.top + ph / 2})`,
    }, 'Final Error (m)'));

    // Lower-left badge
    svg.appendChild(svgEl('text', {
      x: m.left + 8, y: m.top + ph - 8,
      'font-size': 9.5, 'font-weight': 700, fill: '#2563eb',
    }, '↙ Faster & more accurate'));

    for (const p of pts) {
      const cx = xScale(p.runtime_median);
      const cy = yScale(p.final_trans_median);
      const yHi = yScale(p.final_trans_q75);
      const yLo = yScale(p.final_trans_q25);

      svg.appendChild(svgEl('line', {
        x1: cx, y1: yHi, x2: cx, y2: yLo, stroke: p.color, 'stroke-width': 1.5, opacity: 0.75,
      }));
      const isOurs = p.label === 'TrajSim';
      const dot = svgEl('circle', {
        cx, cy, r: isOurs ? 6.5 : 4.8,
        fill: p.color, stroke: isOurs ? '#0f172a' : '#ffffff', 'stroke-width': isOurs ? 2 : 1.5,
        style: 'cursor:pointer',
      });
      dot.addEventListener('mousemove', (e) => showTooltip(
        e,
        `<strong>${p.display_name}</strong><br/>Runtime: ${formatRuntime(p.runtime_median)}<br/>Final error: ${p.final_trans_median.toFixed(2)} m (IQR ${p.final_trans_q25.toFixed(2)}–${p.final_trans_q75.toFixed(2)})`
      ));
      dot.addEventListener('mouseleave', hideTooltip);
      svg.appendChild(dot);

      if (isOurs || p.label === 'FIGNet*' || p.label === 'SDFSim') {
        const dx = cx > W * 0.7 ? -8 : 8;
        const anchor = cx > W * 0.7 ? 'end' : 'start';
        svg.appendChild(svgEl('text', {
          x: cx + dx, y: cy - 6, 'text-anchor': anchor,
          'font-size': 9.5, 'font-weight': isOurs ? 700 : 600,
          fill: isOurs ? '#1d4ed8' : '#334155',
        }, p.display_name));
      }
    }

    mountEl.appendChild(svg);
  }

  function renderBenchmarks(datasetKey, { curveId, runtimeId, paretoId, penetrationId }) {
    const ds = metricsData.datasets[datasetKey];
    const mainKeys = ds.groups.main;
    renderTranslationCurveChart(document.getElementById(curveId), ds, mainKeys);

    const runtimeItems = mainKeys.map((k) => {
      const m = ds.methods[k];
      return {
        label: m.display_name,
        val: m.runtime_median,
        low: m.runtime_q25,
        high: m.runtime_q75,
        color: m.color,
        tooltipHtml: `<strong>${m.display_name}</strong><br/>Median: ${formatRuntime(m.runtime_median)}<br/>IQR: ${formatRuntime(m.runtime_q25)} – ${formatRuntime(m.runtime_q75)}`,
      };
    });
    renderBarChart(document.getElementById(runtimeId), runtimeItems, {
      yLabel: 'Runtime (s, log)',
      logScale: true,
    });

    renderParetoChart(document.getElementById(paretoId), ds, mainKeys);

    const penItems = mainKeys.map((k) => {
      const m = ds.methods[k];
      return {
        label: m.display_name,
        val: m.penetration_mean_mm,
        low: Math.max(0, m.penetration_mean_mm - m.penetration_sem_mm),
        high: m.penetration_mean_mm + m.penetration_sem_mm,
        color: m.color,
        tooltipHtml: `<strong>${m.display_name}</strong><br/>Penetration: ${m.penetration_mean_mm.toFixed(2)} &plusmn; ${m.penetration_sem_mm.toFixed(2)} mm`,
      };
    });
    renderBarChart(document.getElementById(penetrationId), penItems, {
      yLabel: 'Penetration (mm)',
      unit: '',
      decimals: 1,
    });
  }

  function renderMetricPair(datasetKey, mode, { transId, penId }) {
    const ds = metricsData.datasets[datasetKey];
    const keys = ds.groups[mode];

    const shortLabel = (k, m) => {
      if (mode === 'timesteps') {
        const match = m.display_name.match(/(\d+ms)/);
        return match ? match[1] : m.display_name;
      }
      return m.display_name.replace('TrajSim ', '').replace(' (Ours)', '');
    };

    renderBarChart(
      document.getElementById(transId),
      keys.map((k) => {
        const m = ds.methods[k];
        return {
          label: shortLabel(k, m),
          val: m.final_trans_median,
          low: m.final_trans_q25,
          high: m.final_trans_q75,
          color: m.color,
          tooltipHtml: `<strong>${m.display_name}</strong><br/>Final error: ${m.final_trans_median.toFixed(2)} m<br/>IQR: ${m.final_trans_q25.toFixed(2)} – ${m.final_trans_q75.toFixed(2)} m`,
        };
      }),
      { yLabel: 'Median Error (m)', unit: 'm', decimals: 2 }
    );

    renderBarChart(
      document.getElementById(penId),
      keys.map((k) => {
        const m = ds.methods[k];
        return {
          label: shortLabel(k, m),
          val: m.penetration_mean_mm,
          low: Math.max(0, m.penetration_mean_mm - m.penetration_sem_mm),
          high: m.penetration_mean_mm + m.penetration_sem_mm,
          color: m.color,
          tooltipHtml: `<strong>${m.display_name}</strong><br/>Penetration: ${m.penetration_mean_mm.toFixed(2)} &plusmn; ${m.penetration_sem_mm.toFixed(2)} mm`,
        };
      }),
      { yLabel: 'Penetration (mm)', unit: '', decimals: 1 }
    );
  }

  /* ========================================================================
   * Bootstrapping
   * ====================================================================== */

  function populateMetadata() {
    const meta = manifestData.metadata;
    document.title = meta.title;
    document.getElementById('nav-brand').textContent = meta.short_title;
    document.getElementById('hero-title').textContent = meta.title;
    document.getElementById('hero-authors').textContent = meta.affiliation
      ? `${meta.authors} · ${meta.affiliation}`
      : meta.authors;

    const actionsEl = document.getElementById('hero-actions');
    actionsEl.innerHTML = '';
    if (meta.paper_url) {
      actionsEl.innerHTML += `<a class="action-pill action-pill-primary" href="${meta.paper_url}" target="_blank" rel="noopener">Paper (PDF)</a>`;
    }
    if (meta.code_url) {
      actionsEl.innerHTML += `<a class="action-pill" href="${meta.code_url}" target="_blank" rel="noopener">Code</a>`;
    }
    actionsEl.hidden = actionsEl.innerHTML === '';

    // Highlights
    const hl = metricsData.highlights || {};
    if (hl.movi_c_speedup_vs_fignet) {
      document.getElementById('stat-speedup-mc').textContent =
        `${Math.round(hl.movi_c_speedup_vs_fignet).toLocaleString()}×`;
    }
    if (hl.movi_c_speedup_vs_mujoco5) {
      document.getElementById('stat-speedup-mj').textContent =
        `${hl.movi_c_speedup_vs_mujoco5.toFixed(1)}×`;
    }

    // BibTeX (hidden while anonymous=true)
    const bibtexSection = document.getElementById('bibtex');
    const navBibtex = document.getElementById('nav-bibtex');
    const showBibtex = !meta.anonymous;
    bibtexSection.hidden = !showBibtex;
    if (navBibtex) navBibtex.hidden = !showBibtex;
    if (showBibtex) {
      document.getElementById('bibtex-code').textContent = meta.bibtex;
      const copyBtn = document.getElementById('copy-bibtex-btn');
      copyBtn.addEventListener('click', () => {
        navigator.clipboard.writeText(meta.bibtex).then(() => {
          copyBtn.textContent = 'Copied!';
          setTimeout(() => { copyBtn.textContent = 'Copy BibTeX'; }, 1800);
        });
      });
    }
  }

  function init() {
    if (!window.TRAJSIM_METRICS || !window.TRAJSIM_MANIFEST) {
      throw new Error('Missing window.TRAJSIM_METRICS or window.TRAJSIM_MANIFEST from data/site_data.js.');
    }
    metricsData = window.TRAJSIM_METRICS;
    manifestData = window.TRAJSIM_MANIFEST;

    document.querySelectorAll('.player-controls').forEach(bindPlayerControls);
    populateMetadata();

    createShowcaseController({
      tabContainerId: 'main-dataset-tabs',
      titleId: 'main-group-title',
      descId: 'main-group-desc',
      metaId: 'main-episode-meta',
      videoId: 'main-video',
      stripId: 'main-episode-strip',
      reelBarId: 'main-reel-bar',
      initialGroup: 'movi_c_main',
      autoplayInitial: true,
      onGroupChange: (group) => {
        renderBenchmarks(group.dataset_key, {
          curveId: 'chart-trans-curve',
          runtimeId: 'chart-runtime-bar',
          paretoId: 'chart-pareto',
          penetrationId: 'chart-penetration-bar',
        });
      },
    });

    createShowcaseController({
      tabContainerId: 'anchor-dataset-tabs',
      titleId: 'anchor-group-title',
      descId: 'anchor-group-desc',
      metaId: 'anchor-episode-meta',
      videoId: 'anchor-video',
      stripId: 'anchor-episode-strip',
      reelBarId: 'anchor-reel-bar',
      initialGroup: 'movi_c_anchors',
      onGroupChange: (group) => {
        renderMetricPair(group.dataset_key, 'timesteps', {
          transId: 'chart-step-trans',
          penId: 'chart-step-pen',
        });
      },
    });

    createShowcaseController({
      tabContainerId: 'stability-tabs',
      titleId: 'stability-group-title',
      descId: 'stability-group-desc',
      metaId: 'stability-episode-meta',
      videoId: 'stability-video',
      stripId: 'stability-episode-strip',
      reelBarId: 'stability-reel-bar',
      initialGroup: 'stability_stable',
    });

    renderBenchmarks('stability', {
      curveId: 'chart-stab-trans-curve',
      runtimeId: 'chart-stab-runtime-bar',
      paretoId: 'chart-stab-pareto',
      penetrationId: 'chart-stab-penetration-bar',
    });

    createShowcaseController({
      tabContainerId: 'ablation-dataset-tabs',
      titleId: 'ablation-group-title',
      descId: 'ablation-group-desc',
      metaId: 'ablation-episode-meta',
      videoId: 'ablation-video',
      stripId: 'ablation-episode-strip',
      reelBarId: 'ablation-reel-bar',
      initialGroup: 'movi_c_ablations',
      onGroupChange: (group) => {
        renderMetricPair(group.dataset_key, 'ablations', {
          transId: 'chart-ablation-trans',
          penId: 'chart-ablation-pen',
        });
      },
    });
  }

  try {
    init();
  } catch (err) {
    console.error('TrajSim website initialization failed:', err);
  }
})();
