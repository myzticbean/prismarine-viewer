// The menu a bot has open and the chat it reads, as plain HTML over the 3D view.
const SHOW_MS = 3000 // bots click faster than you can read, so every menu stays at least this long
const MAX_WAITING = 3 // older ones are skipped, or the menus fall minutes behind the 3D view
const CHAT_LINES = 10
const CHAT_MS = 15000

const CSS = `
@font-face { font-family: Minecraft; src: url(minecraft.ttf); }
#menu { position: fixed; left: max(25%, 268px); top: 50%; width: 176px; transform: translate(-50%, -50%) scale(3);
  font: 8px/9px Minecraft, sans-serif; image-rendering: pixelated; }
@media (max-height: 680px) { #menu { transform: translate(-50%, -50%) scale(2); } }
#menu .part { background-repeat: no-repeat; }
#menu .title { position: absolute; left: 8px; top: 6px; color: #404040; white-space: nowrap; }
#menu .slot { position: absolute; width: 16px; height: 16px; }
#menu .slot:hover { background: #ffffff80; z-index: 1; }
#menu .slot canvas { position: absolute; left: 0; top: 0; z-index: -1; width: 16px; height: 16px; }
#menu .slot { isolation: isolate; }
#menu .slot .noicon { font: 4px/4px Minecraft, sans-serif; overflow: hidden; height: 16px; color: #fff; background: #555; }
#menu .slot b { position: absolute; right: 0; bottom: -1px; font-weight: normal; color: #fff; text-shadow: 1px 1px #3f3f3f; }
#menu .tip { display: none; position: absolute; left: 18px; top: 0; padding: 3px; white-space: nowrap; color: #fff;
  background: #100010f0; border: 1px solid #5000ff80; pointer-events: none; }
#menu .tip div { min-height: 9px; }
#menu .slot:hover .tip { display: block; }
#lore { position: fixed; left: calc(max(25%, 268px) + 268px); right: 4px; top: 4px; bottom: 4px; display: flex;
  flex-flow: column wrap; align-content: flex-start; gap: 4px; font: 12px/15px Minecraft, sans-serif; pointer-events: none; }
#lore > div { max-width: 260px; box-sizing: border-box; padding: 4px 8px; color: #fff; background: #100010e0; border: 2px solid #5000ff80; }
#lore .line { min-height: 8px; overflow-wrap: anywhere; }
#chat { position: fixed; left: 4px; bottom: 4px; max-width: 60%; font: 16px/20px Minecraft, sans-serif; text-shadow: 2px 2px #3f3f3f; color: #fff;
  pointer-events: none; }
#chat div { background: #0008; padding: 1px 6px; white-space: pre-wrap; }
`

const { colorRuns } = require('../viewer/lib/legacyText')

