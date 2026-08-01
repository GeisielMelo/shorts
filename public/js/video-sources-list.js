(function () {
  'use strict'
  var api = window.ShotFic
  if (!api) return

  var newBtn = document.getElementById('btn-new-video-source')
  if (newBtn) newBtn.addEventListener('click', function () { api.openDialog('new-video-source-dialog') })

  var importBtn = document.getElementById('btn-import-video-source')
  if (importBtn) importBtn.addEventListener('click', function () { api.openDialog('import-video-source-dialog') })

  document.querySelectorAll('[data-dialog-close]').forEach(function (btn) {
    btn.addEventListener('click', function () { api.closeDialog(btn.getAttribute('data-dialog-close')) })
  })

  var form = document.getElementById('new-video-source-form')
  form.addEventListener('submit', function (event) {
    event.preventDefault()
    var data = Object.fromEntries(new FormData(event.target).entries())
    var submitBtn = event.target.querySelector('button[type="submit"]')
    var original = submitBtn.innerHTML
    submitBtn.disabled = true
    submitBtn.innerHTML = '<i data-lucide="loader-2" class="h-3.5 w-3.5 animate-spin"></i>Fetching...'
    if (window.lucide) window.lucide.createIcons()
    api.postJSON('/api/video-sources', data)
      .then(function () {
        api.toast('Video source added', 'success')
        setTimeout(function () { window.location.reload() }, 400)
      })
      .catch(function (e) {
        submitBtn.disabled = false
        submitBtn.innerHTML = original
        if (window.lucide) window.lucide.createIcons()
        api.toast(e.message, 'error')
      })
  })

  var importForm = document.getElementById('import-video-source-form')
  if (importForm) importForm.addEventListener('submit', function (event) {
    event.preventDefault()
    var fileInput = document.getElementById('field-import-file')
    if (!fileInput.files || fileInput.files.length === 0) {
      api.toast('Choose a video file first', 'error')
      return
    }

    var formData = new FormData()
    formData.append('file', fileInput.files[0])
    var title = importForm.querySelector('input[name="title"]').value.trim()
    if (title) formData.append('title', title)

    var submitBtn = importForm.querySelector('button[type="submit"]')
    var original = submitBtn.innerHTML
    submitBtn.disabled = true
    submitBtn.innerHTML = '<i data-lucide="loader-2" class="h-3.5 w-3.5 animate-spin"></i>Importing...'
    if (window.lucide) window.lucide.createIcons()

    var progressWrap = document.getElementById('import-progress')
    var progressBar = document.getElementById('import-progress-bar')
    var progressPct = document.getElementById('import-progress-pct')
    progressWrap.classList.remove('hidden')
    progressWrap.classList.add('flex')

    function fail(message) {
      submitBtn.disabled = false
      submitBtn.innerHTML = original
      if (window.lucide) window.lucide.createIcons()
      progressWrap.classList.add('hidden')
      progressWrap.classList.remove('flex')
      progressBar.style.width = '0'
      progressPct.textContent = '0%'
      api.toast(message, 'error')
    }

    // XHR instead of fetch: upload progress events for large video files.
    var xhr = new XMLHttpRequest()
    xhr.open('POST', '/api/video-sources/import')
    xhr.upload.addEventListener('progress', function (e) {
      if (!e.lengthComputable) return
      var pct = Math.round((e.loaded / e.total) * 100)
      progressBar.style.width = pct + '%'
      progressPct.textContent = pct < 100 ? pct + '%' : 'probing...'
    })
    xhr.addEventListener('load', function () {
      if (xhr.status >= 200 && xhr.status < 300) {
        api.toast('Video imported', 'success')
        setTimeout(function () { window.location.reload() }, 400)
        return
      }
      var message = 'Import failed: ' + xhr.status
      try {
        var payload = JSON.parse(xhr.responseText)
        if (payload && payload.message) {
          message = Array.isArray(payload.message) ? payload.message.join(', ') : String(payload.message)
        }
      } catch (_) { /* keep the status fallback */ }
      fail(message)
    })
    xhr.addEventListener('error', function () { fail('Network error during upload') })
    xhr.send(formData)
  })

  document.querySelectorAll('[data-action="quarantine"]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var id = btn.getAttribute('data-id')
      var quarantined = btn.getAttribute('data-quarantined') === 'true'
      api.patchJSON('/api/video-sources/' + id, { quarantined: !quarantined })
        .then(function () {
          api.toast(quarantined ? 'Source restored' : 'Source quarantined', 'success')
          setTimeout(function () { window.location.reload() }, 300)
        })
        .catch(function (e) { api.toast(e.message, 'error') })
    })
  })

  document.querySelectorAll('[data-action="delete"]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (!api.confirm('Delete this video source? Clips and usage will be removed.')) return
      var id = btn.getAttribute('data-id')
      api.del('/api/video-sources/' + id)
        .then(function () {
          api.toast('Deleted', 'success')
          setTimeout(function () { window.location.reload() }, 300)
        })
        .catch(function (e) { api.toast(e.message, 'error') })
    })
  })

  var search = document.querySelector('input[type="search"][name="q"]')
  if (search) {
    search.addEventListener('input', api.debounce(function () { search.form.submit() }, 400))
  }
})()
