// Qafila SIAD deck effects: count-up KPIs, slide-aware language switch, reduced-motion handling.
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
if (reduce) document.documentElement.classList.add('reduce-motion')

const NUM = /\d+(?:\.\d+)?/g

function countUp(el) {
  const target = el.dataset.orig ?? (el.dataset.orig = el.textContent)
  const tokens = target.match(NUM) ?? []
  const decimals = tokens.map((t) => (t.split('.')[1] ?? '').length)
  const values = tokens.map(Number)
  const render = (p) => {
    let i = 0
    el.textContent = target.replace(NUM, () => {
      const v = values[i] * p
      return (+v.toFixed(decimals[i++])).toLocaleString('en-US', {
        minimumFractionDigits: decimals[i - 1],
        maximumFractionDigits: decimals[i - 1],
      })
    })
  }
  if (reduce || !tokens.length) return render(1)
  const start = performance.now()
  const dur = 1200
  const tick = (now) => {
    const p = Math.min(1, (now - start) / dur)
    render(1 - Math.pow(1 - p, 3))
    if (p < 1) requestAnimationFrame(tick)
    else el.textContent = target
  }
  render(0)
  requestAnimationFrame(tick)
}

export function initFx(deck) {
  const switchLink = document.querySelector('.lang-switch a[data-other]')

  const onSlide = () => {
    const slide = deck.getCurrentSlide()
    slide?.querySelectorAll('.count').forEach(countUp)
    if (switchLink) {
      const { h, v } = deck.getIndices()
      switchLink.href = `${switchLink.dataset.other}#/${h}${v ? '/' + v : ''}`
    }
  }

  deck.on('slidechanged', onSlide)
  deck.on('fragmentshown', (e) => e.fragment?.querySelectorAll?.('.count').forEach(countUp))
  onSlide()
}
