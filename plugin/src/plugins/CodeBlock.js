import Quill from 'quill'
import { htmlEscape } from 'simple-mind-map/src/utils/index'
import { copy } from '@/utils'

let extended = false

const DEFAULT_LANG = 'text'
const MAX_EDITOR_HEIGHT = 240
const LANG_ALIASES = {
  js: 'javascript',
  ts: 'typescript',
  py: 'python',
  yml: 'yaml',
  md: 'markdown',
  sh: 'bash',
  shell: 'bash',
  'c++': 'cpp'
}
const LANG_LIST = [
  { label: 'Text', value: 'text' },
  { label: 'JavaScript', value: 'javascript' },
  { label: 'TypeScript', value: 'typescript' },
  { label: 'Python', value: 'python' },
  { label: 'Java', value: 'java' },
  { label: 'C', value: 'c' },
  { label: 'C++', value: 'cpp' },
  { label: 'Go', value: 'go' },
  { label: 'Rust', value: 'rust' },
  { label: 'HTML', value: 'html' },
  { label: 'CSS', value: 'css' },
  { label: 'JSON', value: 'json' },
  { label: 'YAML', value: 'yaml' },
  { label: 'Bash', value: 'bash' },
  { label: 'SQL', value: 'sql' },
  { label: 'Markdown', value: 'markdown' }
]

const normalizeBool = (value, defaultValue = false) => {
  if (value === undefined || value === null) return defaultValue
  if (typeof value === 'boolean') return value
  return String(value) === '1' || String(value).toLowerCase() === 'true'
}

const createId = () => {
  return `smmcb_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 10)}`
}

const normalizeLang = lang => {
  const raw = String(lang ?? '').trim()
  if (!raw) return DEFAULT_LANG
  const lowered = raw.toLowerCase()
  return LANG_ALIASES[lowered] || lowered
}

const getLangLabel = lang => {
  const normalized = normalizeLang(lang)
  const hit = LANG_LIST.find(item => item.value === normalized)
  return hit ? hit.label : normalized
}

