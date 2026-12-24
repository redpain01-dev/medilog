// Anti-A 3D Haptics · ESM adapter
export function createWebSounds(urls = {}, onError = () => {}) {
  const clips = new Map()
  const Context = window.AudioContext || window.webkitAudioContext
  let ctx = null
  let closed = false
  // Browsers commonly block fetch(file://...). Use media elements for local files.
  const local = window.location.protocol === 'file:' && !urls.pick?.startsWith('data:')
  if (!local && Context && typeof window.fetch === 'function') {
    try { ctx = new Context({ latencyHint: 'interactive' }) } catch {}
  }
  function media(clip) {
    if (!clip.audio) {
      clip.audio = new Audio()
      clip.audio.preload = 'auto'
      clip.audio.src = clip.url
    }
    return clip.audio
  }
  for (const key of ['pick', 'tick', 'drop', 'done', 'chime']) {
    const clip = { url: urls[key] || './sounds/' + key + '.wav' }
    clips.set(key, clip)
    // Prime the embedded offline demo even while the context awaits a gesture.
    if (!ctx || clip.url.startsWith('data:')) {
      try { media(clip) } catch {}
    }
    if (ctx) {
      fetch(clip.url)
        .then(r => { if (!r.ok) throw Error('Unavailable clip'); return r.arrayBuffer() })
        .then(bytes => ctx.decodeAudioData(bytes))
        .then(buffer => { if (!closed) clip.buffer = buffer })
        .catch(() => {}) // Fall back to media on demand.
    }
  }
  // Call during the user's pointer/keyboard gesture, before the first drag threshold.
  function arm() {
    if (closed || !ctx || ctx.state === 'running') return
    try { ctx.resume().catch(() => {}) } catch {}
  }
  function stop(clip) {
    try { clip.node?.stop() } catch {}
    try { clip.audio?.pause() } catch {}
    clip.node = null
  }
  function play(key) {
    const clip = clips.get(key)
    if (closed || !clip) return
    arm()
    stop(clip)
    if (ctx?.state === 'running' && clip.buffer) {
      try {
        const node = ctx.createBufferSource()
        node.buffer = clip.buffer
        node.connect(ctx.destination)
        node.onended = () => {
          node.disconnect()
          if (clip.node === node) clip.node = null
        }
        clip.node = node
        node.start()
        return
      } catch {}
    }
    try {
      const audio = media(clip)
      if (audio.currentTime > 0) audio.currentTime = 0
      return Promise.resolve(audio.play()).catch(error => {
        if (!closed && error.name !== 'AbortError') onError(error)
      })
    } catch (error) { onError(error) }
  }
  function silence() { clips.forEach(stop) }
  function dispose() {
    if (closed) return
    closed = true
    silence()
    clips.forEach(clip => { clip.audio?.removeAttribute('src') })
    clips.clear()
    try { ctx?.close().catch(() => {}) } catch {}
  }
  return { arm, play, silence, dispose }
}
