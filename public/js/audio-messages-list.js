(function () {
  'use strict'
  var api = window.ShotFic
  if (!api) return

  var newBtn = document.getElementById('btn-new-audio-message')
  if (newBtn) newBtn.addEventListener('click', function () { api.openDialog('new-audio-message-dialog') })

  document.querySelectorAll('[data-dialog-close]').forEach(function (btn) {
    btn.addEventListener('click', function () { api.closeDialog(btn.getAttribute('data-dialog-close')) })
  })

  document.getElementById('new-audio-message-form').addEventListener('submit', function (event) {
    event.preventDefault()
    var data = Object.fromEntries(new FormData(event.target).entries())
    api.postJSON('/api/audio-messages', data)
      .then(function () {
        api.toast('Message created', 'success')
        setTimeout(function () { window.location.reload() }, 400)
      })
      .catch(function (e) { api.toast(e.message, 'error') })
  })

  document.querySelectorAll('[data-action="delete"]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (!api.confirm('Delete this audio message?')) return
      var id = btn.getAttribute('data-id')
      api.del('/api/audio-messages/' + id)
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
