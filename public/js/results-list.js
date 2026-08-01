(function () {
  'use strict'
  var api = window.ShotFic
  if (!api) return

  document.querySelectorAll('[data-action="delete-result"]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (!api.confirm('Delete this rendered video? The file is removed from disk.')) return
      var platform = btn.getAttribute('data-platform')
      var filename = btn.getAttribute('data-filename')
      api.del('/api/results/' + encodeURIComponent(platform) + '/' + encodeURIComponent(filename))
        .then(function () {
          api.toast('Deleted', 'success')
          setTimeout(function () { window.location.reload() }, 300)
        })
        .catch(function (e) { api.toast(e.message, 'error') })
    })
  })

  document.querySelectorAll('[data-action="delete-group"]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var platform = btn.getAttribute('data-platform')
      var count = btn.getAttribute('data-count')
      if (!api.confirm('Delete all ' + count + ' video(s) for "' + platform + '"? Files are removed from disk.')) return
      api.del('/api/results/' + encodeURIComponent(platform))
        .then(function () {
          api.toast('Deleted ' + count + ' video(s)', 'success')
          setTimeout(function () { window.location.reload() }, 300)
        })
        .catch(function (e) { api.toast(e.message, 'error') })
    })
  })
})()
