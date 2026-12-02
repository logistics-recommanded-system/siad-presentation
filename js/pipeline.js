// Pipeline-centric deck helpers: per-slide stage rail + interactive aggregation switcher.
const LABELS = {
  en: ['① Weights', '② Search', '③ Gates', '④ Utilities', '⑤ Aggregate', '⑥ Top-K', '⑦ Explain'],
  fr: ['① Poids', '② Recherche', '③ Filtres', '④ Utilités', '⑤ Agrégation', '⑥ Top-K', '⑦ Explication'],
}

// Inject a static rail into every slide that declares data-stage="1".."7".
// Built once at init so it scales with the slide and also appears in print/PDF.
function injectRails() {
  const lang = document.documentElement.lang?.slice(0, 2) === 'fr' ? 'fr' : 'en'
  const labels = LABELS[lang]
  document.querySelectorAll('.reveal .slides section[data-stage]').forEach((slide) => {
    // A stack wrapper may carry data-stage for its children; only real slides get a rail.
    if (slide.querySelector(':scope > section')) return
    const stage = Number(slide.dataset.stage)
    const rail = document.createElement('div')
    rail.className = 'pipeline-rail'
    rail.setAttribute('aria-label', `Pipeline stage ${stage} of 7`)
    labels.forEach((text, i) => {
      const item = document.createElement('span')
      item.textContent = text
      if (i + 1 < stage) item.classList.add('is-done')
      if (i + 1 === stage) item.classList.add('is-current')
      rail.appendChild(item)
    })
    slide.appendChild(rail)
  })
}

// Rows carry precomputed engine scores as data-wsm / data-wpm / data-topsis / data-hybrid.
function initSwitcher(root) {
  const list = root.querySelector('.ms-list')
  const buttons = [...root.querySelectorAll('.ms-buttons button')]
  const note = root.querySelector('.ms-note')
  const reduce = document.documentElement.classList.contains('reduce-motion')
  const fr = document.documentElement.lang?.startsWith('fr')
  const fmt = (v) => (fr ? v.toFixed(2).replace('.', ',') : v.toFixed(2))

  const apply = (method, animate) => {
    const rows = [...list.children]
    const before = new Map(rows.map((r) => [r, r.getBoundingClientRect().top]))
    const key = method.toLowerCase()
    rows.sort((a, b) => Number(b.dataset[key]) - Number(a.dataset[key]))
    rows.forEach((row, i) => {
      list.appendChild(row)
      const score = Number(row.dataset[key])
      row.querySelector('.ms-rank').textContent = `#${i + 1}`
      row.querySelector('.ms-score').textContent = fmt(score)
      row.querySelector('.ms-bar i').style.width = `${Math.max(score, 0.5)}%`
    })
    buttons.forEach((b) => b.classList.toggle('on', b.dataset.m === method))
    if (note) note.textContent = root.dataset[`note${method[0]}${method.slice(1).toLowerCase()}`] ?? ''

    if (!animate || reduce) return
    // FLIP: invert each row to its old position, then let the CSS transition play it back.
    rows.forEach((row) => {
      const delta = before.get(row) - row.getBoundingClientRect().top
      if (!delta) return
      row.style.transition = 'none'
      row.style.transform = `translateY(${delta / (window.deck?.getScale?.() || 1)}px)`
    })
    requestAnimationFrame(() => requestAnimationFrame(() => {
      rows.forEach((row) => { row.style.transition = ''; row.style.transform = '' })
    }))
  }

  buttons.forEach((b) => b.addEventListener('click', () => {
    apply(b.dataset.m, true)
    b.blur() // keep Space/arrow keys driving Reveal, not the button
  }))
  apply(root.dataset.default || 'HYBRID', false)
}

export function initPipeline() {
  injectRails()
  document.querySelectorAll('.method-switcher').forEach(initSwitcher)
}
