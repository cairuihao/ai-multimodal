/**
 * 给容器添加防删除水印
 * - 半透明倾斜文字，铺满容器且不拦截点击
 * - MutationObserver 监听删除/改样式，100ms 内自动恢复
 * - 窗口尺寸变化时重新应用布局
 *
 * @param {HTMLElement} container 目标容器（会自动设置 position: relative）
 * @param {object} options 配置
 * @param {string} [options.text] 主文字
 * @param {string} [options.username] 用户名（显示在第二行）
 * @param {string} [options.color] 文字颜色
 * @param {number} [options.fontSize] 字号
 * @param {number} [options.density] 密度，越大越密
 * @param {number} [options.angle] 倾斜角度
 * @param {number} [options.zIndex] 层级
 * @returns {{ destroy: () => void, refresh: () => void }}
 */
export const createWatermark = (container, options = {}) => {
  if (!container) return { destroy: () => {}, refresh: () => {} }

  const {
    text = '智能汇 AI',
    username = '',
    color = 'rgba(43, 39, 36, 0.09)',
    fontSize = 14,
    density = 1,
    angle = -24,
    zIndex = 9
  } = options

  // 密度 → 平铺间距
  const gapX = Math.max(80, Math.round(220 / density))
  const gapY = Math.max(60, Math.round(150 / density))

  // 生成一张平铺用的水印图
  const buildTile = () => {
    const dpr = window.devicePixelRatio || 1
    const canvas = document.createElement('canvas')
    canvas.width = gapX * dpr
    canvas.height = gapY * dpr
    const ctx = canvas.getContext('2d')
    ctx.scale(dpr, dpr)
    ctx.translate(gapX / 2, gapY / 2)
    ctx.rotate((angle * Math.PI) / 180)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = color
    ctx.font = `600 ${fontSize}px -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif`
    ctx.fillText(text, 0, username ? -fontSize * 0.55 : 0)
    if (username) {
      ctx.font = `400 ${fontSize - 2}px -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif`
      ctx.fillText(username, 0, fontSize * 0.95)
    }
    return canvas.toDataURL('image/png')
  }

  const tile = buildTile()
  const overlay = document.createElement('div')
  overlay.dataset.watermark = '1'

  const originalPosition = container.style.position
  if (getComputedStyle(container).position === 'static') {
    container.style.position = 'relative'
  }

  // 关键样式用 !important，避免被外部样式覆盖
  const applyStyle = () => {
    if (overlay.parentNode !== container) container.appendChild(overlay)
    const styles = {
      position: 'absolute',
      top: '0',
      right: '0',
      bottom: '0',
      left: '0',
      'pointer-events': 'none',
      'z-index': String(zIndex),
      'background-image': `url(${tile})`,
      'background-repeat': 'repeat',
      'background-size': `${gapX}px ${gapY}px`,
      'background-position': '0 0',
      opacity: '1',
      visibility: 'visible',
      display: 'block',
      'user-select': 'none'
    }
    Object.entries(styles).forEach(([key, value]) => {
      overlay.style.setProperty(key, value, 'important')
    })
  }

  applyStyle()

  let timer = null
  let restoring = false

  const restore = () => {
    if (restoring) return
    restoring = true
    applyStyle()
    // 清掉自身修改触发的监听记录，避免循环
    observer.takeRecords()
    restoring = false
  }

  // 防抖 100ms：删除节点、改 style、改 class 都会触发恢复
  const scheduleRestore = () => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(restore, 100)
  }

  const observer = new MutationObserver(scheduleRestore)
  observer.observe(container, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['style', 'class', 'data-watermark']
  })

  window.addEventListener('resize', scheduleRestore, { passive: true })

  return {
    refresh: restore,
    destroy: () => {
      if (timer) clearTimeout(timer)
      observer.disconnect()
      window.removeEventListener('resize', scheduleRestore)
      overlay.remove()
      if (!originalPosition) container.style.position = ''
      else container.style.position = originalPosition
    }
  }
}
