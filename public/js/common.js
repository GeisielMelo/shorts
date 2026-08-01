(function (global) {
  'use strict'

  function parseErrorMessage(payload, status) {
    if (payload && payload.message) {
      if (Array.isArray(payload.message)) return payload.message.join(', ')
      return String(payload.message)
    }
    return 'Request failed: ' + status
  }

  async function request(method, url, body) {
    const init = { method: method }
    if (body !== undefined) {
      init.headers = { 'Content-Type': 'application/json' }
      init.body = JSON.stringify(body)
    }
    const response = await fetch(url, init)
    if (response.status === 204) return null
    const text = await response.text()
    let data = null
    if (text) {
      try { data = JSON.parse(text) } catch (_) { data = null }
    }
    if (!response.ok) {
      const msg = data ? parseErrorMessage(data, response.status) : ('Request failed: ' + response.status)
      const err = new Error(msg)
      err.status = response.status
      err.payload = data
      throw err
    }
    return data
  }

  function getJSON(url) { return request('GET', url) }
  function postJSON(url, body) { return request('POST', url, body || {}) }
  function patchJSON(url, body) { return request('PATCH', url, body || {}) }
  function deleteRequest(url) { return request('DELETE', url) }

  function ensureToastRoot() {
    let root = document.getElementById('toast-root')
    if (!root) {
      root = document.createElement('div')
      root.id = 'toast-root'
      root.className = 'pointer-events-none fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 sm:bottom-6 sm:right-6'
      root.setAttribute('aria-live', 'polite')
      root.setAttribute('aria-atomic', 'true')
      document.body.appendChild(root)
    }
    return root
  }

  function toast(message, type) {
    const root = ensureToastRoot()
    const kind = type === 'error' ? 'error' : (type === 'success' ? 'success' : 'info')
    const iconByKind = { error: 'circle-x', success: 'circle-check', info: 'info' }
    const colorByKind = {
      error: 'border-failed/60 bg-failed-soft text-failed',
      success: 'border-completed/60 bg-completed-soft text-completed',
      info: 'border-border bg-surface text-text',
    }
    const el = document.createElement('div')
    el.className = 'pointer-events-auto flex items-start gap-2 rounded-lg border px-3 py-2 text-sm shadow-lg backdrop-blur-md transition-all ' + colorByKind[kind]
    el.setAttribute('role', kind === 'error' ? 'alert' : 'status')
    el.innerHTML = '<i data-lucide="' + iconByKind[kind] + '" class="mt-0.5 h-4 w-4 shrink-0"></i><span class="flex-1 break-words">' + escapeHTML(String(message)) + '</span>'
    root.appendChild(el)
    if (global.lucide) global.lucide.createIcons()
    setTimeout(function () {
      el.classList.add('opacity-0', 'translate-y-1')
      setTimeout(function () { el.remove() }, 200)
    }, 4000)
  }

  function escapeHTML(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
  }

  function confirmAction(message) {
    return window.confirm(message)
  }

  function debounce(fn, ms) {
    let t
    return function debounced() {
      const args = arguments
      const ctx = this
      clearTimeout(t)
      t = setTimeout(function () { fn.apply(ctx, args) }, ms)
    }
  }

  function openDialog(id) {
    const dlg = document.getElementById(id)
    if (dlg && typeof dlg.showModal === 'function') dlg.showModal()
  }

  function closeDialog(id) {
    const dlg = document.getElementById(id)
    if (dlg && typeof dlg.close === 'function') dlg.close()
  }

  global.ShotFic = {
    request: request,
    getJSON: getJSON,
    postJSON: postJSON,
    patchJSON: patchJSON,
    del: deleteRequest,
    toast: toast,
    confirm: confirmAction,
    debounce: debounce,
    openDialog: openDialog,
    closeDialog: closeDialog,
    escapeHTML: escapeHTML,
  }
})(window)
