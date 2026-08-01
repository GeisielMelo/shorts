(function () {
  'use strict'
  var api = window.ShotFic
  if (!api) return

  var voiceSelect = document.getElementById('field-voice-id')
  var voiceHint = document.getElementById('field-voice-id-hint')
  var audioSelect = document.getElementById('field-audio-message-id')
  var audioHint = document.getElementById('field-audio-message-hint')
  var soundtrackSelect = document.getElementById('field-soundtrack-id')
  var soundtrackHint = document.getElementById('field-soundtrack-hint')

  var voices = null
  var usePremiumVoices = true
  var soundtracksLoaded = false
  var audioMessages = null

  function selectedMessage() {
    if (!audioMessages) return null
    var id = audioSelect.value
    for (var i = 0; i < audioMessages.length; i++) {
      if (audioMessages[i].id === id) return audioMessages[i]
    }
    return null
  }

  // Voice is derived from the selected message's gender: pre-select the voice
  // for that gender and keep the select locked unless there is a real choice
  // (more than one voice of that gender).
  function renderVoiceOptions() {
    if (!voices) return
    var message = selectedMessage()
    voiceHint.hidden = true
    voiceSelect.innerHTML = ''
    if (!message) {
      voiceSelect.innerHTML = '<option value="">Select a message first...</option>'
      voiceSelect.disabled = true
      return
    }
    var matching = voices.filter(function (v) { return v.gender === message.gender })
    if (!matching.length) {
      voiceSelect.innerHTML = '<option value="">No ' + message.gender + ' voice available</option>'
      voiceSelect.disabled = true
      voiceHint.hidden = false
      voiceHint.textContent = usePremiumVoices
        ? 'No ' + message.gender + ' voice in the catalog. Add one on the Voices page.'
        : 'No ' + message.gender + ' premade voice available from ElevenLabs.'
      return
    }
    matching.forEach(function (v) {
      var opt = document.createElement('option')
      opt.value = v.voice_id
      opt.textContent = v.label + ' (' + v.gender + ')'
      voiceSelect.appendChild(opt)
    })
    voiceSelect.value = matching[0].voice_id
    voiceSelect.disabled = matching.length < 2
  }

  // Premium voices on -> catalog from the Voices page; off -> ElevenLabs
  // premade (free) voices. Both endpoints share the same item shape.
  function loadVoices() {
    if (voices) return Promise.resolve()
    return api.getJSON('/api/settings')
      .then(function (settings) {
        usePremiumVoices = !!(settings && settings.use_premium_voices)
        return api.getJSON(usePremiumVoices ? '/api/voices' : '/api/voices/premade')
      })
      .then(function (payload) {
        voices = (payload && payload.items) || []
        renderVoiceOptions()
      })
      .catch(function (e) {
        voiceSelect.innerHTML = '<option value="">Failed to load</option>'
        voiceSelect.disabled = true
        voiceHint.hidden = false
        voiceHint.textContent = 'Failed to load voices: ' + e.message
      })
  }

  function renderAudioOptions() {
    if (!audioMessages) return
    audioSelect.innerHTML = ''
    var available = 0
    audioMessages.forEach(function (m) {
      if (m.queued || m.exhausted) return
      available++
      var opt = document.createElement('option')
      opt.value = m.id
      opt.textContent = m.label + ' (' + m.gender + ')'
      audioSelect.appendChild(opt)
    })
    audioSelect.disabled = false
    audioHint.textContent = available > 0
      ? available + ' message(s) available.'
      : 'No messages available - all are queued or exhausted.'
    renderVoiceOptions()
  }

  function loadAudioMessages() {
    if (audioMessages) return Promise.resolve()
    return api.getJSON('/api/audio-messages?page_size=100')
      .then(function (payload) {
        audioMessages = (payload && payload.items) || []
        renderAudioOptions()
      })
      .catch(function (e) {
        audioSelect.innerHTML = '<option value="">Failed to load</option>'
        audioSelect.disabled = true
        audioHint.textContent = 'Failed to load messages: ' + e.message
      })
  }

  function loadSoundtracks() {
    if (soundtracksLoaded) return Promise.resolve()
    return api.getJSON('/api/soundtracks?page_size=100')
      .then(function (payload) {
        var items = (payload && payload.items) || []
        soundtracksLoaded = true
        if (!items.length) {
          soundtrackSelect.innerHTML = '<option value="">No soundtracks available</option>'
          soundtrackSelect.disabled = true
          soundtrackHint.hidden = false
          return
        }
        soundtrackSelect.innerHTML = '<option value="">None</option>'
        items.forEach(function (s) {
          var opt = document.createElement('option')
          opt.value = s.id
          opt.textContent = s.label
          soundtrackSelect.appendChild(opt)
        })
        soundtrackSelect.disabled = false
      })
      .catch(function () {
        soundtrackSelect.innerHTML = '<option value="">Failed to load</option>'
        soundtrackSelect.disabled = true
      })
  }

  audioSelect.addEventListener('change', renderVoiceOptions)

  document.getElementById('btn-new-job').addEventListener('click', function () {
    loadVoices()
    loadAudioMessages()
    loadSoundtracks()
    api.openDialog('new-job-dialog')
  })

  document.querySelectorAll('[data-dialog-close]').forEach(function (btn) {
    btn.addEventListener('click', function () { api.closeDialog(btn.getAttribute('data-dialog-close')) })
  })

  document.getElementById('new-job-form').addEventListener('submit', function (event) {
    event.preventDefault()
    // Disabled selects (pre-selected voice, empty soundtrack list) are not
    // included in FormData, so the payload is assembled explicitly.
    var data = {}
    if (audioSelect.value) data.audio_message_id = audioSelect.value
    if (voiceSelect.value) data.voice_id = voiceSelect.value
    if (!soundtrackSelect.disabled && soundtrackSelect.value) data.soundtrack_id = soundtrackSelect.value
    if (!data.audio_message_id) {
      api.toast('Select a message first', 'error')
      return
    }
    if (!data.voice_id) {
      api.toast('No voice available for this message - register one on the Voices page', 'error')
      return
    }
    api.postJSON('/api/jobs', data)
      .then(function (result) {
        var count = (result && result.count) || 0
        api.toast('Enqueued ' + count + ' job(s)', 'success')
        setTimeout(function () { window.location.reload() }, 500)
      })
      .catch(function (e) { api.toast(e.message, 'error') })
  })

  document.querySelectorAll('[data-action="requeue"]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var id = btn.getAttribute('data-id')
      api.postJSON('/api/jobs/' + id + '/requeue')
        .then(function () {
          api.toast('Job requeued', 'success')
          setTimeout(function () { window.location.reload() }, 400)
        })
        .catch(function (e) { api.toast(e.message, 'error') })
    })
  })

  // Polling: refresh status of active rows while any is pending/processing.
  function hasActiveRows() {
    return !!document.querySelector('tbody [data-cell-status] [class*="text-processing"], tbody [data-cell-status] [class*="text-pending"]')
  }

  function buildStatusBadgeHTML(status) {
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

  if (hasActiveRows()) {
    var controller
    var delay = 3000
    var timer
    var stopped = false

    function schedule(ms) { if (!stopped) timer = setTimeout(tick, ms) }

    function tick() {
      if (document.hidden) { schedule(3000); return }
      if (controller) controller.abort()
      controller = new AbortController()
      var params = new URLSearchParams(window.location.search)
      fetch('/api/jobs?' + params.toString(), { signal: controller.signal })
        .then(function (r) { return r.ok ? r.json() : Promise.reject(new Error('status ' + r.status)) })
        .then(function (payload) {
          delay = 3000
          var items = (payload && payload.items) || []
          var activeCount = 0
          items.forEach(function (item) {
            if (item.status === 'pending' || item.status === 'processing') activeCount++
            var row = document.querySelector('tr[data-id="' + item.id + '"]')
            if (!row) return
            var cellStatus = row.querySelector('[data-cell-status]')
            var cellStep = row.querySelector('[data-cell-step]')
            var cellCompleted = row.querySelector('[data-cell-completed]')
            if (cellStatus) cellStatus.innerHTML = buildStatusBadgeHTML(item.status)
            if (cellStep) cellStep.textContent = item.current_step
            if (cellCompleted && item.completed_at) {
              cellCompleted.textContent = new Date(item.completed_at).toLocaleString()
            }
          })
          if (activeCount === 0) { stopped = true; return }
          schedule(3000)
        })
        .catch(function (err) {
          if (err && err.name === 'AbortError') return
          delay = Math.min(delay * 2, 30000)
          schedule(delay)
        })
    }

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && !stopped && !timer) tick()
    })
    tick()
  }
})()
