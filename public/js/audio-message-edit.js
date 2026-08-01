(function () {
  'use strict'
  var api = window.ShotFic
  if (!api) return

  var form = document.getElementById('edit-audio-message-form')
  if (!form) return
  var id = form.getAttribute('data-id')

  form.addEventListener('submit', function (event) {
    event.preventDefault()
    var data = Object.fromEntries(new FormData(form).entries())
    api.patchJSON('/api/audio-messages/' + id, data)
      .then(function () {
        api.toast('Saved', 'success')
        setTimeout(function () { window.location.href = '/audio-messages' }, 400)
      })
      .catch(function (e) { api.toast(e.message, 'error') })
  })
})()
