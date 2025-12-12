# 新建笔记功能技术文档

## 功能概述

在思维导图节点上右键点击，选择"新建笔记"菜单项，可以快速创建一个与该节点关联的 Markdown 笔记文件。

### 功能特性

- 弹窗输入文件名（默认填充节点文本）
- 新笔记创建在思维导图文件的同级目录
- 新笔记开头自动添加返回思维导图的链接
- 节点自动关联新建的笔记（显示专属图标）
- 创建后自动在新标签页打开笔记
- 点击节点上的图标可跳转到关联的笔记

---

## 实现架构

```
用户右键点击节点
       ↓
Contextmenu.vue (菜单项)
       ↓
$prompt 弹窗输入文件名
       ↓
SmmEditView.js (createNoteForNode API)
       ↓
Obsidian Vault API 创建文件
       ↓
node.setHyperlink() + node.setData({hyperlinkType})
       ↓
Edit.vue (dynamicGetHyperlinkIcon 显示图标)
       ↓
点击图标 → customHyperlinkJump → openFile
```

---

## 修改的文件清单

| 文件路径 | 修改内容 |
|---------|----------|
| `plugin/src/pages/Edit/components/Contextmenu.vue` | 添加菜单项 + exec 处理逻辑 |
| `plugin/SmmEditView.js` | 添加 `createNoteForNode()` 和 `getCurrentFileLinkText()` API |
| `plugin/src/pages/Edit/components/Edit.vue` | 修改 `dynamicGetHyperlinkIcon` 和 `customHyperlinkJump` |
| `plugin/src/config/icons.js` | 添加 `createdNoteIcon` 图标 |
| `plugin/src/lang/zh_cn.js` | 添加中文翻译 |
| `plugin/src/lang/en_us.js` | 添加英文翻译 |
| `plugin/src/main.js` | 注册 `Vue.prototype.$prompt` |

---

## 核心代码实现

### 1. 菜单项定义 (Contextmenu.vue)

**模板部分：**
```html
<div class="item" @click="exec('CREATE_NOTE')">
  <span class="name">{{ $t('contextmenu.createNote') }}</span>
</div>
```

**exec 方法处理：**
```javascript
case 'CREATE_NOTE':
  {
    // 保存节点引用（重要：$prompt 是异步的，hide() 会清空 this.node）
    const currentNode = this.node
    const nodeText = currentNode.getData('text') || ''
    const defaultName = getTextFromHtml(nodeText).trim() || 'untitled'

    this.$prompt(
      this.$t('contextmenu.createNotePrompt'),
      this.$t('contextmenu.createNote'),
      {
        inputValue: defaultName,
        inputPlaceholder: this.$t('contextmenu.createNotePlaceholder'),
        confirmButtonText: this.$t('dialog.confirm'),
        cancelButtonText: this.$t('dialog.cancel')
      }
    )
      .then(async ({ value }) => {
        if (!value || !value.trim()) return

        // 生成返回链接
        const backLink = this.$root.$obsidianAPI.getCurrentFileLinkText()
        const backLinkContent = backLink ? `来自: ${backLink}\n\n` : ''

        // 创建文件
        const result = await this.$root.$obsidianAPI.createNoteForNode(
          value.trim(),
          backLinkContent
        )

        if (result) {
          // 设置超链接
          currentNode.setHyperlink(result.link, result.linkText)
          // 标记为新建笔记类型（用于区分图标）
          currentNode.setData({ hyperlinkType: 'createdNote' })
          // 在新标签页打开
          this.$root.$obsidianAPI.openFile(result.filePath, true)
        } else {
          this.$message.error(this.$t('contextmenu.createNoteFailed'))
        }
      })
      .catch(() => {})
  }
  break
```

### 2. Obsidian API (SmmEditView.js)

**createNoteForNode 方法：**
```javascript
createNoteForNode: async (fileName, backLinkContent) => {
  try {
    // 获取当前文件所在目录
    const currentFilePath = this.file.path
    const lastSlashIndex = currentFilePath.lastIndexOf('/')
    const folderPath = lastSlashIndex > 0
      ? currentFilePath.substring(0, lastSlashIndex)
      : ''

    // 处理文件名非法字符
    const sanitizedName = fileName.replace(/[\\/:*?"<>|]/g, '_').trim()
    if (!sanitizedName) return null

    // 生成完整路径，处理文件名冲突
    let finalName = `${sanitizedName}.md`
    let fullPath = folderPath ? `${folderPath}/${finalName}` : finalName
    let counter = 1
    while (await this.app.vault.adapter.exists(fullPath)) {
      finalName = `${sanitizedName}_${counter}.md`
      fullPath = folderPath ? `${folderPath}/${finalName}` : finalName
      counter++
    }

    // 创建文件并获取文件对象
    const newFile = await this.app.vault.create(fullPath, backLinkContent)

    // 生成 Markdown 链接
    const linkText = this.app.fileManager.generateMarkdownLink(
      newFile,
      this.file?.path || ''
    )

    return {
      filePath: newFile.path,
      link: newFile.path,
      linkText
    }
  } catch (error) {
    console.error('createNoteForNode error:', error)
    return null
  }
}
```