const getMaxBacktickRun = str => {
  const matches = String(str || '').match(/`+/g)
  if (!matches) return 0
  return matches.reduce((max, item) => Math.max(max, item.length), 0)
}

const buildFenceMarkdown = (lang, code) => {
  const maxRun = getMaxBacktickRun(code)
  const fence = '`'.repeat(Math.max(3, maxRun + 1))
  const safeLang = (lang || DEFAULT_LANG).trim()
  return `${fence}${safeLang === DEFAULT_LANG ? '' : safeLang}\n${code ||
    ''}\n${fence}\n`
}

class CodeBlock {
  constructor({ mindMap }) {
    this.mindMap = mindMap
    this.renderTimer = null
    this.highlightTimerMap = new Map()
    this.persistTimerMap = new Map()

    this.onNodeTreeRenderEnd = this.onNodeTreeRenderEnd.bind(this)
    this.onClick = this.onClick.bind(this)
    this.onChange = this.onChange.bind(this)
    this.onDocClickCapture = this.onDocClickCapture.bind(this)
    this.onDocInputCapture = this.onDocInputCapture.bind(this)
    this.onDocScrollCapture = this.onDocScrollCapture.bind(this)
    this.onDocDblClickCapture = this.onDocDblClickCapture.bind(this)
    this.onDocKeydownCapture = this.onDocKeydownCapture.bind(this)
    this.insertCodeBlock = this.insertCodeBlock.bind(this)

    this.extendQuill()
    this.appendCss()
    this.registerCommands()
    this.bindEvents()
  }

  extendQuill() {
    if (extended) return
    extended = true

    const BlockEmbed = Quill.import('blots/block/embed')

    class CodeBlockBlot extends BlockEmbed {
      static create(value) {
        const node = super.create(value)
        try {
          const safeValue = value || {}
          const id = safeValue.id || createId()
          const lang = normalizeLang(safeValue.lang)
          const wrap = normalizeBool(safeValue.wrap, true)
          const lineNumbers = normalizeBool(safeValue.lineNumbers, true)
          const code = typeof safeValue.code === 'string' ? safeValue.code : ''

          node.setAttribute('data-smm-code-id', id)
          node.setAttribute('data-lang', lang)
          node.setAttribute('data-wrap', wrap ? '1' : '0')
          node.setAttribute('data-line-numbers', lineNumbers ? '1' : '0')

          const header = document.createElement('div')
          header.className = 'smm-code-block__header'

          const langBtn = document.createElement('button')
          langBtn.className = 'smm-code-block__lang'
          langBtn.type = 'button'
          langBtn.setAttribute('data-smm-code-action', 'lang')
          langBtn.setAttribute('data-label', getLangLabel(lang))
          langBtn.innerHTML = `
            <span class="smm-code-block__lang-text">${htmlEscape(
              getLangLabel(lang)
            )}</span>
            <span class="smm-code-block__lang-arrow">▾</span>
          `
          header.appendChild(langBtn)

          const actions = document.createElement('div')
          actions.className = 'smm-code-block__actions'
          actions.innerHTML = `
            <button class="smm-code-block__btn" type="button" data-smm-code-action="copy" aria-label="Copy">
              <span class="icon iconfont iconfuzhi"></span>
            </button>
            <button class="smm-code-block__btn" type="button" data-smm-code-action="settings" aria-label="Settings">
              <span class="icon iconfont iconshezhi"></span>
            </button>
            <button class="smm-code-block__btn" type="button" data-smm-code-action="delete" aria-label="Delete">
              <span class="icon iconfont iconshanchu"></span>
            </button>
          `
          header.appendChild(actions)

          const main = document.createElement('div')
          main.className = 'smm-code-block__main'

          const lines = document.createElement('pre')
          lines.className = 'smm-code-block__lines'
          lines.setAttribute('aria-hidden', 'true')
          main.appendChild(lines)

          const editor = document.createElement('div')
          editor.className = 'smm-code-block__editor'

          const highlightPre = document.createElement('pre')
          highlightPre.className = 'smm-code-block__highlight'
          const highlightCode = document.createElement('code')
          highlightCode.className = `language-${lang}`
          highlightCode.textContent = code
          highlightPre.appendChild(highlightCode)
          editor.appendChild(highlightPre)

          const textarea = document.createElement('textarea')
          textarea.className = 'smm-code-block__textarea'
          textarea.spellcheck = false
          textarea.setAttribute('data-smm-code-input', '1')
          textarea.setAttribute('wrap', wrap ? 'soft' : 'off')
          textarea.value = code
          // 保证 HTML 序列化时能拿到内容（textarea 的 value 不会反映到 innerHTML）
          textarea.textContent = code
          editor.appendChild(textarea)

          const raw = document.createElement('pre')
          raw.className = 'smm-code-block__raw'
          raw.setAttribute('aria-hidden', 'true')
          raw.textContent = code
          editor.appendChild(raw)

          main.appendChild(editor)

          node.appendChild(header)
          node.appendChild(main)
        } catch {
          // Keep a minimal node so Parchment can still insert the blot.
          node.setAttribute('data-lang', DEFAULT_LANG)
          node.setAttribute('data-wrap', '1')
          node.setAttribute('data-line-numbers', '1')
          node.textContent = ''
        }
        return node
      }

      static value(domNode) {
        const id = domNode.getAttribute('data-smm-code-id') || createId()
        const lang = normalizeLang(domNode.getAttribute('data-lang'))
        const wrap = domNode.getAttribute('data-wrap') !== '0'
        const lineNumbers = domNode.getAttribute('data-line-numbers') !== '0'
        const rawEl = domNode.querySelector('.smm-code-block__raw')
        let code = rawEl ? rawEl.textContent || '' : ''
        if (!code) {
          const textarea = domNode.querySelector('.smm-code-block__textarea')
          code = textarea ? textarea.value || textarea.textContent || '' : ''
        }
        return {
          id,
          lang,
          wrap,
          lineNumbers,
          code
        }
      }
    }

    CodeBlockBlot.blotName = 'smmCodeBlock'
    CodeBlockBlot.tagName = 'DIV'
    CodeBlockBlot.className = 'smm-code-block'

    Quill.register('formats/smmCodeBlock', CodeBlockBlot, true)
  }

  appendCss() {
    this.mindMap.appendCss(
      'codeBlock',
      `
      .smm-code-block {
        border: 1px solid rgba(0, 0, 0, 0.08);
        border-radius: 8px;
        background: rgba(0, 0, 0, 0.02);
        overflow: hidden;
        max-width: 520px;
      }

      .smm-code-block__header {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 6px 8px;
        border-bottom: 1px solid rgba(0, 0, 0, 0.06);
        background: rgba(255, 255, 255, 0.65);
      }

      .smm-code-block__lang {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        flex: 0 0 auto;
        font-size: 12px;
        line-height: 1;
        padding: 4px 8px;
        border-radius: 6px;
        border: 1px solid rgba(0, 0, 0, 0.08);
        background: rgba(255, 255, 255, 0.6);
        cursor: pointer;
        color: var(--text-normal, #333);
      }

      .smm-code-block__lang::before {
        content: attr(data-label);
        display: inline-block;
        font-size: 12px;
        line-height: 1;
        color: inherit;
      }

      .smm-code-block__lang-text {
        display: none;
      }

      .smm-code-block__lang-arrow {
        display: inline-block;
        font-size: 12px;
        line-height: 1;
        color: inherit;
        opacity: 0.6;
      }

      .smm-code-block__actions {
        display: flex;
        align-items: center;
        gap: 2px;
        margin-left: auto;
      }

      .smm-code-block__btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 24px;
        height: 24px;
        padding: 0;
        border-radius: 4px;
        border: none;
        cursor: pointer;
        background: transparent;
        color: inherit;
      }

      .smm-code-block__btn:hover {
        background: rgba(0, 0, 0, 0.06);
      }

      .smm-code-block__main {
        display: flex;
        gap: 10px;
        padding: 10px;
        overflow: visible;
      }

      .smm-code-block__lines {
        margin: 0;
        padding: 0;
        width: 2.4em;
        flex: 0 0 2.4em;
        max-height: ${MAX_EDITOR_HEIGHT}px;
        color: rgba(0, 0, 0, 0.35);
        font-size: 12px;
        line-height: 1.6;
        text-align: right;
        user-select: none;
        overflow: auto;
        scrollbar-width: none;
      }

      .smm-code-block__lines::-webkit-scrollbar {
        width: 0;
        height: 0;
      }

      .smm-code-block[data-line-numbers="0"] .smm-code-block__lines {
        display: none;
      }

      .smm-code-block__editor {
        position: relative;
        flex: 1 1 auto;
        min-width: 0;
        max-height: ${MAX_EDITOR_HEIGHT}px;
      }

      /* 语法高亮层（只展示，不接收交互） */
      .smm-code-block__highlight {
        display: none;
        margin: 0;
        padding: 0;
        position: absolute;
        inset: 0;
        overflow: auto;
        pointer-events: none;
        background: transparent;
        scrollbar-width: none;
      }

      foreignObject .smm-code-block__highlight {
        display: block;
      }

      .smm-code-block__highlight::-webkit-scrollbar {
        width: 0;
        height: 0;
      }

      .smm-code-block__highlight code {
        display: block;
        font-family: var(--font-monospace, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace);
        font-size: 12px;
        line-height: 1.6;
        padding: 0;
      }

      /* 输入层：文本透明，光标可见，底层高亮可见 */
      .smm-code-block__textarea {
        display: none;
        position: relative;
        z-index: 1;
        width: 100%;
        height: 100%;
        resize: none;
        border: none !important;
        outline: none !important;
        background: transparent !important;
        box-shadow: none !important;
        font-family: var(--font-monospace, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace);
        font-size: 12px;
        line-height: 1.6;
        padding: 0;
        color: transparent !important;
        -webkit-text-fill-color: transparent !important;
        caret-color: var(--text-normal, #333) !important;
        overflow: auto;
        white-space: pre;
      }

      foreignObject .smm-code-block__textarea {
        display: block;
      }

      .smm-code-block__textarea:hover,
      .smm-code-block__textarea:focus,
      .smm-code-block__textarea:focus-visible {
        background: transparent !important;
        box-shadow: none !important;
        border: none !important;
        outline: none !important;
        color: transparent !important;
        -webkit-text-fill-color: transparent !important;
      }

      .smm-code-block[data-wrap="1"] .smm-code-block__highlight code {
        white-space: pre-wrap;
        word-break: break-word;
      }

      .smm-code-block[data-wrap="0"] .smm-code-block__highlight code {
        white-space: pre;
      }

      .smm-code-block__raw {
        display: block;
        margin: 0;
        padding: 0;
        font-family: var(--font-monospace, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace);
        font-size: 12px;
        line-height: 1.6;
        background: transparent;
        white-space: pre;
        overflow: hidden;
        user-select: none;
      }

      foreignObject .smm-code-block__raw {
        display: none;
      }

      .smm-code-block__pre {
        margin: 0;
        padding: 0;
        background: transparent;
        overflow: visible;
        flex: 1 1 auto;
      }

      .smm-code-block__pre code {
        display: block;
        font-family: var(--font-monospace, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace);
        font-size: 12px;
        line-height: 1.6;
      }

      .smm-code-block[data-wrap="1"] .smm-code-block__pre code {
        white-space: pre-wrap;
        word-break: break-word;
      }

      .smm-code-block[data-wrap="0"] .smm-code-block__pre code {
        white-space: pre;
      }

      .smm-code-block__popover {
        position: absolute;
        right: 10px;
        top: 36px;
        z-index: 10;
        width: 200px;
        border: 1px solid rgba(0, 0, 0, 0.1);
        border-radius: 10px;
        background: rgba(255, 255, 255, 0.96);
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.08);
        padding: 10px 12px;
      }

      .smm-code-block__popover-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 6px 0;
        font-size: 13px;
      }

      .smm-code-block__switch {
        position: relative;
        width: 40px;
        height: 22px;
        border-radius: 999px;
        background: rgba(0, 0, 0, 0.18);
        cursor: pointer;
        flex: 0 0 auto;
      }

      .smm-code-block__switch::after {
        content: '';
        position: absolute;
        top: 2px;
        left: 2px;
        width: 18px;
        height: 18px;
        border-radius: 999px;
        background: #fff;
        transition: left 120ms ease;
      }

      .smm-code-block__switch[data-on="1"] {
        background: #5B8CFF;
      }

      .smm-code-block__switch[data-on="1"]::after {
        left: 20px;
      }

      .smm-code-block__lang-menu {
        position: absolute;
        left: 10px;
        top: 36px;
        z-index: 10;
        width: 220px;
        max-height: 260px;
        overflow: auto;
        border: 1px solid rgba(0, 0, 0, 0.1);
        border-radius: 10px;
        background: rgba(255, 255, 255, 0.96);
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.08);
        padding: 6px;
      }

      .smm-code-block__lang-item {
        padding: 8px 10px;
        border-radius: 8px;
        cursor: pointer;
        font-size: 13px;
      }

      .smm-code-block__lang-item:hover {
        background: rgba(0, 0, 0, 0.06);
      }

      .smm-code-block__lang-item.active {
        color: #12bb37;
        background: rgba(18, 187, 55, 0.08);
      }

      body.theme-dark .smm-code-block {
        border-color: rgba(255, 255, 255, 0.14);
        background: rgba(255, 255, 255, 0.04);
      }

      body.theme-dark .smm-code-block__header {
        border-bottom-color: rgba(255, 255, 255, 0.12);
        background: rgba(0, 0, 0, 0.15);
      }

      body.theme-dark .smm-code-block__lang {
        border-color: rgba(255, 255, 255, 0.14);
        background: rgba(0, 0, 0, 0.15);
        color: var(--text-normal, rgba(255, 255, 255, 0.92));
      }

      body.theme-dark .smm-code-block__btn:hover {
        background: rgba(255, 255, 255, 0.08);
      }

      body.theme-dark .smm-code-block__lines {
        color: rgba(255, 255, 255, 0.38);
      }

      body.theme-dark .smm-code-block__popover,
      body.theme-dark .smm-code-block__lang-menu {
        border-color: rgba(255, 255, 255, 0.16);
        background: rgba(36, 40, 44, 0.98);
        color: rgba(255, 255, 255, 0.92);
      }

      body.theme-dark .smm-code-block__lang-item:hover {
        background: rgba(255, 255, 255, 0.08);
      }

      body.theme-dark .smm-code-block__textarea {
        caret-color: var(--text-normal, rgba(255, 255, 255, 0.92));
      }
    `
    )
  }

  registerCommands() {
    this.mindMap.command.add('INSERT_CODE_BLOCK', this.insertCodeBlock)
  }

  bindEvents() {
    this.mindMap.on('node_tree_render_end', this.onNodeTreeRenderEnd)
    // foreignObject 内部点击事件冒泡不稳定：使用捕获阶段在 document 统一处理
    document.addEventListener('click', this.onDocClickCapture, true)
    document.addEventListener('input', this.onDocInputCapture, true)
    document.addEventListener('scroll', this.onDocScrollCapture, true)
    // 兜底：部分环境下仍能冒泡到容器
    this.mindMap.el.addEventListener('click', this.onClick)
    this.mindMap.el.addEventListener('change', this.onChange)
  }

  unbindEvents() {
    this.mindMap.off('node_tree_render_end', this.onNodeTreeRenderEnd)
    document.removeEventListener('click', this.onDocClickCapture, true)
    document.removeEventListener('input', this.onDocInputCapture, true)
    document.removeEventListener('scroll', this.onDocScrollCapture, true)
    this.mindMap.el.removeEventListener('click', this.onClick)
    this.mindMap.el.removeEventListener('change', this.onChange)
  }

  beforePluginRemove() {
    this.unbindEvents()
  }

  beforePluginDestroy() {
    this.unbindEvents()
  }

  onDocClickCapture(e) {
    const target = e.target
    if (!target) return

    const closest = target.closest ? target.closest.bind(target) : null
    const actionEl = closest ? closest('[data-smm-code-action]') : null
    if (actionEl) {
      const blockEl = actionEl.closest
        ? actionEl.closest('.smm-code-block')
        : null
      if (blockEl && this.mindMap?.el && this.mindMap.el.contains(blockEl)) {
        const action = actionEl.getAttribute('data-smm-code-action')
        e.preventDefault()
        e.stopPropagation()
        this.handleAction(action, actionEl, blockEl)
        return
      }
    }

    // 点击到其他地方时关闭菜单（不影响菜单内部交互）
    if (
      closest &&
      (closest('.smm-code-block__popover') ||
        closest('.smm-code-block__lang-menu'))
    ) {
      return
    }
    this.closeAllPopovers()
  }

  closeAllPopovers() {
    const list = this.mindMap.el.querySelectorAll(
      '.smm-code-block__popover, .smm-code-block__lang-menu'
    )
    Array.from(list).forEach(el => {
      el.parentNode && el.parentNode.removeChild(el)
    })
  }

  getI18n() {
    const fallback = {
      wrap: '自动换行',
      lineNumbers: '显示行号',
      copySuccess: '已复制',
      copyFail: '复制失败',
      deleteConfirm: '删除代码块？',
      deleteOk: '已删除'
    }
    return {
      ...fallback,
      ...(this.mindMap?.opt?.codeBlockI18n || {})
    }
  }

  showTip(msg) {
    const fn = this.mindMap?.opt?.codeBlockShowTip
    if (typeof fn === 'function') {
      fn(msg)
    }
  }

  onNodeTreeRenderEnd() {
    clearTimeout(this.renderTimer)
    this.renderTimer = setTimeout(() => {
      this.renderTimer = null
      this.renderAllCodeBlocks()
    }, 0)
  }

  renderAllCodeBlocks() {
    const blocks = this.mindMap.el.querySelectorAll('.smm-code-block')
    Array.from(blocks).forEach(el => {
      this.ensureEditableStructure(el)
      this.ensureLangLabel(el)
      this.ensureWrapAttr(el)
      this.ensureTextareaGuards(el)
      this.updateLineNumbers(el)
      this.updateEditorHeight(el, true)
      this.applySyntaxHighlight(el)
    })
  }

  ensureEditableStructure(blockEl) {
    if (!blockEl) return
    if (blockEl.querySelector('.smm-code-block__editor')) return

    const main = blockEl.querySelector('.smm-code-block__main')
    if (!main) return

    const existingPre =
      blockEl.querySelector('.smm-code-block__highlight') ||
      blockEl.querySelector('.smm-code-block__pre') ||
      main.querySelector('pre')
    const existingCode = existingPre ? existingPre.querySelector('code') : null

    const code = existingCode ? existingCode.textContent || '' : ''
    const lang = normalizeLang(blockEl.getAttribute('data-lang'))

    const editor = document.createElement('div')
    editor.className = 'smm-code-block__editor'

    let highlightPre = existingPre
    if (!highlightPre) {
      highlightPre = document.createElement('pre')
      highlightPre.className = 'smm-code-block__highlight'
      const highlightCode = document.createElement('code')
      highlightCode.className = `language-${lang}`
      highlightCode.textContent = code
      highlightPre.appendChild(highlightCode)
    } else {
      highlightPre.classList.add('smm-code-block__highlight')
      if (existingCode && !existingCode.className) {
        existingCode.className = `language-${lang}`
      }
    }
    editor.appendChild(highlightPre)

    const textarea = document.createElement('textarea')
    textarea.className = 'smm-code-block__textarea'
    textarea.spellcheck = false
    textarea.setAttribute('data-smm-code-input', '1')
    textarea.value = code
    textarea.textContent = code
    editor.appendChild(textarea)

    const raw = document.createElement('pre')
    raw.className = 'smm-code-block__raw'
    raw.setAttribute('aria-hidden', 'true')
    raw.textContent = code
    editor.appendChild(raw)

    if (existingPre && existingPre.parentNode === main) {
      main.replaceChild(editor, existingPre)
    } else {
      main.appendChild(editor)
    }
  }

  ensureLangLabel(blockEl) {
    if (!blockEl) return
    const lang = normalizeLang(blockEl.getAttribute('data-lang'))
    blockEl.setAttribute('data-lang', lang)
    const langBtn = blockEl.querySelector('.smm-code-block__lang')
    if (!langBtn) return
    const label = getLangLabel(lang)
    langBtn.setAttribute('data-label', label)

    let labelEl = langBtn.querySelector('.smm-code-block__lang-text')
    let arrowEl = langBtn.querySelector('.smm-code-block__lang-arrow')
    // 某些情况下（序列化/主题注入）内部节点会丢失：在这里兜底重建
    if (!labelEl || !arrowEl) {
      langBtn.innerHTML = `
        <span class="smm-code-block__lang-text">${htmlEscape(label)}</span>
        <span class="smm-code-block__lang-arrow">▾</span>
      `
      labelEl = langBtn.querySelector('.smm-code-block__lang-text')
    }
    if (labelEl) labelEl.textContent = label
  }

  ensureWrapAttr(blockEl) {
    if (!blockEl) return
    const wrap = blockEl.getAttribute('data-wrap') !== '0'
    const textarea = blockEl.querySelector('.smm-code-block__textarea')
    if (!textarea) return
    textarea.setAttribute('wrap', wrap ? 'soft' : 'off')
  }

  ensureTextareaGuards(blockEl) {
    if (!blockEl) return
    const textarea = blockEl.querySelector('.smm-code-block__textarea')
    if (!textarea) return
    if (textarea.getAttribute('data-smm-code-guarded') === '1') return
    textarea.setAttribute('data-smm-code-guarded', '1')

    // 阻止双击进入节点富文本编辑模式，同时不影响 textarea 本身
    textarea.addEventListener(
      'dblclick',
      e => {
        e.stopPropagation()
      },
      true
    )
    // 阻止思维导图快捷键（尽量不拦截 textarea 输入）
    textarea.addEventListener(
      'keydown',
      e => {
        e.stopPropagation()
      },
      true
    )
    // 阻止拖拽/节点选择逻辑抢占输入焦点
    textarea.addEventListener(
      'mousedown',
      e => {
        e.stopPropagation()
      },
      true
    )
  }

  getCodeText(blockEl) {
    if (!blockEl) return ''
    const rawEl = blockEl.querySelector('.smm-code-block__raw')
    if (rawEl && typeof rawEl.textContent === 'string') return rawEl.textContent
    const textarea = blockEl.querySelector('.smm-code-block__textarea')
    if (textarea) return textarea.value || textarea.textContent || ''
    const codeEl = blockEl.querySelector('code')
    return codeEl ? codeEl.textContent || '' : ''
  }

  setCodeText(blockEl, code) {
    if (!blockEl) return
    const rawEl = blockEl.querySelector('.smm-code-block__raw')
    if (rawEl) rawEl.textContent = code
    const textarea = blockEl.querySelector('.smm-code-block__textarea')
    if (textarea) {
      textarea.value = code
      textarea.textContent = code
    }
    const codeEl =
      blockEl.querySelector('.smm-code-block__highlight code') ||
      blockEl.querySelector('.smm-code-block__pre code') ||
      blockEl.querySelector('code')
    if (codeEl) codeEl.textContent = code
  }

  updateLineNumbers(blockEl) {
    if (!blockEl) return
    const lineNumbers = blockEl.getAttribute('data-line-numbers') !== '0'
    if (!lineNumbers) return
    const linesEl = blockEl.querySelector('.smm-code-block__lines')
    if (!linesEl) return
    const code = this.getCodeText(blockEl)
    const count = Math.max(1, code.split('\n').length)
    linesEl.textContent = new Array(count)
      .fill(0)
      .map((_, i) => i + 1)
      .join('\n')
  }

  updateEditorHeight(blockEl, triggerRerender = false) {
    if (!blockEl) return

    const editorEl = blockEl.querySelector('.smm-code-block__editor')
    const linesEl = blockEl.querySelector('.smm-code-block__lines')
    const textareaEl = blockEl.querySelector('.smm-code-block__textarea')
    const highlightEl = blockEl.querySelector('.smm-code-block__highlight')

    const prevHeight = editorEl ? editorEl.style.height : ''

    let editorHeight = 0
    let editorHeightPx = ''

    if (textareaEl) {
      const prevScrollTop = textareaEl.scrollTop
      const prevScrollLeft = textareaEl.scrollLeft

      const computed = window.getComputedStyle(textareaEl)
      const rawLineHeight = parseFloat(computed.lineHeight)
      const minHeight = Number.isFinite(rawLineHeight) ? rawLineHeight : 19.2

      textareaEl.style.height = 'auto'
      const measuredHeight = textareaEl.scrollHeight

      editorHeight = Math.min(
        Math.max(measuredHeight, minHeight),
        MAX_EDITOR_HEIGHT
      )
      editorHeightPx = `${editorHeight}px`

      textareaEl.style.height = editorHeightPx
      textareaEl.scrollTop = prevScrollTop
      textareaEl.scrollLeft = prevScrollLeft
    } else {
      const code = this.getCodeText(blockEl)
      const lineCount = Math.max(1, code.split('\n').length)
      const fallbackLineHeight = 19.2
      editorHeight = Math.min(
        Math.max(lineCount * fallbackLineHeight, fallbackLineHeight),
        MAX_EDITOR_HEIGHT
      )
      editorHeightPx = `${editorHeight}px`
    }

    const heightChanged = prevHeight !== editorHeightPx

    if (editorEl) editorEl.style.height = editorHeightPx
    if (linesEl) linesEl.style.height = editorHeightPx
    if (highlightEl) highlightEl.style.height = editorHeightPx

    const foreignObjectHeightChanged = this.updateForeignObjectHeight(blockEl)

    if (triggerRerender && (heightChanged || foreignObjectHeightChanged)) {
      this.scheduleNodeRerender(blockEl)
    }
  }

  measureRichTextWrapHeight(richTextWrap) {
    if (!richTextWrap) return 0

    const children = Array.from(richTextWrap.children || [])
    if (children.length <= 0) {
      return Math.ceil(
        richTextWrap.scrollHeight || richTextWrap.offsetHeight || 0
      )
    }

    let maxBottom = 0
    children.forEach(child => {
      if (!(child instanceof HTMLElement)) return
      const style = window.getComputedStyle(child)
      const marginBottom = parseFloat(style.marginBottom) || 0
      const bottom = child.offsetTop + child.offsetHeight + marginBottom
      if (bottom > maxBottom) maxBottom = bottom
    })

    const paddingBottom =
      parseFloat(window.getComputedStyle(richTextWrap).paddingBottom) || 0
    return Math.ceil(maxBottom + paddingBottom)
  }

  updateForeignObjectHeight(blockEl) {
    // 向上查找 foreignObject 元素（SVG 中 tagName 大小写不固定）
    let el = blockEl.parentElement
    while (el && el.tagName.toLowerCase() !== 'foreignobject') {
      el = el.parentElement
    }
    if (!el) return

    const foreignObject = el
    const richTextWrap = foreignObject.querySelector('.smm-richtext-node-wrap')
    if (!richTextWrap) return

    const newHeight = this.measureRichTextWrapHeight(richTextWrap)
    const currentHeight = parseFloat(foreignObject.getAttribute('height')) || 0

    if (Math.abs(newHeight - currentHeight) > 1) {
      foreignObject.setAttribute('height', newHeight)
      return true
    }
    return false
  }

  scheduleNodeRerender(blockEl) {
    const codeId = this.getCodeBlockId(blockEl)
    if (!codeId) return

    clearTimeout(this.layoutTimerMap?.get(codeId))
    if (!this.layoutTimerMap) {
      this.layoutTimerMap = new Map()
    }
    this.layoutTimerMap.set(
      codeId,
      setTimeout(() => {
        const node = this.findOwnerNodeByCodeId(codeId)
        if (node && typeof node.reRender === 'function') {
          const changed = node.reRender()
          if (changed) {
            this.mindMap.render()
          }
        }
      }, 100)
    )
  }

  async applySyntaxHighlight(blockEl) {
    const renderFn = this.mindMap?.opt?.codeBlockRenderMarkdownToEl
    if (typeof renderFn !== 'function') return
    const lang = normalizeLang(blockEl.getAttribute('data-lang'))
    const codeEl =
      blockEl.querySelector('.smm-code-block__highlight code') ||
      blockEl.querySelector('.smm-code-block__pre code') ||
      blockEl.querySelector('code')
    if (!codeEl) return
    const code = this.getCodeText(blockEl)

    const tmp = document.createElement('div')
    try {
      await renderFn(buildFenceMarkdown(lang, code), tmp)
      const renderedCode = tmp.querySelector('pre code')
      if (!renderedCode) return
      codeEl.className = renderedCode.className
      codeEl.innerHTML = renderedCode.innerHTML
    } catch {
      // ignore
    }
  }

  onDocInputCapture(e) {
    const target = e.target
    if (!target) return
    if (!this.mindMap?.el || !this.mindMap.el.contains(target)) return
    if (!(target instanceof HTMLTextAreaElement)) return
    if (!target.classList.contains('smm-code-block__textarea')) return
    const blockEl = target.closest('.smm-code-block')
    if (!blockEl) return

    const codeId = this.getCodeBlockId(blockEl)
    if (!codeId) return

    const code = target.value || ''
    this.setCodeText(blockEl, code)
    this.updateLineNumbers(blockEl)
    this.updateEditorHeight(blockEl, true)

    clearTimeout(this.highlightTimerMap.get(codeId))
    this.highlightTimerMap.set(
      codeId,
      setTimeout(() => {
        this.applySyntaxHighlight(blockEl)
      }, 120)
    )

    clearTimeout(this.persistTimerMap.get(codeId))
    this.persistTimerMap.set(
      codeId,
      setTimeout(() => {
        this.persistUpdate(blockEl, { code }, true)
      }, 260)
    )
  }

  onDocScrollCapture(e) {
    const target = e.target
    if (!target) return
    if (!this.mindMap?.el || !this.mindMap.el.contains(target)) return
    if (!(target instanceof HTMLTextAreaElement)) return
    if (!target.classList.contains('smm-code-block__textarea')) return
    const blockEl = target.closest('.smm-code-block')
    if (!blockEl) return

    const highlightPre = blockEl.querySelector('.smm-code-block__highlight')
    const linesEl = blockEl.querySelector('.smm-code-block__lines')
    if (highlightPre) {
      highlightPre.scrollTop = target.scrollTop
      highlightPre.scrollLeft = target.scrollLeft
    }
    if (linesEl) {
      linesEl.scrollTop = target.scrollTop
    }
  }

  // 兼容旧绑定（当前不使用）
  onDocDblClickCapture() {}

  // 兼容旧绑定（当前不使用）
  onDocKeydownCapture() {}

  onClick(e) {
    const actionEl = e.target?.closest?.('[data-smm-code-action]')
    if (!actionEl) return
    const action = actionEl.getAttribute('data-smm-code-action')
    const blockEl = actionEl.closest('.smm-code-block')
    if (!blockEl) return

    e.preventDefault()
    e.stopPropagation()

    this.handleAction(action, actionEl, blockEl)
  }

  handleAction(action, actionEl, blockEl) {
    switch (action) {
      case 'copy':
        this.handleCopy(blockEl)
        break
      case 'settings':
        this.toggleSettings(blockEl)
        break
      case 'lang':
        this.toggleLangMenu(blockEl)
        break
      case 'delete':
        this.handleDelete(blockEl)
        break
      case 'toggleWrap':
        this.toggleWrap(blockEl)
        break
      case 'toggleLineNumbers':
        this.toggleLineNumbers(blockEl)
        break
      case 'setLang':
        {
          const lang =
            actionEl.getAttribute('data-smm-code-lang') || DEFAULT_LANG
          this.setLang(blockEl, lang)
        }
        break
      default:
        break
    }
  }

  onChange() {
    // reserved
  }

  handleCopy(blockEl) {
    const i18n = this.getI18n()
    const text = this.getCodeText(blockEl)
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text)
      } else {
        copy(text)
      }
      this.showTip(i18n.copySuccess)
    } catch {
      this.showTip(i18n.copyFail)
    }
  }

  toggleSettings(blockEl) {
    this.closeAllPopovers()
    const i18n = this.getI18n()
    const wrapOn = blockEl.getAttribute('data-wrap') !== '0'
    const lineOn = blockEl.getAttribute('data-line-numbers') !== '0'

    const pop = document.createElement('div')
    pop.className = 'smm-code-block__popover'
    pop.innerHTML = `
      <div class="smm-code-block__popover-row">
        <div>${htmlEscape(i18n.wrap)}</div>
        <div class="smm-code-block__switch" data-on="${
          wrapOn ? '1' : '0'
        }" data-smm-code-action="toggleWrap"></div>
      </div>
      <div class="smm-code-block__popover-row">
        <div>${htmlEscape(i18n.lineNumbers)}</div>
        <div class="smm-code-block__switch" data-on="${
          lineOn ? '1' : '0'
        }" data-smm-code-action="toggleLineNumbers"></div>
      </div>
    `
    blockEl.style.position = 'relative'
    blockEl.appendChild(pop)
  }

  toggleLangMenu(blockEl) {
    this.closeAllPopovers()
    const curLang = normalizeLang(blockEl.getAttribute('data-lang'))

    const menu = document.createElement('div')
    menu.className = 'smm-code-block__lang-menu'
    menu.innerHTML = LANG_LIST.map(item => {
      const active = item.value === curLang ? 'active' : ''
      return `<div class="smm-code-block__lang-item ${active}" data-smm-code-action="setLang" data-smm-code-lang="${htmlEscape(
        item.value
      )}">${htmlEscape(item.label)}</div>`
    }).join('')
    blockEl.style.position = 'relative'
    blockEl.appendChild(menu)
  }

  toggleWrap(blockEl) {
    const cur = blockEl.getAttribute('data-wrap') !== '0'
    this.persistUpdate(blockEl, { wrap: !cur }, true)
  }

  toggleLineNumbers(blockEl) {
    const cur = blockEl.getAttribute('data-line-numbers') !== '0'
    this.persistUpdate(blockEl, { lineNumbers: !cur }, true)
  }

  setLang(blockEl, lang) {
    this.persistUpdate(blockEl, { lang }, true)
  }

  async handleDelete(blockEl) {
    const i18n = this.getI18n()
    const ok =
      typeof window.confirm === 'function'
        ? window.confirm(i18n.deleteConfirm)
        : true
    if (!ok) return
    this.persistDelete(blockEl)
    this.showTip(i18n.deleteOk)
  }

  getCodeBlockId(blockEl) {
    return blockEl.getAttribute('data-smm-code-id') || ''
  }

  findOwnerNodeByCodeId(codeId) {
    const root = this.mindMap?.renderer?.root
    if (!root || !codeId) return null
    let res = null
    const walk = node => {
      if (!node || res) return
      const text = node.getData && node.getData('text')
      if (
        typeof text === 'string' &&
        text.includes(`data-smm-code-id="${codeId}"`)
      ) {
        res = node
        return
      }
      ;(node.children || []).forEach(child => walk(child))
      ;(node._generalizationList || []).forEach(item => {
        walk(item.generalizationNode)
      })
    }
    walk(root)
    return res
  }

  getActiveNodeFallback() {
    const list = this.mindMap?.renderer?.activeNodeList || []
    return list && list.length > 0 ? list[0] : null
  }

  persistUpdate(blockEl, patch, notRender = false) {
    const codeId = this.getCodeBlockId(blockEl)
    const node =
      this.findOwnerNodeByCodeId(codeId) || this.getActiveNodeFallback()
    if (!node) return
    const html = node.getData('text') || ''
    const parser = new DOMParser()
    const doc = parser.parseFromString(html, 'text/html')
    const target = doc.querySelector(
      `.smm-code-block[data-smm-code-id="${codeId}"]`
    )
    if (!target) return

    if (patch.code !== undefined) {
      const code = String(patch.code || '')
      let rawEl = target.querySelector('.smm-code-block__raw')
      if (!rawEl) {
        rawEl = doc.createElement('pre')
        rawEl.className = 'smm-code-block__raw'
        rawEl.setAttribute('aria-hidden', 'true')
        const editor = target.querySelector('.smm-code-block__editor') || target
        editor.appendChild(rawEl)
      }
      rawEl.textContent = code
      const textarea = target.querySelector('.smm-code-block__textarea')
      if (textarea) {
        textarea.textContent = code
      }
      const codeEl =
        target.querySelector('.smm-code-block__highlight code') ||
        target.querySelector('.smm-code-block__pre code') ||
        target.querySelector('code')
      if (codeEl) {
        codeEl.textContent = code
      }
    }

    if (patch.lang !== undefined) {
      const lang = normalizeLang(patch.lang)
      target.setAttribute('data-lang', lang)
      const langBtn = target.querySelector('.smm-code-block__lang')
      if (langBtn) langBtn.setAttribute('data-label', getLangLabel(lang))
      const labelEl = target.querySelector('.smm-code-block__lang-text')
      if (labelEl) labelEl.textContent = getLangLabel(lang)
      const codeEl =
        target.querySelector('.smm-code-block__highlight code') ||
        target.querySelector('.smm-code-block__pre code') ||
        target.querySelector('code')
      if (codeEl) {
        codeEl.className = `language-${lang}`
      }
    }
    if (patch.wrap !== undefined) {
      target.setAttribute('data-wrap', patch.wrap ? '1' : '0')
      const textarea = target.querySelector('.smm-code-block__textarea')
      if (textarea) textarea.setAttribute('wrap', patch.wrap ? 'soft' : 'off')
    }
    if (patch.lineNumbers !== undefined) {
      target.setAttribute('data-line-numbers', patch.lineNumbers ? '1' : '0')
    }

    const newHtml = doc.body.innerHTML
    if (notRender) {
      this.mindMap.execCommand('SET_NODE_DATA', node, { text: newHtml })
    } else {
      this.mindMap.execCommand('SET_NODE_TEXT', node, newHtml, true)
    }
    this.closeAllPopovers()

    // 同步当前 DOM（避免依赖重渲染）
    if (patch.code !== undefined) {
      this.setCodeText(blockEl, String(patch.code || ''))
      this.updateLineNumbers(blockEl)
      this.applySyntaxHighlight(blockEl)
    }
    if (patch.lang !== undefined) {
      const lang = normalizeLang(patch.lang)
      blockEl.setAttribute('data-lang', lang)
      this.ensureLangLabel(blockEl)
      const codeEl =
        blockEl.querySelector('.smm-code-block__highlight code') ||
        blockEl.querySelector('.smm-code-block__pre code') ||
        blockEl.querySelector('code')
      if (codeEl) codeEl.className = `language-${lang}`
      this.applySyntaxHighlight(blockEl)
    }
    if (patch.wrap !== undefined) {
      blockEl.setAttribute('data-wrap', patch.wrap ? '1' : '0')
      this.ensureWrapAttr(blockEl)
    }
    if (patch.lineNumbers !== undefined) {
      blockEl.setAttribute('data-line-numbers', patch.lineNumbers ? '1' : '0')
      this.updateLineNumbers(blockEl)
    }
  }

  persistDelete(blockEl) {
    const codeId = this.getCodeBlockId(blockEl)
    const node =
      this.findOwnerNodeByCodeId(codeId) || this.getActiveNodeFallback()
    if (!node) return
    const html = node.getData('text') || ''
    const parser = new DOMParser()
    const doc = parser.parseFromString(html, 'text/html')
    const target = doc.querySelector(
      `.smm-code-block[data-smm-code-id="${codeId}"]`
    )
    if (!target) return
    target.parentNode && target.parentNode.removeChild(target)
    const newHtml = doc.body.innerHTML
    this.mindMap.execCommand('SET_NODE_TEXT', node, newHtml, true)
    this.closeAllPopovers()
  }

  insertCodeBlock(payload, appointNodes = []) {
    if (!this.mindMap?.richText) return
    const list =
      Array.isArray(appointNodes) && appointNodes.length > 0
        ? appointNodes
        : this.mindMap?.renderer?.activeNodeList || []
    if (!list || list.length <= 0) return
    list.forEach(node => {
      this.insertCodeBlockToNode(node, payload)
    })
  }

  insertCodeBlockToNode(node, payload) {
    const richTextPlugin = this.mindMap.richText
    const id = createId()
    const lang = normalizeLang(payload?.lang)
    const wrap = normalizeBool(payload?.wrap, true)
    const lineNumbers = normalizeBool(payload?.lineNumbers, true)
    const code = typeof payload?.code === 'string' ? payload.code : ''

    richTextPlugin.showEditText({ node })
    richTextPlugin.quill.insertEmbed(
      richTextPlugin.quill.getLength() - 1,
      'smmCodeBlock',
      { id, lang, wrap, lineNumbers, code }
    )
    richTextPlugin.hideEditText([node])
  }
}

CodeBlock.instanceName = 'codeBlock'

export default CodeBlock
