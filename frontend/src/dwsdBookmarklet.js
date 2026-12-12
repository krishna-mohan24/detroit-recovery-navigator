// Builds the "Fill the DWSD form for me" bookmarklet (SPEC.md § Autofill and handoff).
// It runs in the resident's own browser on the public DWSD form, fills inputs by visible label,
// and never clicks Submit or uploads files.

// shortcut: labels on the live DWSD form are unconfirmed; replace these with tasks/dwsd-fields.md once Person 2 records them
export const DWSD_LABELS = {
  sr_number: ['service request'],
  discovered_at: ['date and time', 'date of', 'when did'],
  address: ['property address', 'address of', 'cross street', 'location of'],
  household_names: ['names of', 'occupants', 'everyone living'],
  description: ['describe', 'description', 'what happened'],
  damaged_items: ['damaged item', 'damaged property', 'estimated value'],
}

// Serialized with toString(), so it must stay self-contained: no imports, no outer variables.
function fill(fields) {
  const norm = s => (s || '').toLowerCase().replace(/\s+/g, ' ').trim()
  const controls = [...document.querySelectorAll('input, textarea')].filter(
    el => !['hidden', 'file', 'submit', 'button', 'checkbox', 'radio', 'image', 'reset'].includes(el.type) && !el.disabled,
  )
  const labelOf = el => {
    const forLabel = el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)
    const wrap = el.closest('label')
    const by = (el.getAttribute('aria-labelledby') || '').split(' ').map(id => document.getElementById(id)?.textContent).join(' ')
    return norm([forLabel?.textContent, wrap?.textContent, by, el.getAttribute('aria-label'), el.placeholder, el.name].join(' '))
  }
  const used = new Set()
  const missed = []
  let filled = 0
  for (const f of fields) {
    const el = controls.find(c => !used.has(c) && f.match.some(m => labelOf(c).includes(m)))
    if (!el) {
      missed.push(f.label)
      continue
    }
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, f.value) // native setter so framework-driven forms notice
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
    el.style.outline = '3px solid #0f766e'
    used.add(el)
    filled++
  }

  document.getElementById('drn-autofill')?.remove()
  const box = document.createElement('div')
  box.id = 'drn-autofill'
  box.setAttribute('role', 'status')
  box.style.cssText = 'position:fixed;z-index:2147483647;right:16px;bottom:16px;max-width:360px;background:#fff;color:#1c1917;border:2px solid #0f766e;border-radius:14px;padding:14px 16px;font:14px/1.45 system-ui,sans-serif;box-shadow:0 12px 32px rgba(0,0,0,.2)'
  const line = (text, css) => {
    const p = document.createElement('p')
    p.textContent = text
    p.style.cssText = `margin:0 0 6px;${css || ''}`
    box.append(p)
  }
  if (!controls.length) {
    line('Detroit Recovery Navigator', 'font-weight:700')
    line('No form fields found on this page. Open the claim form itself, or use the copy buttons in the app.')
  } else {
    line(`Filled ${filled} of ${fields.length} fields`, 'font-weight:700;font-size:15px')
    if (missed.length) line(`Fill these yourself: ${missed.join(', ')}.`)
    line('Check every field and add your photos. Then press Submit yourself.', 'color:#0f766e;font-weight:600')
  }
  const close = document.createElement('button')
  close.textContent = 'Close'
  close.style.cssText = 'margin-top:4px;padding:6px 12px;border:1px solid #d6d3d1;border-radius:8px;background:#fff;cursor:pointer;font:inherit'
  close.onclick = () => box.remove()
  box.append(close)
  document.body.append(box)
}

export function buildBookmarklet(dwsdFields = []) {
  const norm = s => s.toLowerCase().replace(/\s+/g, ' ').trim()
  const data = dwsdFields
    .filter(f => f.value && DWSD_LABELS[f.key])
    .map(f => ({ label: f.label, value: String(f.value), match: [norm(f.label), ...DWSD_LABELS[f.key]] }))
  return { href: `javascript:${encodeURIComponent(`(${fill})(${JSON.stringify(data)})`)}`, count: data.length }
}
