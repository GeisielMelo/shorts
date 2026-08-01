(function () {
  'use strict'
  var api = window.ShotFic
  if (!api) return

  var newBtn = document.getElementById('btn-new-voice')
  if (newBtn) newBtn.addEventListener('click', function () { api.openDialog('new-voice-dialog') })

  document.querySelectorAll('[data-dialog-close]').forEach(function (btn) {
    btn.addEventListener('click', function () { api.closeDialog(btn.getAttribute('data-dialog-close')) })
  })

  document.getElementById('new-voice-form').addEventListener('submit', function (event) {
    event.preventDefault()
    var data = Object.fromEntries(new FormData(event.target).entries())
    api.postJSON('/api/voices', data)
      .then(function () {
        api.toast('Voice added', 'success')
        setTimeout(function () { window.location.reload() }, 400)
      })
      .catch(function (e) { api.toast(e.message, 'error') })
  })

  document.querySelectorAll('[data-action="delete"]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (!api.confirm('Delete this voice?')) return
      var id = btn.getAttribute('data-id')
      api.del('/api/voices/' + id)
        .then(function () {
          api.toast('Deleted', 'success')
          setTimeout(function () { window.location.reload() }, 300)
        })
        .catch(function (e) { api.toast(e.message, 'error') })
    })
  })
})()
