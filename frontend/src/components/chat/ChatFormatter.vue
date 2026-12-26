<template>
  <JsonTreeView v-if="parsedJson" :data="parsedJson" />
  <div v-else-if="parsedHtml" style="overflow-x: hidden; max-width: 100%; word-break: break-word; overflow-wrap: break-word;"><div v-html="parsedHtml" style="white-space: pre-wrap; word-break: break-word; overflow-wrap: break-word; max-width: 100%;"></div></div>
  <div v-else style="white-space: pre-wrap; overflow-wrap: break-word; word-break: break-word; max-width: 100%; overflow: hidden;">{{ text }}</div>
</template>

<script>
import JsonTreeView from '../utils/JsonTreeView.vue'

function escapeHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function processInline(text) {
  let result = text

  result = result.replace(/`([^`]+)`/g, '<code>$1</code>')

  result = result.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  result = result.replace(/__(.+?)__/g, '<strong>$1</strong>')

  result = result.replace(/\*(.+?)\*/g, '<em>$1</em>')
  result = result.replace(/(^|\s)_([^_]+)_(\s|$)/g, '$1<em>$2</em>$3')

  result = result.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (match, alt, src) => {
    if (/^\s*(javascript|data|vbscript):/i.test(src)) return match
    return `<img src="${src}" alt="${alt}" style="max-width:100%;height:auto;border-radius:4px;margin:4px 0;display:block;">`
  })

  result = result.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, text, href) => {
    if (/^\s*(javascript|data|vbscript):/i.test(href)) return text
    return `<a href="${href}" target="_blank" rel="noopener noreferrer">${text}</a>`
  })

  return result
}

function stripAnsi(str) {
  return str
    .replace(/\x1b\[[0-9;<=>?!]*[ -/]*[a-zA-Z~]/g, '')
    .replace(/\x1b\].*?(?:\x07|\x1b\\)/g, '')
    .replace(/\x1b_G[^\x1b]*\x1b\\/g, '')
    .replace(/\x1b[PX^_].*?\x1b\\/g, '')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')
}

// Caché LRU simple por contenido: durante el streaming, cada chunk muta el
// mensaje activo y dispara re-renders de la ventana visible. Memoizar parseMarkdown
// evita re-ejecutar el parsing regex pesado para los mensajes visibles cuyo
// contenido no cambió. Se acota el tamaño para no crecer sin límite.
const MARKDOWN_CACHE_LIMIT = 200
const markdownCache = new Map()

function parseMarkdownCached(text) {
  const cached = markdownCache.get(text)
  if (cached !== undefined) return cached
  const html = parseMarkdown(text)
  if (markdownCache.size >= MARKDOWN_CACHE_LIMIT) {
    const oldestKey = markdownCache.keys().next().value
    markdownCache.delete(oldestKey)
  }
  markdownCache.set(text, html)
  return html
}

function parseMarkdown(text) {
  if (!text) return ''

  let html = escapeHtml(stripAnsi(text))

  const codeBlocks = []
  html = html.replace(/```(\w*)\n?([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length
    codeBlocks.push({ lang, code: code.trim() })
    return `%%CB${idx}%%`
  })

  const lines = html.split('\n')
  const out = []
  let inP = false

  function closeP() {
    if (inP) { out.push('</p>'); inP = false }
  }

  function flush() {
    closeP()
    const r = out.join('')
    out.length = 0
    return r
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const t = line.trim()

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(t)) {
      closeP()
      out.push('<hr>')
      continue
    }

    if (t.startsWith('|') && t.endsWith('|')) {
      const tableLines = [t]
      while (i + 1 < lines.length) {
        const n = lines[i + 1].trim()
        if (!n.startsWith('|')) break
        tableLines.push(n)
        i++
      }
      if (tableLines.length >= 2 && /^\|[-:| ]+\|?$/.test(tableLines[1].trim())) {
        closeP()

        function splitRow(row) {
          const parts = row.split('|')
          if (parts.length > 0 && parts[0].trim() === '') parts.shift()
          if (parts.length > 0 && parts[parts.length - 1].trim() === '') parts.pop()
          return parts.map(p => p.trim())
        }

        const headerCells = splitRow(tableLines[0])
        const alignments = splitRow(tableLines[1]).map(a => {
          if (a.startsWith(':') && a.endsWith(':')) return ' style="text-align:center"'
          if (a.endsWith(':')) return ' style="text-align:right"'
          return ''
        })
        // El contenedor da scroll horizontal propio a las tablas anchas (estilos en app.css).
        let tableHtml = '<div class="md-table-wrap"><table class="table table-dark table-bordered table-sm mb-2" style="border: 1px solid #555; color: #e0e0e0;"><thead><tr>'
        headerCells.forEach((cell, idx) => {
          tableHtml += `<th${alignments[idx] || ''}>${processInline(cell)}</th>`
        })
        tableHtml += '</tr></thead><tbody>'
        for (let r = 2; r < tableLines.length; r++) {
          const cells = splitRow(tableLines[r])
          tableHtml += '<tr>'
          cells.forEach((cell, idx) => {
            tableHtml += `<td${alignments[idx] || ''}>${processInline(cell)}</td>`
          })
          tableHtml += '</tr>'
        }
        tableHtml += '</tbody></table></div>'
        out.push(tableHtml)
        continue
      }
    }

    const hMatch = t.match(/^(#{1,6})\s+(.+)$/)
    if (hMatch) {
      closeP()
      out.push(`<h${hMatch[1].length}>${processInline(hMatch[2])}</h${hMatch[1].length}>`)
      continue
    }

    if (t.startsWith('> ')) {
      closeP()
      out.push(`<blockquote><p>${processInline(t.slice(2))}</p></blockquote>`)
      continue
    }

    const ulMatch = t.match(/^[-*+]\s+(.+)$/)
    if (ulMatch) {
      closeP()
      const items = [processInline(ulMatch[1])]
      while (i + 1 < lines.length) {
        const n = lines[i + 1].trim()
        const m = n.match(/^[-*+]\s+(.+)$/)
        if (!m) break
        items.push(processInline(m[1]))
        i++
      }
      out.push('<ul>' + items.map((x) => `<li>${x}</li>`).join('') + '</ul>')
      continue
    }

    const olMatch = t.match(/^\d+\.\s+(.+)$/)
    if (olMatch) {
      closeP()
      const items = [processInline(olMatch[1])]
      while (i + 1 < lines.length) {
        const n = lines[i + 1].trim()
        const m = n.match(/^\d+\.\s+(.+)$/)
        if (!m) break
        items.push(processInline(m[1]))
        i++
      }
      out.push('<ol>' + items.map((x) => `<li>${x}</li>`).join('') + '</ol>')
      continue
    }

    if (t === '') {
      closeP()
      continue
    }

    if (!inP) { out.push('<p>'); inP = true }
    else { out.push('<br>') }
    out.push(processInline(line))
  }

  closeP()
  const result = flush()

  const final = result.replace(/%%CB(\d+)%%/g, (_, idx) => {
    const b = codeBlocks[parseInt(idx)]
    const lang = b.lang ? ` class="language-${b.lang}"` : ''
    // b.code sale de `html`, que ya pasó por escapeHtml al inicio: no escapar otra vez
    // (se verían las entidades) ni quitar aquel primer escape (permitiría inyectar HTML).
    return `<pre${lang}><code>${b.code}</code></pre>`
  })

  const hasMarkdown = /<(h[1-6]|strong|em|code|pre|ul|ol|li|blockquote|hr|a|table|th|td|tr|thead|tbody)\b/.test(final)
  return hasMarkdown ? final : ''
}

export default {
  components: { JsonTreeView },
  props: {
    text: { type: String, default: '' },
  },
  computed: {
    parsedJson() {
      try {
        const trimmed = this.text.trim()
        if (!trimmed) return null
        const parsed = JSON.parse(trimmed)
        if (parsed !== null && typeof parsed === 'object') return parsed
        return null
      } catch {
        return null
      }
    },
    parsedHtml() {
      if (this.parsedJson) return ''
      try {
        return parseMarkdownCached(this.text)
      } catch (e) {
        console.log('ChatFormatter: markdown parse error, falling back to plain text', e)
        return ''
      }
    },
  },
}
</script>
