(function () {
  'use strict'
  var api = window.ShotFic
  if (!api) return

  // --- Subtitles (font, size, position) -------------------------------------
  // Preview only approximates the chosen style; the real rendering is done by
  // ffmpeg/libass when burning subtitles into the video, not by the web UI.
  var fontSelect = document.getElementById('font-select')
  var sizeInput = document.getElementById('subtitle-size')
  var sizeValue = document.getElementById('subtitle-size-value')
  var positionGroup = document.getElementById('subtitle-position-group')
  var previewFrame = document.getElementById('subtitle-preview-frame')
  var previewText = document.getElementById('subtitle-preview-text')
  var saveSubtitlesBtn = document.getElementById('save-subtitles')

  function currentPosition() {
    var checked = positionGroup && positionGroup.querySelector('input[name="subtitle-position"]:checked')
    return checked ? checked.value : 'bottom'
  }

  function previewFontStack(folder) {
    if (!folder || folder === 'default') return ''
    return '"' + folder.replace(/_/g, ' ') + '", ui-sans-serif, system-ui, sans-serif'
  }

  // The burned-in subtitles use ASS units on a 1080x1920 canvas (see
  // CaptionService); scale by the preview frame height so the text takes up
  // the same fraction of the frame that it will take up of the video.
  var ASS_CANVAS_HEIGHT = 1920
  // Mirrors SUBTITLE_POSITION_STYLE marginV / DEFAULT_STYLE.borderWidth in caption.service.ts
  var ASS_MARGIN_V = { top: 160, center: 0, bottom: 384 }
  var ASS_OUTLINE_WIDTH = 4

  function assToPreviewPx(units) {
    var frameHeight = (previewFrame && previewFrame.clientHeight) || 320
    return units * (frameHeight / ASS_CANVAS_HEIGHT)
  }

  function previewFontSizePx(size) {
    var n = Number(size) || 48
    // 4px floor so the text stays visible at the smallest sizes
    return Math.max(4, assToPreviewPx(n))
  }

  function previewJustify(position) {
    if (position === 'top') return 'flex-start'
    if (position === 'center') return 'center'
    return 'flex-end'
  }

  if (fontSelect && sizeInput && positionGroup && previewFrame && previewText && saveSubtitlesBtn) {
    var applyPreview = function () {
      var position = currentPosition()
      var outline = Math.max(0.5, assToPreviewPx(ASS_OUTLINE_WIDTH)).toFixed(2) + 'px #000'
      previewText.style.fontFamily = previewFontStack(fontSelect.value)
      previewText.style.fontSize = previewFontSizePx(sizeInput.value).toFixed(2) + 'px'
      previewText.style.textShadow = '0 0 ' + outline + ', 0 0 ' + outline + ', 0 0 ' + outline
      previewText.style.marginTop = position === 'top' ? assToPreviewPx(ASS_MARGIN_V.top).toFixed(2) + 'px' : ''
      previewText.style.marginBottom = position === 'bottom' ? assToPreviewPx(ASS_MARGIN_V.bottom).toFixed(2) + 'px' : ''
      previewFrame.style.justifyContent = previewJustify(position)
      if (sizeValue) sizeValue.textContent = sizeInput.value
    }
    applyPreview()
    fontSelect.addEventListener('change', applyPreview)
    sizeInput.addEventListener('input', applyPreview)
    positionGroup.addEventListener('change', applyPreview)

    saveSubtitlesBtn.addEventListener('click', function () {
      var size = Number(sizeInput.value)
      if (!Number.isInteger(size) || size < 16 || size > 120) {
        api.toast('Size must be a whole number between 16 and 120', 'error')
        return
      }
      api
        .patchJSON('/api/settings', {
          font: fontSelect.value,
          subtitle_size: size,
          subtitle_position: currentPosition(),
        })
        .then(function () {
          api.toast('Subtitle style saved', 'success')
        })
        .catch(function (e) {
          api.toast(e.message, 'error')
        })
    })
  }

  // --- Voice generation ----------------------------------------------------
  var premiumToggle = document.getElementById('use-premium-voices')
  if (premiumToggle) {
    premiumToggle.addEventListener('change', function () {
      api
        .patchJSON('/api/settings', { use_premium_voices: premiumToggle.checked })
        .then(function () {
          api.toast(
            premiumToggle.checked
              ? 'Premium voices enabled - jobs use the Voices catalog'
              : 'Premium voices disabled - jobs use free premade voices',
            'success'
          )
        })
        .catch(function (e) {
          premiumToggle.checked = !premiumToggle.checked
          api.toast(e.message, 'error')
        })
    })
  }

  // --- Social networks -----------------------------------------------------
  function rowPayload(row) {
    return {
      label: row.querySelector('[data-field="label"]').value.trim(),
      color: row.querySelector('[data-field="color"]').value,
    }
  }

  document.querySelectorAll('#platform-list [data-action="save-network"]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var row = btn.closest('[data-network-id]')
      var id = row.getAttribute('data-network-id')
      api
        .patchJSON('/api/social-networks/' + id, rowPayload(row))
        .then(function () {
          api.toast('Platform saved', 'success')
        })
        .catch(function (e) {
          api.toast(e.message, 'error')
        })
    })
  })

  document.querySelectorAll('#platform-list [data-field="enabled"]').forEach(function (toggle) {
    toggle.addEventListener('change', function () {
      var row = toggle.closest('[data-network-id]')
      var id = row.getAttribute('data-network-id')
      api
        .patchJSON('/api/social-networks/' + id, { enabled: toggle.checked })
        .then(function () {
          api.toast(toggle.checked ? 'Platform enabled' : 'Platform disabled', 'success')
        })
        .catch(function (e) {
          toggle.checked = !toggle.checked
          api.toast(e.message, 'error')
        })
    })
  })

  var addForm = document.getElementById('add-network-form')
  addForm.addEventListener('submit', function (event) {
    event.preventDefault()
    var payload = {
      slug: document.getElementById('add-slug').value.trim(),
      label: document.getElementById('add-label').value.trim(),
      color: document.getElementById('add-color').value,
      enabled: document.getElementById('add-enabled').checked,
    }
    api
      .postJSON('/api/social-networks', payload)
      .then(function () {
        api.toast('Platform added', 'success')
        setTimeout(function () { window.location.reload() }, 400)
      })
      .catch(function (e) {
        api.toast(e.message, 'error')
      })
  })
})()
