(function () {
  'use strict'
  var api = window.ShotFic
  if (!api) return

  var STEP_ORDER = ['audio', 'background', 'aspect', 'mount', 'subtitles']
  var TERMINAL = { completed: true, failed: true }

  var root = document.querySelector('[data-job-id]')
  if (!root) return
  var jobId = root.getAttribute('data-job-id')

  // Requeue
  var requeueBtn = document.getElementById('btn-requeue')
  if (requeueBtn) {
    requeueBtn.addEventListener('click', function () {
      api.postJSON('/api/jobs/' + jobId + '/requeue')
        .then(function () {
          api.toast('Job requeued', 'success')
          setTimeout(function () { window.location.reload() }, 400)
        })
        .catch(function (e) { api.toast(e.message, 'error') })
    })
  }

  // --- Polling ---

  function stepState(name, current, status) {
    var i = STEP_ORDER.indexOf(name)
    if (i === -1) return 'pending'
    if (status === 'completed' || current === 'completed') return 'done'
    if (status === 'pending') return 'pending'
    var c = STEP_ORDER.indexOf(current)
    if (c === -1) return 'pending'
    if (i < c) return 'done'
    if (i === c && status === 'failed') return 'failed'
    if (i === c && status === 'processing') return 'current'
    return 'pending'
  }

  function buildStatusBadge(status) {
    var soft = {
      pending: 'bg-pending-soft text-pending',
      processing: 'bg-processing-soft text-processing',
      completed: 'bg-completed-soft text-completed',
      failed: 'bg-failed-soft text-failed',
    }[status] || 'bg-pending-soft text-pending'
    var dot = {
      pending: 'bg-pending',
      processing: 'bg-processing animate-pulse',
      completed: 'bg-completed',
      failed: 'bg-failed',
    }[status] || 'bg-pending'
    return '<span class="inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-0.5 text-xs font-medium capitalize ' + soft + '">' +
      '<span class="h-1.5 w-1.5 rounded-full ' + dot + '"></span>' + status + '</span>'
  }

  function stepItemInner(name, index, state, isLast) {
    var textClass = {
      done: 'text-completed',
      current: 'text-accent',
      failed: 'text-failed',
      pending: 'text-text-subtle',
    }[state]
    var circleClass = {
      done: 'border-completed bg-completed-soft',
      current: 'border-accent bg-accent-soft',
      failed: 'border-failed bg-failed-soft',
      pending: 'border-border bg-surface-2',
    }[state]
    var iconHTML = {
      done: '<i data-lucide="check" class="h-3 w-3"></i>',
      current: '<i data-lucide="loader-2" class="h-3 w-3 animate-spin"></i>',
      failed: '<i data-lucide="x" class="h-3 w-3"></i>',
      pending: '<span class="text-[10px] font-medium">' + index + '</span>',
    }[state]
    var html = '<div class="flex items-center gap-2 ' + textClass + '">' +
      '<span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ' + circleClass + '" data-step-icon>' + iconHTML + '</span>' +
      '<span class="font-medium capitalize" data-step-label>' + name + '</span>' +
      '</div>'
    if (!isLast) html += '<span class="mx-2 h-px w-4 bg-border sm:w-8"></span>'
    return html
  }

  function updateStepIndicator(currentStep, status) {
    var indicator = document.querySelector('[data-step-indicator]')
    if (!indicator) return
    indicator.setAttribute('data-current-step', currentStep)
    indicator.setAttribute('data-job-status', status)
    var items = indicator.querySelectorAll('li[data-step]')
    items.forEach(function (li, idx) {
      var name = li.getAttribute('data-step')
      var state = stepState(name, currentStep, status)
      if (li.getAttribute('data-state') === state) return
      li.setAttribute('data-state', state)
      li.innerHTML = stepItemInner(name, idx + 1, state, idx === items.length - 1)
    })
    if (window.lucide) window.lucide.createIcons()
  }

  function relative(iso) {
    if (!iso) return null
    var d = new Date(iso)
    if (isNaN(d.getTime())) return null
    var diff = Date.now() - d.getTime()
    if (diff < 0) return 'just now'
    var s = Math.floor(diff / 1000)
    if (s < 45) return 'just now'
    var m = Math.floor(s / 60)
    if (m < 60) return m + 'm ago'
    var h = Math.floor(m / 60)
    if (h < 24) return h + 'h ago'
    var days = Math.floor(h / 24)
    return days + 'd ago'
  }

  function renderStatus(data) {
    // Badge
    var badgesRoot = document.querySelector('[data-job-badges]')
    if (badgesRoot) {
      // find the status badge: second child span. Rebuild only status badge slot
      var existing = badgesRoot.querySelectorAll('span')
      // The platform badge is first; status badge is the next full span group.
      // Easiest: rebuild everything after platform span by re-rendering status badge.
      // We identify the status badge by text-content that is one of the status names.
      for (var i = 0; i < existing.length; i++) {
        var txt = (existing[i].textContent || '').trim().toLowerCase()
        if (txt === 'pending' || txt === 'processing' || txt === 'completed' || txt === 'failed') {
          var wrap = document.createElement('div')
          wrap.innerHTML = buildStatusBadge(data.status)
          existing[i].replaceWith(wrap.firstChild)
          break
        }
      }
    }

    // Current step label
    var label = document.querySelector('[data-current-step-label]')
    if (label) label.textContent = 'current: ' + data.current_step

    // Step indicator
    updateStepIndicator(data.current_step, data.status)

    // Timeline
    var started = document.querySelector('[data-timeline-started]')
    var completed = document.querySelector('[data-timeline-completed]')
    if (started && data.started_at) started.textContent = relative(data.started_at)
    if (completed && data.completed_at) completed.textContent = relative(data.completed_at)
  }

  var controller
  var backoff = 2500
  var timer

  function scheduleNext(ms) {
    timer = setTimeout(tick, ms)
  }

  function tick() {
    if (document.hidden) { scheduleNext(2500); return }
    if (controller) controller.abort()
    controller = new AbortController()
    fetch('/api/jobs/' + jobId + '/status.json', { signal: controller.signal })
      .then(function (r) {
        if (!r.ok) throw new Error('status ' + r.status)
        return r.json()
      })
      .then(function (data) {
        backoff = 2500
        renderStatus(data)
        if (TERMINAL[data.status]) {
          // Reload once to pull any newly-related data (generated_video, result link, etc.)
          setTimeout(function () { window.location.reload() }, 600)
          return
        }
        scheduleNext(2500)
      })
      .catch(function (err) {
        if (err.name === 'AbortError') return
        backoff = Math.min(backoff * 2, 30000)
        scheduleNext(backoff)
      })
  }

  // Only poll if job is not yet terminal
  var initialStatusEl = document.querySelector('[data-job-badges] span')
  var initialText = ''
  if (initialStatusEl) {
    var all = document.querySelectorAll('[data-job-badges] span')
    for (var k = 0; k < all.length; k++) {
      var t = (all[k].textContent || '').trim().toLowerCase()
      if (t === 'pending' || t === 'processing' || t === 'completed' || t === 'failed') {
        initialText = t
        break
      }
    }
  }
  if (!TERMINAL[initialText]) {
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && !timer) tick()
    })
    tick()
  }
})()