**getCurrentFileLinkText 方法：**
```javascript
getCurrentFileLinkText: () => {
  if (!this.file) return null
  return this.app.fileManager.generateMarkdownLink(this.file, this.file.path)
}
```

### 3. 图标区分 (Edit.vue)

**dynamicGetHyperlinkIcon 方法：**
```javascript
dynamicGetHyperlinkIcon: (node, link, linkTitle) => {
  const hyperlinkType = node.getData('hyperlinkType')

  // 优先检查 hyperlinkType
  if (hyperlinkType === 'createdNote') {
    return {
      icon: createdNoteIcon,  // 文件+号图标
      style: {}
    }
  } else if (!isHyperlink(link) && isObLinkText(linkTitle)) {
    return {
      icon: obFileHyperlinkIcon,  // 文件夹图标
      style: {}
    }
  } else {
    return {
      icon: hyperlinkIcon,  // 链接图标
      style: {}
    }
  }
}
```

**customHyperlinkJump 方法：**
```javascript
customHyperlinkJump: (link, node, e) => {
  const linkTitle = node.getData('hyperlinkTitle') || ''
  const hyperlinkType = node.getData('hyperlinkType')

  if (link) {
    // 判断是否为 Obsidian 文件链接
    const isObLink = hyperlinkType === 'createdNote' ||
                     (!isHyperlink(link) && isObLinkText(linkTitle))

    if (isObLink) {
      // e 可能为 undefined，需要安全检查
      const isNewTab = e ? (e.ctrlKey || e.metaKey) : true
      this.$root.$obsidianAPI.openFile(link, isNewTab)
    } else {
      this.$root.$obsidianAPI.openWebLink(link)
    }
  }
}
```

### 4. 新图标定义 (icons.js)

```javascript
// 新建笔记图标（文件带加号）
export const createdNoteIcon = '<svg viewBox="0 0 1024 1024" ...>...</svg>'
```

### 5. 国际化文本

**zh_cn.js:**
```javascript
contextmenu: {
  // ...
  createNote: '新建笔记',
  createNotePrompt: '请输入笔记文件名',
  createNotePlaceholder: '文件名（不含.md后缀）',
  createNoteFailed: '创建笔记失败'
}
```

**en_us.js:**
```javascript
contextmenu: {
  // ...
  createNote: 'Create Note',
  createNotePrompt: 'Enter note file name',
  createNotePlaceholder: 'File name (without .md extension)',
  createNoteFailed: 'Failed to create note'
}
```

### 6. Vue $prompt 注册 (main.js)

```javascript
import { MessageBox } from 'element-ui'

Vue.prototype.$confirm = MessageBox.confirm
Vue.prototype.$prompt = MessageBox.prompt  // 新增
```

---

## 关键技术点

### 1. 异步回调中的节点引用

由于 `$prompt` 是异步操作，而 `exec()` 方法最后会调用 `this.hide()` 清空 `this.node`，必须在调用 `$prompt` 前保存节点引用：

```javascript
const currentNode = this.node  // 保存引用
this.$prompt(...).then(async () => {
  currentNode.setHyperlink(...)  // 使用保存的引用
})
```

### 2. 文件创建后立即获取链接

使用 `vault.create()` 返回的文件对象直接生成链接，而不是通过 `getFileByPath()` 查找，避免缓存延迟问题：

```javascript
const newFile = await this.app.vault.create(fullPath, content)
const linkText = this.app.fileManager.generateMarkdownLink(newFile, ...)
```

### 3. 链接类型区分

通过 `node.setData({ hyperlinkType: 'createdNote' })` 标记链接类型，在图标显示和点击跳转时优先检查此属性，避免依赖 `linkText` 格式判断：

```javascript
const hyperlinkType = node.getData('hyperlinkType')
if (hyperlinkType === 'createdNote') {
  // 新建笔记逻辑
}
```

### 4. 事件对象安全检查

`customHyperlinkJump` 的事件参数 `e` 可能为 `undefined`，需要安全检查：

```javascript
const isNewTab = e ? (e.ctrlKey || e.metaKey) : true
```

---

## 数据结构

节点创建笔记后的数据结构：

```javascript
node.data = {
  text: '节点文本',
  hyperlink: 'folder/note.md',           // 文件路径
  hyperlinkTitle: '[[folder/note.md]]',  // Markdown 链接格式
  hyperlinkType: 'createdNote',          // 链接类型标记
  // ... 其他属性
}
```

---

## 图标类型对照

| 链接类型 | hyperlinkType | 图标 |
|---------|---------------|------|
| 新建笔记 | `'createdNote'` | 文件+号 (createdNoteIcon) |
| Obsidian 文件 | - | 文件夹 (obFileHyperlinkIcon) |
| 网页链接 | - | 链接 (hyperlinkIcon) |
