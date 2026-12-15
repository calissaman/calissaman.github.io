// Use the site's controls directly so keyboard, menu and pointer share one action.
(() => {
  const one = s => document.querySelector(s)
  const room = one('#living-room')?.shadowRoot
  const roots = () => [document, room, one('#menu')?.shadowRoot].filter(Boolean)
  const find = s => roots().map(root => root.querySelector(s)).find(Boolean)
  const host = document.createElement('div')
  document.body.append(host)
  const ui = host.attachShadow({mode:'open'})
  ui.innerHTML = `
    <style>
      :host{all:initial;--ink:#103844;--paper:#fffaf0;--edge:#dac7ac}
      #bar,dialog{font:15px/1.4 system-ui;color:var(--ink);background:var(--paper);border:1px solid var(--edge);box-shadow:0 5px 24px #00192238}
      #bar{position:fixed;bottom:max(10px,env(safe-area-inset-bottom));right:12px;z-index:9999;border-radius:18px;max-width:calc(100vw - 26px);overflow:hidden}
      button,input{font:inherit;color:inherit;cursor:pointer;background:none;border:0;min-height:42px;padding:7px 13px}
      button:hover{background:#e6efe9}
      button:focus-visible,input:focus-visible{outline:3px solid #bd5424;outline-offset:-3px}
      #open{font-weight:650;font-size:14px}
      #quick:not(:empty){display:flex;overflow:auto;border-bottom:1px solid var(--edge)}
      #quick button{flex:1;white-space:nowrap;font-size:13px}
      #feedback:not(:empty){display:flex;align-items:center;max-width:min(340px,90vw);padding-left:12px;border-bottom:1px solid var(--edge);font-size:13px;overflow-wrap:anywhere}
      #feedback span{flex:1;max-height:16vh;overflow:auto}
      dialog{box-sizing:border-box;padding:16px;width:min(540px,94vw);border-radius:18px;height:min(580px,88dvh)}
      dialog[open]{display:flex;flex-direction:column;gap:8px}
      dialog::backdrop{background:#00141dc4}
      header{display:flex;justify-content:space-between;align-items:center}
      strong{font:24px Georgia,serif}
      input{width:100%;box-sizing:border-box;border:1px solid #668189;border-radius:8px;font-size:16px;cursor:text}
      #results{overflow:auto;overscroll-behavior:contain;scrollbar-gutter:stable}
      #results button{text-align:left;width:100%;border-radius:8px;display:grid;gap:2px;overflow-wrap:anywhere}
      small{font-size:12px;letter-spacing:.02em}
      #results button[data-active]{background:var(--ink);color:white;box-shadow:inset 5px 0 #f49b65}
      #mode{text-align:left;border-top:1px solid var(--edge);font-size:14px}
      [aria-pressed=true]{font-weight:bold;text-decoration:underline;text-underline-offset:4px}
      @media(max-width:420px){#quick button{padding:6px} dialog{padding:10px}}
    </style>
    <div id="bar"><div id="feedback" role="status"></div><div id="quick"></div><button id="open" aria-haspopup="dialog" aria-controls="actions" aria-expanded="false" aria-keyshortcuts="Meta+k Control+k">Actions · ⌘K</button></div>
    <dialog id="actions" aria-labelledby="heading">
      <header><strong id="heading">Actions</strong><button id="close" aria-label="Close actions">Close</button></header>
      <input autofocus aria-label="Search actions" autocomplete="off" placeholder="Search actions">
      <small id="count" role="status"></small>
      <div id="results" role="group" aria-label="Matching actions"></div>
      <button id="mode" aria-pressed="false">Show action labels</button>
    </dialog>`
  const get = s => ui.querySelector(s)
  const dialog = get('dialog'), input = get('input'), results = get('#results')
  const trigger = get('#open'), mode = get('#mode'), quick = get('#quick')
  if (!/Mac|iPhone|iPad/.test(navigator.platform)) trigger.textContent = 'Actions · Ctrl K'
  const clean = s => s?.replace(/\s+/g,' ').trim() || ''
  const name = el => clean(el.getAttribute('aria-label') || el.title || clean(el.textContent) || el.querySelector('img')?.alt)
  function button(parent, text, run) {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = text
    b.onclick = run
    parent.append(b)
    return b
  }
  function report(text) {
    const box = get('#feedback')
    box.replaceChildren()
    if (!text) return
    const message = document.createElement('span')
    message.textContent = text
    box.append(message)
    button(box,'Dismiss',()=>{report('');trigger.focus({preventScroll:true})})
  }
  function commands() {
    const list = [], seen = new Set()
    function add(el, label, area, words='', prepare) {
      if (!el || el.disabled || el.closest('dialog:not([open]),[inert]') || (!prepare && el.closest('[hidden]'))) return
      const key = el.href || area + label
      if (!label || seen.has(key)) return
      seen.add(key)
      list.push({el,label,area,words,prepare})
    }
    const openTime = () => {
      const toggle = find('.clock-toggle,#hours')
      if (toggle?.getAttribute('aria-expanded')==='false') toggle.click()
    }
    const music = () => { one('.music-menu').open = true }
    if(room) {
      add(room.querySelector('#notebook'),'Open guestbook','Dining room','ask question next guest write private note')
      add(room.querySelector('.add-date'),'Add next episode to calendar','Dining room','schedule reminder')
    }
    add(one('#query'),'Search transcript','Episode','find words speakers')
    add(one('[name=q]'),'Search research archive','Research','find topics')
    add(one('select[name=kind]'),'Filter by type','Research')
    for (const root of roots()) {
      for (const el of root.querySelectorAll('a[href],button,summary')) {
        if(el.matches('.skip-link,[data-guestbook],#next-episode,.time-close,.music-close,.track-play:disabled') ||
           el.closest('dialog,.mobile-nav,.mobile-nav-more,.mobile-nav-links,.playlist-list,.time-panel,.music-panel,#hour-controls') ||
           el.matches('[data-seek]:not(.chapter-link)')) continue
        const card = el.closest('article')
        const area = clean(card?.querySelector('h3,h2')?.textContent) ||
          (el.matches('.chapter-link')?'Play chapter':el.closest('.shelf')?'Book notes':
          el.closest('#contact')?'Contact':el.closest('nav,header')?'Navigation':root===room?'Dining room':
          root.host?.id==='menu'?'Tasting menu':el.closest('.scene-hotspot,.scene-clock,.scene-sound')?'Shophouses':
          clean(el.closest('section')?.querySelector('h2')?.textContent) || document.title.split('—')[0])
        const label = el.matches('.book-choice')?'Read '+el.querySelector('.book-label').textContent:
          el.matches('.clock-toggle')?'Explore time of day':el.matches('.ceramic-option')?'Choose '+name(el):
          el.matches('.chapter-link')?'Play '+clean(el.textContent):name(el)
        add(el,label,area,el.matches('.theme-toggle')?'theme appearance dark light':el.matches('#sound,.ambient-toggle')?'sound audio music mute':el.matches('.view-hd')?'fullscreen zoom':el.getAttribute('href')||'')
      }
    }
    for(const el of (room||document).querySelectorAll('.time-panel button:not(.time-close), #hour-controls button')) {
      if(el.matches('[data-calendar]') || el.hidden || el.closest('.clock[hidden]')) continue
      const city = {singapore:'SG · Singapore',san_francisco:'SF · San Francisco',local:'Local time'}[el.dataset.city]
      add(el,city||name(el),'Time of day','clock lighting',openTime)
    }
    for(const el of document.querySelectorAll('.music-panel button:not(.music-close),.music-panel summary,#music-volume,#water-volume,#music-files')) {
      const label = el.matches('input')?({'music-volume':'Music volume','water-volume':'Water volume','music-files':'Choose music files'})[el.id]:name(el)
      add(el,label,el.closest('.playlist-list')?'Playlist':'Sound & music','audio',music)
    }
    return list
  }
  function close() {
    if(dialog.open) dialog.close()
    trigger.setAttribute('aria-expanded','false')
  }
  function run(item) {
    const {el,label,prepare} = item
    close()
    report('')
    prepare?.()
    for(let p=el.parentElement;p;p=p.parentElement) if(p.matches('details') && p.querySelector('summary')!==el) p.open=true
    if(!el.isConnected || el.disabled || el.closest('[hidden]')) return report(label+' is unavailable')
    if(!el.matches('a[href^="#"]')) el.scrollIntoView({block:'center',behavior:'instant'})
    el.focus({preventScroll:true})
    if(el.matches('input:not([type=file]),select')) return
    el.click()
    if(el.matches('summary')) report(label+(el.parentElement.open?' opened':' closed'))
    refresh()
  }
  let items, index
  function select(i,focus=false) {
    const rows = results.children
    if(!rows.length) return
    rows[index]?.removeAttribute('data-active')
    rows[index]?.removeAttribute('aria-current')
    index = (i+rows.length)%rows.length
    const row = rows[index]
    row.dataset.active = ''
    row.setAttribute('aria-current','true')
    if(focus) row.focus({preventScroll:true})
    row.scrollIntoView({block:'nearest',behavior:'instant'})
  }
  function render() {
    const words = input.value.toLowerCase().split(/\s+/)
    results.replaceChildren()
    for(const item of items) {
      const {label,area,words:extra,el} = item
      if(!words.every(w=>(label+' '+area+' '+extra).toLowerCase().includes(w))) continue
      const row = button(results,label,()=>run(item))
      const context = document.createElement('small')
      context.textContent = area + (el.matches('[aria-pressed=true],[aria-current=true]')?' · selected':'')
      row.append(context)
      row.onfocus = ()=>{if(!row.hasAttribute('data-active')) select([...results.children].indexOf(row))}
    }
    const n = results.childElementCount
    get('#count').textContent = n?n+(n===1?' match':' matches')+' · ↑ ↓ choose · Enter runs · Esc closes':'No matching actions. Try fewer words.'
    select(0)
  }
  function open() {
    if(roots().some(root=>root.querySelector('dialog[open]'))) return
    items = commands()
    input.value = ''
    dialog.showModal()
    trigger.setAttribute('aria-expanded','true')
    input.focus()
    render()
  }
  trigger.onclick = open
  get('#close').onclick = close
  dialog.oncancel = e=>{e.preventDefault();close()}
  input.oninput = render
  window.addEventListener('keydown', e=>{
    const shortcut = (e.metaKey||e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase()==='k'
    if(e.isComposing || (!dialog.open && (!shortcut || roots().some(r=>r.querySelector('dialog[open]'))))) return
    if(dialog.open) e.stopPropagation()
    if(shortcut || e.key==='Escape') {
      e.preventDefault()
      if(!e.repeat) dialog.open?close():open()
    } else if(['ArrowDown','ArrowUp'].includes(e.key)) {
      e.preventDefault()
      select(index+(e.key==='ArrowDown'?1:-1),ui.activeElement!==input)
    } else if(e.key==='Enter' && ui.activeElement===input) {
      e.preventDefault()
      if(!e.repeat) results.children[index]?.click()
    }
  },true)
  let labels = false
  try { labels = localStorage.getItem('action-labels')==='on' } catch {}
  // Keep hit areas fixed. Short captions sit inside the existing controls.
  const captions = roots().map(root=>{
    const style = document.createElement('style')
    style.textContent = `
      .music-controls button:not(.track-play){padding:2px}
      .music-controls .track-next::after{content:"Next"}
      .music-controls .track-previous::after{content:"Prev"}
      .music-controls .track-shuffle::after{content:"Shuffle"}
      .music-controls .track-replay::after{content:"Repeat"}
      .music-controls button::after{font:11px/1.1 system-ui}
      .hd-view .hd-tools button{position:relative}
      .hd-view [data-out]::after{content:"Out"}
      .hd-view [data-in]::after{content:"In"}
      .hd-view [data-home]::after{content:"Reset"}
      .hd-view [data-motion]::after{content:"Motion"}
      .hd-view [data-clock]::after{content:"Time"}
      .hd-view [data-quiet]::after{content:"Mute"}
      .hd-view .hd-exit::after{content:"Close"}
      .hd-view .hd-tools button::after,.hd-view .hd-exit::after{
        position:absolute;top:100%;left:50%;transform:translateX(-50%);padding:3px 4px;
        background:#103844;color:white;font:11px/1.15 system-ui;border-radius:4px;pointer-events:none}
      .turn .perma{font-size:0}
      .turn .perma::after{content:"Link";font:14px system-ui}
    `
    const parent = root.head || root
    parent.append(style)
    return style
  })
  function refresh() {
    for(const style of captions) style.disabled = !labels
    mode.setAttribute('aria-pressed',String(labels))
    mode.textContent = 'Show action labels · '+(labels?'On':'Off')
    quick.replaceChildren()
    if(!labels) return
    const targets = room?['#still','#sound','#hours','#notebook']:
      one('.theme-toggle')?['.theme-toggle','.ambient-toggle','.clock-toggle','.music-menu > summary']:
      ['#query','[data-copy=Markdown]','[data-copy=BibTeX]','[name=q]']
    for(const s of targets) {
      const el = find(s)
      if(!el || el.closest('[hidden]')) continue
      const label = ({'#hours':'Clock','#notebook':'Guestbook','.clock-toggle':'Clock','.music-menu > summary':'Music','#query':'Transcript','[name=q]':'Search'})[s] ||
        name(el).replace('Switch to light mode','Light mode').replace('Switch to dark mode','Dark mode').replace(' jazz piano',' piano')
      const shortcut = button(quick,label,()=>run({el,label}))
      if(el.hasAttribute('aria-pressed')) shortcut.setAttribute('aria-pressed',el.getAttribute('aria-pressed'))
    }
  }
  mode.onclick = ()=>{
    labels = !labels
    try { localStorage.setItem('action-labels',labels?'on':'off') } catch {}
    refresh()
    close()
    report('Action labels '+(labels?'on':'off'))
  }
  refresh()
  let interacted = false
  for(const event of ['click','keydown','input']) window.addEventListener(event,()=>{ interacted=true },{capture:true,once:true})
  const observer = new MutationObserver(refresh)
  for(const root of roots()) {
    for(const [selector,title] of [['#clear','Clear transcript search'],['form button[type=reset]',room?'Clear guestbook note':'Clear research filters'],['.time-close','Close time of day'],['#book-copy','Copy note from guestbook']]) {
      root.querySelector(selector)?.setAttribute('aria-label',title)
    }
    for(const link of root.querySelectorAll('.episode-card .episode-actions a,.episode-card .episode-resources a,.stamp')) {
      const who = link.closest('article').querySelector('h3,strong')?.textContent
      if(who) link.setAttribute('aria-label', (link.matches('.stamp')?'Play from ':'')+clean(link.textContent)+' · '+clean(who))
    }
    for(const el of root.querySelectorAll('.theme-toggle,.ambient-toggle,#still,#sound,#hours,#notebook,.clock-toggle,[data-copy],#filter'))
      observer.observe(el,{attributes:true,attributeFilter:['aria-label','aria-pressed','hidden','aria-expanded']})
    for(const el of root.querySelectorAll('#room-status,#music-status,.scene-status,.ceramic-status,.track-name,#cite output'))
      new MutationObserver(()=>{if(interacted && clean(el.textContent)) report(clean(el.textContent))}).observe(el,{childList:true,characterData:true,subtree:true})
    root.addEventListener('click',e=>{
      const el = e.target.closest?.('button')
      if(!el || el.closest('dialog')) return
      if(el.matches('.theme-toggle') && document.documentElement.dataset.theme) report(document.documentElement.dataset.theme==='light'?'Light mode':'Dark mode')
      else if(el.matches('.book-choice[aria-pressed=true]')) report('Reading notes · '+clean(one('#review-title').textContent))
      else if(el.matches('#wick')) report(name(el).startsWith('Relight')?'Candle extinguished':'Candle lit')
      else if(el.matches('#cloche')) report(el.getAttribute('aria-pressed')==='true'?'Cloche lifted':'Cloche lowered')
      else if(el.id==='still') report(el.getAttribute('aria-pressed')==='true'?'Motion paused':'Motion resumed')
      else if(el.matches('.ambient-toggle,.track-shuffle,.track-replay,#bounce'))
        report((el.matches('.ambient-toggle')?'Water sound':name(el))+' · '+(el.getAttribute('aria-pressed')==='true'?'On':'Off'))
    })
  }
  const sound = find('#sound')
  if(sound) new MutationObserver(()=>report(sound.getAttribute('aria-pressed')==='true'?'Piano playing':'Piano paused')).observe(sound,{attributes:true,attributeFilter:['aria-pressed']})
})()
