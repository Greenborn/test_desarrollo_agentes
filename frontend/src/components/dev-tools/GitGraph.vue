<template>
  <div ref="scroller" class="gg" @scroll.passive="onScroll">
    <div v-if="!commits.length" class="text-muted small text-center py-4">
      No hay commits para mostrar
    </div>
    <div v-else class="gg-content" :style="{ width: contentWidth + 'px', height: totalHeight + HEADER_H + 'px' }">
      <div class="gg-header" :style="{ height: HEADER_H + 'px', paddingLeft: graphWidth + 'px' }">
        <span class="gg-col-msg">Mensaje</span>
        <span class="gg-col-author">Autor</span>
        <span class="gg-col-date">Fecha</span>
      </div>

      <svg
        class="gg-lanes"
        :width="graphWidth"
        :height="totalHeight"
        :style="{ top: HEADER_H + 'px' }"
      >
        <path
          v-for="p in visiblePaths"
          :key="p.color"
          :d="p.d"
          fill="none"
          :stroke="p.color"
          :stroke-width="lineWidth"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <g v-for="n in visibleRows" :key="n.hash">
          <circle
            v-if="n.isHead"
            :cx="n.cx" :cy="n.cy" :r="dotR + 3.5"
            fill="none" stroke="#e3b341" stroke-width="2"
          />
          <circle
            :cx="n.cx" :cy="n.cy" :r="dotR"
            :fill="n.parents.length > 1 ? '#0d1117' : n.color"
            :stroke="n.color" :stroke-width="n.parents.length > 1 ? 2 : 1"
          />
        </g>
      </svg>

      <div
        v-for="n in visibleRows"
        :key="'r-' + n.hash"
        class="gg-row"
        :class="{ selected: n.hash === selectedHash, head: n.isHead }"
        :style="{ top: n.top + HEADER_H + 'px', height: rowH + 'px', lineHeight: rowH + 'px', paddingLeft: graphWidth + 'px', fontSize: fontPx + 'px' }"
        @click="$emit('select', n.hash)"
      >
        <span class="gg-msg">
          <span
            v-for="b in n.branches"
            :key="'b-' + b"
            class="gg-ref gg-ref-branch"
            :class="{ current: b === currentBranchName }"
          >{{ b }}</span>
          <span v-for="r in n.remotes" :key="'rm-' + r" class="gg-ref gg-ref-remote">{{ r }}</span>
          <span v-for="t in n.tags" :key="'t-' + t" class="gg-ref gg-ref-tag">{{ t }}</span>
          <span class="gg-subject" :title="n.message">{{ n.message }}</span>
        </span>
        <span class="gg-col-author gg-cell" :title="n.author">{{ n.author }}</span>
        <span class="gg-col-date gg-cell">{{ n.date }}</span>
      </div>
    </div>
  </div>
</template>

<script>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const COLORS = [
  '#58a6ff', '#3fb950', '#d2a8ff', '#f0883e',
  '#f778ba', '#79c0ff', '#e3b341', '#56d364',
  '#bc8cff', '#ff7b72',
]
const HEADER_H = 22
const OVERSCAN = 15

// Asigna carriles como gitk: cada carril "espera" el hash de un padre; el commit
// ocupa el carril que lo espera, su primer padre continúa en ese carril y los
// demás padres abren (o se unen a) otros carriles. El color viaja con el carril.
function computeLayout(commits) {
  const rows = []
  const slots = []
  let colorSeq = 0
  let maxLane = 0
  const newColor = () => COLORS[colorSeq++ % COLORS.length]
  const freeSlot = () => {
    const i = slots.indexOf(null)
    if (i !== -1) return i
    slots.push(null)
    return slots.length - 1
  }

  for (const c of commits) {
    const incoming = []
    slots.forEach((s, k) => { if (s && s.hash === c.hash) incoming.push(k) })

    let lane
    let color
    if (incoming.length) {
      lane = incoming[0]
      color = slots[lane].color
    } else {
      lane = freeSlot()
      color = newColor()
    }
    const inEdges = incoming.map(k => ({ lane: k, color: slots[k].color }))
    for (const k of incoming) slots[k] = null

    const through = []
    slots.forEach((s, k) => { if (s) through.push({ lane: k, color: s.color }) })

    const outEdges = []
    c.parents.forEach((p, pi) => {
      const existing = slots.findIndex(s => s && s.hash === p)
      if (existing !== -1) {
        outEdges.push({ lane: existing, color: slots[existing].color })
        return
      }
      let target
      if (pi === 0) {
        target = lane
        slots[target] = { hash: p, color }
      } else {
        target = freeSlot()
        slots[target] = { hash: p, color: newColor() }
      }
      outEdges.push({ lane: target, color: slots[target].color })
    })

    maxLane = Math.max(maxLane, lane, ...inEdges.map(e => e.lane), ...outEdges.map(e => e.lane), ...through.map(e => e.lane))
    rows.push({ ...c, lane, color, inEdges, outEdges, through })
  }
  return { rows, laneCount: maxLane + 1 }
}

