# 超链接图标区分功能实现文档

## 概述

本文档记录了思维导图插件中超链接功能的两项改进：
1. 修复普通网址点击无法打开的问题
2. 实现不同类型超链接显示不同图标的功能

## 问题背景

### 问题一：普通网址点击无效

**现象**：在超链接对话框中输入普通网址（如 `https://example.com`）后，点击节点上的链接图标没有反应。

**原因分析**：
- `NodeHyperlink.vue` 中的 `handleHyperlink()` 方法只在输入框的 `@blur` 事件时调用
- 用户输入完整 URL 后直接点击"添加"按钮时，`blur` 事件可能不会触发
- `confirm()` 方法直接拼接 `protocol + '://' + link`
- 导致保存的链接变成 `https://https://example.com`（无效 URL）

**修复方案**：
在 `confirm()` 方法中，处理普通网址之前先调用 `handleHyperlink()` 确保协议被正确处理。

```javascript
// plugin/src/pages/Edit/components/NodeHyperlink.vue
async confirm() {
  if (this.activeType === 'hyperlink') {
    this.handleHyperlink()  // 添加这一行
    if (!this.link) {
      this.$root.$obsidianAPI.showTip(this.$t('nodeHyperlink.tip1'))
      return
    }
    const link =
      (this.protocol === 'none' ? '' : this.protocol + '://') + this.link
    // ...
  }
}
```

### 问题二：所有超链接图标相同

**现象**：三种类型的超链接（普通网址、Obsidian文件、本地文件）显示相同的链接图标，无法区分。

**原因分析**：
- 代码中定义了 `dynamicGetHyperlinkIcon` 配置项，但 simple-mind-map 库不支持该选项
- 库只支持静态的 `hyperlinkIcon` 配置

## 解决方案

### 1. 修改 simple-mind-map 库源码

修改 `node_modules/simple-mind-map/src/core/render/node/nodeCreateContents.js` 文件，添加对 `dynamicGetHyperlinkIcon` 的支持：

```javascript
// 创建超链接节点
function createHyperlinkNode() {
  const { hyperlink, hyperlinkTitle } = this.getData()
  if (!hyperlink) {
    return
  }
  const { customHyperlinkJump, hyperlinkIcon, dynamicGetHyperlinkIcon } = this.mindMap.opt

  // 支持动态获取图标
  let finalIcon, finalStyle
  if (typeof dynamicGetHyperlinkIcon === 'function') {
    const result = dynamicGetHyperlinkIcon(this, hyperlink, hyperlinkTitle)
    finalIcon = result.icon
    finalStyle = result.style || {}
  } else {
    finalIcon = hyperlinkIcon.icon
    finalStyle = hyperlinkIcon.style || {}
  }

  const iconSize = this.getNodeIconSize('hyperlinkIcon')
  const node = new SVG().size(iconSize, iconSize)
  const a = new A().to(hyperlink).target('_blank')
  a.node.addEventListener('click', e => {
    if (typeof customHyperlinkJump === 'function') {
      e.preventDefault()
      customHyperlinkJump(hyperlink, this, e)
    }
  })
  if (hyperlinkTitle) {
    node.add(SVG(`<title>${hyperlinkTitle}</title>`))
  }
  a.rect(iconSize, iconSize).fill({ color: 'transparent' })
  const iconNode = SVG(finalIcon || iconsSvg.hyperlink).size(iconSize, iconSize)
  this.style.iconNode(iconNode, finalStyle.color)
  a.add(iconNode)
  node.add(a)
  return {
    node,
    width: iconSize,
    height: iconSize
  }
}
```

### 2. 定义不同类型的图标

在 `plugin/src/config/icons.js` 中定义四种图标：

```javascript
// Obsidian 文件图标（文件夹样式）
export const obFileHyperlinkIcon = '<svg>...</svg>'

// 本地文件图标（档案盒样式）
export const localFileHyperlinkIcon = '<svg>...</svg>'

// 新建笔记图标（文件+加号，已弃用，改用 obFileHyperlinkIcon）
export const createdNoteIcon = '<svg>...</svg>'

// 普通网址图标（链接样式）
export const hyperlinkIcon = '<svg>...</svg>'
```

### 3. 实现动态图标选择逻辑

在 `plugin/src/pages/Edit/components/Edit.vue` 中配置 `dynamicGetHyperlinkIcon`：

```javascript
dynamicGetHyperlinkIcon: (node, link, linkTitle) => {
  const hyperlinkType = node.getData('hyperlinkType')

  // 新建笔记 - 使用文件夹图标
  if (hyperlinkType === 'createdNote') {
    return {
      icon: obFileHyperlinkIcon,
      style: {}
    }
  }

  // 普通网址（http/https 开头）- 使用链接图标
  if (isHyperlink(link)) {
    return {
      icon: hyperlinkIcon,
      style: {}
    }
  }

  // 文件路径 - 根据扩展名区分
  const isMarkdownFile = link.toLowerCase().endsWith('.md')
  return {
    icon: isMarkdownFile ? obFileHyperlinkIcon : localFileHyperlinkIcon,
    style: {}
  }
}
```

## 图标分类规则

| 链接类型 | 判断条件 | 图标样式 |
|---------|---------|---------|
| 普通网址 | `link` 以 `http://` 或 `https://` 开头 | 链接图标 |
| Obsidian 笔记 | `link` 以 `.md` 结尾 | 文件夹图标 |
| 新建笔记 | `hyperlinkType === 'createdNote'` | 文件夹图标 |
| 本地文件 | 其他文件路径（非 `.md`） | 档案盒图标 |

## 涉及的文件

1. **plugin/src/pages/Edit/components/NodeHyperlink.vue**
   - 修复 `confirm()` 方法中的协议处理问题

2. **plugin/src/pages/Edit/components/Edit.vue**
   - 添加 `dynamicGetHyperlinkIcon` 配置
   - 导入新的图标定义

3. **plugin/src/config/icons.js**
   - 添加 `localFileHyperlinkIcon` 图标定义

4. **node_modules/simple-mind-map/src/core/render/node/nodeCreateContents.js**
   - 修改 `createHyperlinkNode()` 函数支持动态图标

## 注意事项

1. **库源码修改**：对 `node_modules` 中的修改在重新安装依赖后会丢失，建议：
   - 使用 `patch-package` 工具保持修改
   - 或者 fork 库并发布自定义版本

2. **判断顺序**：`dynamicGetHyperlinkIcon` 中的判断顺序很重要：
   - 先判断 `hyperlinkType`（新建笔记）
   - 再判断 `isHyperlink`（普通网址）
   - 最后根据文件扩展名区分

3. **兼容性**：修改后的代码向后兼容，如果不提供 `dynamicGetHyperlinkIcon`，库会回退到静态的 `hyperlinkIcon` 配置。

## 版本记录

- **v0.1.10**: 修复普通网址点击无效的问题
- **v0.1.11**: 实现超链接图标区分功能
