# Vault 图片路径显示修复

## 问题描述

当用户从 Obsidian Vault 选择图片插入到思维导图节点后，节点无法正确显示图片，控制台报错：

```
GET app://obsidian.md/1000_assets/imgs/file1765542303119.png net::ERR_FILE_NOT_FOUND
```

图片文件在本地路径确实存在，但浏览器请求的 URL 格式不正确。

## 问题分析

### 根本原因

1. **路径存储方式**：当从 Vault 选择图片时，存储到节点的是 **Vault 相对路径**（如 `1000_assets/imgs/file.png`）

2. **simple-mind-map 库的图片渲染机制**：
   ```javascript
   // nodeCreateContents.js
   function createImgNode() {
     let img = this.getData('image')
     // 尝试从 imgMap 映射中查找转换后的路径
     img = (this.mindMap.renderer.renderTree.data.imgMap || {})[img] || img
     // 使用 img 加载图片
     const node = new SVGImage().load(img)
   }
   ```

3. **imgMap 未被正确使用**：
   - `imgMap` 机制原本设计用于导出时存储 base64 图片
   - 实时渲染时没有构建 Vault 路径到资源路径的映射
   - 导致 Vault 相对路径被直接用于请求，产生错误的 URL

4. **transformImageUrl 配置未生效**：
   - 虽然在 MindMap 初始化时配置了 `transformImageUrl` 回调
   - 但 simple-mind-map 库内部并没有调用这个配置

### 对象引用问题

- `this.mindMapData.root.data.imgMap` 和 `mindMap.renderer.renderTree.data.imgMap` 是**不同的对象引用**
- MindMap 初始化时会复制数据，之后对 `mindMapData` 的修改不会反映到 `renderTree.data`

## 解决方案

### 核心思路

利用 simple-mind-map 库的 `imgMap` 机制，在图片渲染前将 Vault 相对路径映射到完整的 Obsidian 资源路径。

### 实现步骤

#### 1. 添加 buildImgMap 方法

在 `Edit.vue` 中添加方法，遍历所有节点构建图片路径映射：

```javascript
// 构建图片路径映射
buildImgMap() {
  const root = this.mindMapData?.root
  if (!root) return

  const imgMap = root.data.imgMap || {}
  dfsTraverse(root, node => {
    const image = node.data?.image
    if (image && !isNormalUrl(image) && !imgMap[image]) {
      const resourcePath = this.$root.$obsidianAPI.getResourcePath(image)
      if (resourcePath) {
        imgMap[image] = resourcePath
      }
    }
  })
  root.data.imgMap = imgMap

  // 同步更新到 mindMap 的 renderTree（如果已初始化）
  const renderTreeData = this.mindMap?.renderer?.renderTree?.data
  if (renderTreeData) {
    renderTreeData.imgMap = imgMap
  }
}
```

#### 2. 添加 updateImgMapForPath 方法

用于动态插入图片时更新单个路径映射：

```javascript
// 更新单个图片路径到 imgMap
updateImgMapForPath(vaultPath, resourcePath) {
  if (!vaultPath || !resourcePath) return

  const renderTreeData = this.mindMap?.renderer?.renderTree?.data
  if (renderTreeData) {
    const imgMap = renderTreeData.imgMap || {}
    imgMap[vaultPath] = resourcePath
    renderTreeData.imgMap = imgMap
  }
}
```

#### 3. 在关键时机调用 buildImgMap

| 时机 | 方法 | 说明 |
|------|------|------|
| 初始加载 | `getData()` | 加载文件数据后立即构建映射 |
| 动态设置数据 | `setData()` | 导入/重置数据时重建映射 |
| 数据更新 | `updateMindMapData()` | root 数据变化时重建映射 |

#### 4. 修改图片插入逻辑

在以下位置，调用 `setImage()` 之前先更新 imgMap：