module.exports = (socket) => {
  const add = (parent, tag, props = {}) => parent.appendChild(Object.assign(document.createElement(tag), props))
  const write = (parent, line, color) => {
    for (const run of colorRuns(line, color)) add(parent, 'span', { textContent: run.text }).style.color = run.color
  }
  add(document.head, 'style', { textContent: CSS })
  const chat = add(document.body, 'div', { id: 'chat' })

  let assets = ''
  let textures = {}
  socket.on('version', async (version) => {
    assets = `textures/${require('../viewer/lib/version').getVersion(version)}`
    const entries = await (await fetch(`${assets}/items_textures.json`)).json()
    textures = Object.fromEntries(entries.map(({ name, texture }) => [name, texture]))
  })

  socket.on('chat', (text) => {
    const line = add(chat, 'div')
    write(line, text, '#ffffff')
    while (chat.children.length > CHAT_LINES) chat.firstChild.remove()
    setTimeout(() => line.remove(), CHAT_MS)
  })

  const icons = {}
  // skin: the hash of a player head's texture, see the /texture route
  function icon (name, skin) {
    if (name === 'player_head') {
      const src = skin ? `texture/${skin}` : `${assets}/entity/player/wide/steve.png`
      return icons[src] ??= Object.assign(new window.Image(), { src, isSkin: true })
    }
    const texture = (textures[name] || '').replace(/^minecraft:/, '').replace(/^block\//, 'blocks/')
    if (!icons[name] && /^(items|blocks)\//.test(texture)) icons[name] = Object.assign(new window.Image(), { src: `${assets}/${texture}.png` })
    return icons[name]
  }

  const waiting = []
  let menu = null
  let lore = null
  let shown = ''
  let busy = false
  socket.on('window', (window) => {
    for (const { name, skin } of window?.slots ?? []) icon(name, skin) // now: the server may be gone when it's this menu's turn
    waiting.push(window)
    if (waiting.length > MAX_WAITING) waiting.shift()
    if (!busy) next()
  })

  function next () {
    // Leave a menu alone while your mouse is on it, so you can read a tooltip.
    if (menu && menu.matches(':hover')) {
      busy = true
      return setTimeout(next, 200)
    }
    busy = waiting.length > 0
    if (!busy) return
    const window = waiting.shift()
    if (!window && waiting.length) return next() // another menu follows, no need to blink
    if (JSON.stringify(window) === shown) return next() // the same menu again
    shown = JSON.stringify(window)
    if (menu) {
      menu.remove()
      lore.remove()
    }
    menu = window && draw(window)
    lore = window && drawLore(window)
    if (menu) setTimeout(next, SHOW_MS)
    else next()
  }

  // Name and lore of every item in the menu that has lore, as many as fit. Hover over a slot for the others.
  function drawLore ({ slots, size }) {
    const panel = add(document.body, 'div', { id: 'lore' })
    const items = slots.filter(({ slot, tip }) => slot < size && tip.length > 1)
    items.every(({ tip }, i) => {
      const card = add(panel, 'div')
      for (const line of tip) write(add(card, 'div', { className: 'line' }), line, '#ffffff')
      if (i === 0 || card.offsetLeft + card.offsetWidth <= panel.clientWidth) return true
      card.remove()
      panel.lastChild.replaceChildren()
      write(panel.lastChild, `+${items.length - i + 1} more, hover over a slot to see them`, '#aaaaaa')
      return false
    })
    return panel
  }

  // Vanilla's chest menu: 17 pixels of title, 18 per row, then 96 with the player's own inventory.
  function draw ({ title, slots, size }) {
    const rows = size / 9
    const root = add(document.body, 'div', { id: 'menu' })
    const background = `url(${assets}/gui/container/generic_54.png)`
    const top = add(root, 'div', { className: 'part' })
    Object.assign(top.style, { backgroundImage: background, height: `${17 + rows * 18}px` })
    const bottom = add(root, 'div', { className: 'part' })
    Object.assign(bottom.style, { backgroundImage: background, height: '96px', backgroundPosition: '0 -126px' })
    write(add(root, 'div', { className: 'title' }), title, '#404040')
    for (const { slot, name, skin, count, tip } of slots) {
      const row = Math.floor(slot / 9)
      const y = 18 + row * 18 + (row >= rows ? 13 : 0) + (row >= rows + 3 ? 4 : 0)
      const box = add(root, 'div', { className: 'slot' })
      Object.assign(box.style, { left: `${8 + slot % 9 * 18}px`, top: `${y}px` })
      const image = icon(name, skin)
      const nameOnly = () => add(box, 'div', { className: 'noicon', textContent: name.replace(/_/g, ' ') })
      const paint = () => {
        // painted, because an <img> would ask the server again; an animated texture is a strip, so take the first square
        const size = image.isSkin ? 8 : image.naturalWidth
        const ctx = add(box, 'canvas', { width: size, height: size }).getContext('2d')
        if (!image.isSkin) return ctx.drawImage(image, 0, 0)
        for (const x of [8, 40]) ctx.drawImage(image, x, 8, 8, 8, 0, 0, 8, 8) // the face, then the hat over it
      }
      if (!image || (image.complete && !image.naturalWidth)) nameOnly()
      else if (image.complete) paint()
      else {
        image.addEventListener('load', paint)
        image.addEventListener('error', nameOnly)
      }
      if (count > 1) add(box, 'b', { textContent: count })
      const tooltip = add(box, 'div', { className: 'tip' })
      for (const line of tip) write(add(tooltip, 'div'), line, '#ffffff')
    }
    return root
  }
}
