import NodeImgAdjust from 'simple-mind-map/src/plugins/NodeImgAdjust.js'
import btnsSvg from 'simple-mind-map/src/svg/btns'

export default class NodeImgAdjustFixed extends NodeImgAdjust {
  constructor({ mindMap }) {
    super({ mindMap })
    this.hideTimer = null
  }

  clearHideTimer() {
    if (!this.hideTimer) return
    clearTimeout(this.hideTimer)
    this.hideTimer = null
  }

  scheduleHideHandleEl() {
    this.clearHideTimer()
    this.hideTimer = setTimeout(() => {
      this.hideTimer = null
      if (this.isMousedown) return
      this.hideHandleEl()
    }, 200)
  }

  onNodeImgMousemove(node, img) {
    this.clearHideTimer()
    super.onNodeImgMousemove(node, img)
  }

  onNodeImgMouseleave() {
    if (this.isMousedown) return
    this.scheduleHideHandleEl()
  }

  getAdjustedPos(left, top) {
    const opt = this.mindMap?.opt || {}
    if (!opt.customInnerElsAppendTo) return { left, top }

    if (typeof opt.handleElPositionOnCustomInnerElsAppendTo === 'function') {
      let res = null
      try {
        res = opt.handleElPositionOnCustomInnerElsAppendTo(left, top)
      } catch {
        res = null
      }
      if (res && typeof res.left === 'number' && typeof res.top === 'number') {
        return res
      }
    }

    const elRect = this.mindMap?.elRect
    if (
      elRect &&
      typeof elRect.left === 'number' &&
      typeof elRect.top === 'number'
    ) {
      return {
        left: left - elRect.left,
        top: top - elRect.top
      }
    }

    return { left, top }
  }

  setHandleElRect() {
    let { width, height, x, y } = this.rect
    const pos = this.getAdjustedPos(x, y)
    this.handleEl.style.left = `${pos.left}px`
    this.handleEl.style.top = `${pos.top}px`
    this.currentImgWidth = width
    this.currentImgHeight = height
    this.updateHandleElSize()
  }

  createResizeBtnEl() {
    const {
      imgResizeBtnSize,
      customResizeBtnInnerHTML,
      customDeleteBtnInnerHTML,
      customInnerElsAppendTo
    } = this.mindMap.opt

    const positionType = customInnerElsAppendTo ? 'absolute' : 'fixed'

    this.handleEl = document.createElement('div')
    this.handleEl.style.cssText = `
      pointer-events: none;
      position: ${positionType};
      display:none;
      background-size: cover;
      z-index: 2000;
    `
    this.handleEl.className = 'node-img-handle'

    const btnEl = document.createElement('div')
    btnEl.innerHTML = customResizeBtnInnerHTML || btnsSvg.imgAdjust
    btnEl.style.cssText = `
      position: absolute;
      right: 0;
      bottom: 0;
      pointer-events: auto;
      background-color: rgba(0, 0, 0, 0.3);
      width: ${imgResizeBtnSize}px;
      height: ${imgResizeBtnSize}px;
      display: flex;
      justify-content: center;
      align-items: center;
      cursor: nwse-resize;
    `
    btnEl.className = 'node-image-resize'

    btnEl.addEventListener('mouseenter', () => {
      this.clearHideTimer()
      this.showHandleEl()
    })
    btnEl.addEventListener('mouseleave', () => {
      if (this.isMousedown) return
      this.scheduleHideHandleEl()
    })
    btnEl.addEventListener('mousedown', e => {
      e.stopPropagation()
      e.preventDefault()
      this.onMousedown(e)
    })
    btnEl.addEventListener('mouseup', () => {
      setTimeout(() => {
        this.hideHandleEl()
        this.isAdjusted = false
      }, 0)
    })
    btnEl.addEventListener('click', e => {
      e.stopPropagation()
    })
    this.handleEl.appendChild(btnEl)

    const btnRemove = document.createElement('div')
    this.handleEl.prepend(btnRemove)
    btnRemove.className = 'node-image-remove'
    btnRemove.innerHTML = customDeleteBtnInnerHTML || btnsSvg.remove
    btnRemove.style.cssText = `
      position: absolute;
      right: 0;top:0;color:#fff;
      pointer-events: auto;
      background-color: rgba(0, 0, 0, 0.3);
      width: ${imgResizeBtnSize}px;
      height: ${imgResizeBtnSize}px;
      display: flex;
      justify-content: center;
      align-items: center;
      cursor: pointer;
    `
    btnRemove.addEventListener('mouseenter', () => {
      this.clearHideTimer()
      this.showHandleEl()
    })
    btnRemove.addEventListener('mouseleave', () => {
      if (this.isMousedown) return
      this.scheduleHideHandleEl()
    })
    btnRemove.addEventListener('click', async () => {
      let stop = false
      if (typeof this.mindMap.opt.beforeDeleteNodeImg === 'function') {
        stop = await this.mindMap.opt.beforeDeleteNodeImg(this.node)
      }
      if (!stop) {
        this.mindMap.execCommand('SET_NODE_IMAGE', this.node, { url: null })
        this.mindMap.emit('delete_node_img_from_delete_btn', this.node)
      }
    })

    const targetNode = customInnerElsAppendTo || document.body
    targetNode.appendChild(this.handleEl)
  }

  beforePluginRemove() {
    this.clearHideTimer()
    super.beforePluginRemove()
  }

  beforePluginDestroy() {
    this.clearHideTimer()
    super.beforePluginDestroy()
  }
}

NodeImgAdjustFixed.instanceName = 'nodeImgAdjust'
