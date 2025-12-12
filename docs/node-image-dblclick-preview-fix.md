# 节点图片双击放大预览修复与预览模式支持（0.1.15）

## 概述
本次更新完善“节点图片双击放大预览”能力：
- 修复编辑模式下双击图片无法预览的问题（错误调用了不存在的 API）。
- 将同样的双击预览能力接入预览模式（PreviewMode）。
- 版本号升级：`0.1.14` -> `0.1.15`。

## 背景与问题
`simple-mind-map` 在节点图片的 SVG `<image>` 元素上绑定了 `dblclick`，并抛出事件 `node_img_dblclick`。

项目内已有 `NodeImgPreview` 组件用于监听该事件并调用 Viewer.js 弹窗预览，但实现中使用了 `node.getImageUrl()`：
- 当前依赖的 `simple-mind-map` 版本未提供 `getImageUrl()`，导致双击图片时可能报错或无响应。

此外，预览模式页面未挂载该组件，因此即使编辑模式可用，预览模式也无法双击预览。

## 方案与实现
### 1) 修复图片 URL 解析
双击时按以下顺序解析可预览的图片 URL：
1. 从节点数据取原始值：`node.getData('image')`
2. 使用渲染树的映射表解析：`mindMap.renderer.renderTree.data.imgMap[image]`
   - 兼容 Vault 相对路径映射为资源 URL
   - 兼容 `NodeBase64ImageStorage` 将 base64 存入 `imgMap` 并以 key 引用的场景
3. 若仍不是标准 URL（非 `http(s)`/`data:`），则使用 `obsidianAPI.getResourcePath(url)` 兜底解析

对应文件：
- `plugin/src/pages/Edit/components/NodeImgPreview.vue`

### 2) 预览模式接入双击预览
在预览模式页面挂载 `NodeImgPreview`，使 `mindMap` 在 PreviewMode 下也能监听 `node_img_dblclick` 并弹出 Viewer.js 预览。

对应文件：
- `plugin/src/pages/PreviewMode/Index.vue`

## 关键行为
- 仅对“节点上的图片”双击触发（事件来自图片元素的 `dblclick`），不会对普通节点双击造成影响。
- 在事件回调中执行 `stopPropagation` + `preventDefault`，避免与画布/节点其它双击行为冲突。

## 代码变更
- `plugin/src/pages/Edit/components/NodeImgPreview.vue`
  - 移除 `node.getImageUrl()` 调用
  - 新增基于 `imgMap` + `obsidianAPI.getResourcePath` 的 URL 解析
- `plugin/src/pages/PreviewMode/Index.vue`
  - 引入并挂载 `NodeImgPreview`
- 版本号升级
  - `manifest.json`：`0.1.14` -> `0.1.15`
  - `plugin/package.json`：`0.1.14` -> `0.1.15`

## 手动验证建议
1. 编辑模式：创建/选择带图片节点，双击图片
   - 应弹出 Viewer.js 预览，可缩放/旋转。
2. 图片来源覆盖：
   - Vault 内图片路径（相对路径）
   - 网络图片（`http(s)`）
   - base64 图片（或被 `NodeBase64ImageStorage` 转为 key 的图片）
3. 预览模式：打开 PreviewMode 后双击节点图片
   - 同样应弹出 Viewer.js 预览。

## 安装/更新到 Obsidian（本地）
1. 构建：`cd plugin && npm run build`
2. 将仓库根目录产物复制到 Vault 插件目录（与 `manifest.json` 同目录）：
   - `main.js`
   - `styles.css`
   - `manifest.json`
3. 在 Obsidian 中重载插件或重启 Obsidian。

