(function () {
  'use strict'

  var SVG_NS = 'http://www.w3.org/2000/svg'

  function svgEl(name, attrs) {
    var el = document.createElementNS(SVG_NS, name)
    Object.keys(attrs).forEach(function (k) { el.setAttribute(k, attrs[k]) })
    return el
  }

  // Donut built from stroked circles: each segment is a dash of length
  // (fraction * circumference) offset by the running total, on a ring
  // rotated -90deg so the first segment starts at 12 o'clock.
  function buildDonut(stats, metric, centerLabel) {
    var size = 168
    var radius = 62
    var strokeWidth = 22
    var c = 2 * Math.PI * radius
    var total = stats.reduce(function (sum, s) { return sum + s[metric] }, 0)

    var svg = svgEl('svg', {
      viewBox: '0 0 ' + size + ' ' + size,
      width: size,
      height: size,
      role: 'img',
      'aria-label': centerLabel + ' by platform',
    })

    var track = svgEl('circle', {
      cx: size / 2, cy: size / 2, r: radius,
      fill: 'none', 'stroke-width': strokeWidth,
      stroke: 'currentColor', 'stroke-opacity': '0.08',
    })
    svg.appendChild(track)

    if (total > 0) {
      var offset = 0
      stats.forEach(function (s) {
        var value = s[metric]
        if (!value) return
        var frac = value / total
        var seg = svgEl('circle', {
          cx: size / 2, cy: size / 2, r: radius,
          fill: 'none', 'stroke-width': strokeWidth,
          stroke: s.color, 'stroke-opacity': s.enabled ? '1' : '0.35',
          'stroke-dasharray': (frac * c) + ' ' + c,
          'stroke-dashoffset': String(-offset * c),
          transform: 'rotate(-90 ' + (size / 2) + ' ' + (size / 2) + ')',
        })
        var title = document.createElementNS(SVG_NS, 'title')
        title.textContent = s.label + ': ' + value + ' (' + Math.round(frac * 100) + '%)'
        seg.appendChild(title)
        svg.appendChild(seg)
        offset += frac
      })
    }

    var num = svgEl('text', {
      x: size / 2, y: size / 2 - 2,
      'text-anchor': 'middle', 'dominant-baseline': 'middle',
      fill: 'currentColor', 'font-size': '26', 'font-weight': '600',
    })
    num.textContent = String(total)
    svg.appendChild(num)

    var caption = svgEl('text', {
      x: size / 2, y: size / 2 + 20,
      'text-anchor': 'middle', 'dominant-baseline': 'middle',
      fill: 'currentColor', 'fill-opacity': '0.55', 'font-size': '11',
    })
    caption.textContent = centerLabel
    svg.appendChild(caption)

    return { svg: svg, total: total }
  }

  function buildLegend(stats, metric, total) {
    var list = document.createElement('ul')
    list.className = 'flex min-w-0 flex-1 flex-col gap-2'
    stats.forEach(function (s) {
      var value = s[metric]
      var pct = total > 0 ? Math.round((value / total) * 100) : 0
      var li = document.createElement('li')
      li.className = 'flex items-center gap-2 text-xs' + (s.enabled ? '' : ' opacity-50')
      var dot = document.createElement('span')
      dot.className = 'h-2.5 w-2.5 shrink-0 rounded-full'
      dot.style.backgroundColor = s.color
      var label = document.createElement('span')
      label.className = 'min-w-0 flex-1 truncate text-text-muted'
      label.textContent = s.label + (s.enabled ? '' : ' (disabled)')
      var count = document.createElement('span')
      count.className = 'font-mono text-text'
      count.textContent = String(value)
      var share = document.createElement('span')
      share.className = 'w-9 text-right font-mono text-text-subtle'
      share.textContent = pct + '%'
      li.appendChild(dot)
      li.appendChild(label)
      li.appendChild(count)
      li.appendChild(share)
      list.appendChild(li)
    })
    return list
  }

  function renderCharts() {
    var dataEl = document.getElementById('platform-stats-data')
    if (!dataEl) return
    var stats
    try { stats = JSON.parse(dataEl.textContent) } catch (_) { return }
    if (!Array.isArray(stats) || !stats.length) return

    document.querySelectorAll('[data-donut-chart]').forEach(function (root) {
      var metric = root.getAttribute('data-donut-chart')
      var centerLabel = root.getAttribute('data-center-label') || metric
      var donut = buildDonut(stats, metric, centerLabel)
      var chartWrap = document.createElement('div')
      chartWrap.className = 'shrink-0 text-text'
      chartWrap.appendChild(donut.svg)
      root.appendChild(chartWrap)
      root.appendChild(buildLegend(stats, metric, donut.total))
    })
  }

  renderCharts()
})()