export default {
  props: {
    commits: { type: Array, default: () => [] },
    zoom: { type: Number, default: 100 },
    branches: { type: Array, default: () => [] },
    selectedHash: { type: String, default: null },
  },
  emits: ['select'],
  setup(props) {
    const scroller = ref(null)
    const scrollTop = ref(0)
    const viewH = ref(600)
    let resizeObs = null

    const z = computed(() => props.zoom / 100)
    const rowH = computed(() => Math.round(24 * z.value))
    const laneW = computed(() => Math.round(16 * z.value))
    const fontPx = computed(() => Math.round(12 * z.value * 10) / 10)
    const dotR = computed(() => Math.max(3, 4 * z.value))
    const lineWidth = computed(() => Math.max(1.5, 1.6 * z.value))

    const currentBranchName = computed(() => {
      const b = props.branches.find(b => b.isCurrent)
      return b ? b.name : null
    })

    const layout = computed(() => computeLayout(props.commits))
    const graphWidth = computed(() => 12 + layout.value.laneCount * laneW.value + 8)
    const contentWidth = computed(() => graphWidth.value + 620)
    const totalHeight = computed(() => layout.value.rows.length * rowH.value)

    const range = computed(() => {
      const first = Math.max(0, Math.floor((scrollTop.value - HEADER_H) / rowH.value) - OVERSCAN)
      const last = Math.min(
        layout.value.rows.length,
        Math.ceil((scrollTop.value + viewH.value) / rowH.value) + OVERSCAN
      )
      return { first, last }
    })

    const laneX = (k) => 12 + k * laneW.value + laneW.value / 2

    const visibleRows = computed(() => {
      const { first, last } = range.value
      const out = []
      for (let i = first; i < last; i++) {
        const r = layout.value.rows[i]
        const top = i * rowH.value
        out.push({ ...r, top, cx: laneX(r.lane), cy: top + rowH.value / 2 })
      }
      return out
    })

    // Un único <path> por color para todos los segmentos visibles.
    const visiblePaths = computed(() => {
      const byColor = new Map()
      const add = (color, d) => byColor.set(color, (byColor.get(color) || '') + d)
      for (const r of visibleRows.value) {
        const top = r.top
        const mid = r.cy
        const bot = r.top + rowH.value
        for (const t of r.through) {
          const x = laneX(t.lane)
          add(t.color, `M${x} ${top}L${x} ${bot}`)
        }
        for (const e of r.inEdges) {
          add(e.color, `M${laneX(e.lane)} ${top}L${r.cx} ${mid}`)
        }
        for (const e of r.outEdges) {
          add(e.color, `M${r.cx} ${mid}L${laneX(e.lane)} ${bot}`)
        }
      }
      return [...byColor.entries()].map(([color, d]) => ({ color, d }))
    })

    function measure() {
      if (scroller.value) viewH.value = scroller.value.clientHeight
    }
    function onScroll() {
      if (scroller.value) scrollTop.value = scroller.value.scrollTop
    }

    onMounted(() => {
      measure()
      if (typeof ResizeObserver !== 'undefined' && scroller.value) {
        resizeObs = new ResizeObserver(measure)
        resizeObs.observe(scroller.value)
      } else {
        console.log('[GitGraph] ResizeObserver no disponible; la altura visible no se actualizará al redimensionar')
      }
    })
    onBeforeUnmount(() => { if (resizeObs) resizeObs.disconnect() })

    // Al volver a un tab keep-alive el scroll puede haberse reiniciado.
    watch(() => props.commits.length, () => nextTick(onScroll))

    return {
      scroller, onScroll, HEADER_H,
      rowH, fontPx, dotR, lineWidth,
      graphWidth, contentWidth, totalHeight,
      visibleRows, visiblePaths, currentBranchName,
    }
  },
}
</script>

<style scoped>
.gg {
  position: relative;
  height: 100%;
  overflow: auto;
  background: #0d1117;
  color: #e6edf3;
  font-family: sans-serif;
}
.gg-content { position: relative; min-width: 100%; }
.gg-header {
  position: sticky;
  top: 0;
  z-index: 3;
  display: flex;
  align-items: center;
  background: #161b22;
  border-bottom: 1px solid #30363d;
  color: #8b949e;
  font-size: 11px;
  font-weight: 600;
  box-sizing: border-box;
}
.gg-header .gg-col-msg { flex: 1; }
.gg-lanes { position: absolute; left: 0; z-index: 1; pointer-events: none; }
.gg-row {
  position: absolute;
  left: 0;
  right: 0;
  display: flex;
  align-items: center;
  box-sizing: border-box;
  cursor: pointer;
  white-space: nowrap;
}
.gg-row:hover { background: #161b22; }
.gg-row.selected { background: #1f3a5f; }
.gg-row.head .gg-subject { font-weight: 700; }
.gg-msg { flex: 1; min-width: 0; display: flex; align-items: center; overflow: hidden; }
.gg-subject { overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.gg-col-author, .gg-col-date { flex: 0 0 auto; color: #8b949e; }
.gg-col-author { width: 130px; padding: 0 8px; }
.gg-col-date { width: 125px; padding: 0 8px; font-variant-numeric: tabular-nums; }
.gg-cell { overflow: hidden; text-overflow: ellipsis; }
.gg-ref {
  flex: 0 0 auto;
  margin-right: 5px;
  padding: 0 5px;
  line-height: 1.5;
  border-radius: 3px;
  font-size: 0.85em;
  color: #0d1117;
  border: 1px solid transparent;
}
.gg-ref-branch { background: #56d364; }
.gg-ref-branch.current { background: #3fb950; font-weight: 700; border-color: #e6edf3; }
.gg-ref-remote { background: #f0883e; }
.gg-ref-tag { background: #e3b341; }
</style>