**NodeImage.vue - confirm() 方法：**
```javascript
// 如果是 Vault 路径，先更新 imgMap
if (img && !isNormalUrl(img) && this.activeNodes.length > 0) {
  const mindMap = this.activeNodes[0].mindMap
  const renderTreeData = mindMap?.renderer?.renderTree?.data
  if (renderTreeData) {
    const imgMap = renderTreeData.imgMap || {}
    if (!imgMap[img]) {
      imgMap[img] = this.$root.$obsidianAPI.getResourcePath(img)
    }
    renderTreeData.imgMap = imgMap
  }
}
```

**Edit.vue - handleNodePasteImg 配置：**
```javascript
handleNodePasteImg: async imgFile => {
  const url = await this.$root.$obsidianAPI.saveFileToVault(file)
  const resourcePath = this.$root.$obsidianAPI.getResourcePath(url)
  // 更新 imgMap
  this.updateImgMapForPath(url, resourcePath)
  // ...
}
```

**Edit.vue - insertDragDataToNode 方法：**
```javascript
if (/\.(jpg|jpeg|png|gif|webp)$/.test(fileUrl)) {
  const viewUrl = this.$root.$obsidianAPI.getResourcePath(fileUrl)
  // 更新 imgMap
  this.updateImgMapForPath(fileUrl, viewUrl)
  // ...
}
```

## 修改文件清单

| 文件 | 修改内容 |
|------|----------|
| `plugin/src/pages/Edit/components/Edit.vue` | 添加 `buildImgMap()`、`updateImgMapForPath()` 方法；修改 `getData()`、`setData()`、`updateMindMapData()`、`handleNodePasteImg`、`insertDragDataToNode` |
| `plugin/src/pages/Edit/components/NodeImage.vue` | 修改 `confirm()` 方法，在设置图片前更新 imgMap |

## 数据流程图

```
用户选择图片
     │
     ▼
┌─────────────────────┐
│  获取 Vault 相对路径  │  例如: 1000_assets/imgs/file.png
└─────────────────────┘
     │
     ▼
┌─────────────────────┐
│  调用 getResourcePath │  转换为完整资源路径
└─────────────────────┘
     │
     ▼
┌─────────────────────┐
│  更新 imgMap 映射    │  imgMap[vaultPath] = resourcePath
└─────────────────────┘
     │
     ▼
┌─────────────────────┐
│  调用 setImage()     │  存储 Vault 相对路径到节点数据
└─────────────────────┘
     │
     ▼
┌─────────────────────┐
│  触发节点重新渲染    │
└─────────────────────┘
     │
     ▼
┌─────────────────────┐
│  createImgNode()    │  从 imgMap 获取完整路径
└─────────────────────┘
     │
     ▼
┌─────────────────────┐
│  正确加载图片        │
└─────────────────────┘
```

## 关键 API

### Obsidian API

```javascript
// 将 Vault 相对路径转换为浏览器可访问的资源 URL
this.app.vault.adapter.getResourcePath(vaultPath)
// 返回类似: app://local/...?... 的完整 URL
```

### simple-mind-map imgMap 机制

```javascript
// imgMap 存储在根节点数据中
mindMap.renderer.renderTree.data.imgMap = {
  'path/to/image.png': 'app://local/...',
  // ...
}

// 渲染时自动查找映射
img = (imgMap || {})[img] || img
```

## 注意事项

1. **对象引用**：必须同时更新 `mindMapData.root.data.imgMap` 和 `renderTree.data.imgMap`
2. **时序问题**：必须在 `setImage()` 调用之前更新 imgMap，否则渲染时找不到映射
3. **URL 判断**：使用 `isNormalUrl()` 判断是否需要转换（HTTP/HTTPS/data: URL 不需要）
4. **导出兼容**：imgMap 中存储的资源路径仅用于实时渲染，导出时会转换为 base64

## 版本信息

- 修复版本：0.1.12
- 修复日期：2024-12-12
