import NodeImgAdjust from 'simple-mind-map/src/plugins/NodeImgAdjust.js'
import btnsSvg from 'simple-mind-map/src/svg/btns'
import { resizeImgSizeByOriginRatio } from 'simple-mind-map/src/utils/index'

export default class NodeImgAdjustFixed extends NodeImgAdjust {
  constructor({ mindMap }) {
    super({ mindMap })
    this.hideTimer = null
    this.pendingResizeBtnDown = null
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

  zoomNodeImage(step) {
    if (!this.node || !this.mindMap) return
    const { image, imageTitle, imageSize } = this.node.getData() || {}
    if (!image) return
    const curSize =
      typeof this.node.getImgShowSize === 'function'
        ? this.node.getImgShowSize()
        : null
    const curWidth = Number(curSize?.[0] ?? imageSize?.width) || 0
    const curHeight = Number(curSize?.[1] ?? imageSize?.height) || 0
    if (curWidth <= 0 || curHeight <= 0) return

    const opt = this.mindMap.opt || {}
    const minWidth = Number(opt.minImgResizeWidth) || 20
    const minHeight = Number(opt.minImgResizeHeight) || 20
    let maxWidth = Number(opt.maxImgResizeWidth) || 2000
    let maxHeight = Number(opt.maxImgResizeHeight) || 2000
    if (opt.maxImgResizeWidthInheritTheme) {
      maxWidth = Number(this.mindMap.getThemeConfig('imgMaxWidth')) || maxWidth
      maxHeight =
        Number(this.mindMap.getThemeConfig('imgMaxHeight')) || maxHeight
    }

    let newWidth = curWidth * step
    let newHeight = curHeight * step
    if (newWidth < minWidth) newWidth = minWidth
    if (newHeight < minHeight) newHeight = minHeight
    if (newWidth > maxWidth) newWidth = maxWidth
    if (newHeight > maxHeight) newHeight = maxHeight
    const [actWidth, actHeight] = resizeImgSizeByOriginRatio(
      curWidth,
      curHeight,
      newWidth,
      newHeight
    )

    this.mindMap.execCommand('SET_NODE_IMAGE', this.node, {
      url: image,
      title: imageTitle,
      width: actWidth,
      height: actHeight,
      custom: true
    })
    // 尺寸变化后旧 handle 的宽高会过时，直接隐藏，等待再次 hover 触发刷新
    this.hideHandleEl()
  }

  onNodeImgMousemove(node, img) {
    this.clearHideTimer()
    super.onNodeImgMousemove(node, img)
  }

  onNodeImgMouseleave() {
    if (this.isMousedown) return
    this.scheduleHideHandleEl()
  }

  onMousemove(e) {
    if (this.pendingResizeBtnDown && !this.isMousedown) {
      const dx = Math.abs(e.clientX - this.pendingResizeBtnDown.x)
      const dy = Math.abs(e.clientY - this.pendingResizeBtnDown.y)
      if (dx > 3 || dy > 3) {
        const downEvent = this.pendingResizeBtnDown.event
        this.pendingResizeBtnDown = null
        super.onMousedown(downEvent)
        super.onMousemove(e)
        return
      }
    }
    super.onMousemove(e)
  }

  onMouseup() {
    if (this.pendingResizeBtnDown && !this.isMousedown) {
      this.pendingResizeBtnDown = null
      this.zoomNodeImage(1.25)
      return
    }
    super.onMouseup()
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
      this.pendingResizeBtnDown = {
        x: e.clientX,
        y: e.clientY,
        event: e
      }
    })
    btnEl.addEventListener('mouseup', e => {
      e.stopPropagation()
      e.preventDefault()
      if (this.pendingResizeBtnDown && !this.isMousedown) {
        this.pendingResizeBtnDown = null
        this.zoomNodeImage(1.25)
      }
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
    btnRemove.addEventListener('click', async e => {
      e.stopPropagation()
      e.preventDefault()
      if (e.altKey) {
        let stop = false
        if (typeof this.mindMap.opt.beforeDeleteNodeImg === 'function') {
          stop = await this.mindMap.opt.beforeDeleteNodeImg(this.node)
        }
        if (!stop) {
          this.mindMap.execCommand('SET_NODE_IMAGE', this.node, { url: null })
          this.mindMap.emit('delete_node_img_from_delete_btn', this.node)
        }
        return
      }
      this.zoomNodeImage(0.8)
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
