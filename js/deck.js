import Reveal from 'reveal.js'
import Notes from 'reveal.js/plugin/notes/notes.esm.js'
import 'reveal.js/dist/reset.css'
import 'reveal.js/dist/reveal.css'
import '@fontsource/space-grotesk/400.css'
import '@fontsource/space-grotesk/500.css'
import '@fontsource/space-grotesk/700.css'
import '@fontsource/cairo/400.css'
import '@fontsource/cairo/600.css'
import '@fontsource/cairo/800.css'
import '../css/qafila-theme.css'
import { initFx } from './qafila-fx.js'
import { initPipeline } from './pipeline.js'

const deck = new Reveal({
  width: 1920,
  height: 1080,
  margin: 0.02,
  center: false,
  hash: true,
  controls: true,
  progress: true,
  slideNumber: 'c/t',
  transition: 'slide',
  backgroundTransition: 'fade',
  autoAnimateDuration: 0.9,
  autoAnimateEasing: 'cubic-bezier(.22,1,.36,1)',
  autoPlayMedia: true,
  plugins: [Notes],
})

window.deck = deck
deck.initialize().then(() => {
  initPipeline()
  initFx(deck)
})
