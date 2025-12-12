# 节点图片缩放/预览按钮交互优化（0.1.14）

## 背景
在编辑页中，节点图片支持：
- 悬浮显示图片操作按钮（缩小/放大；`Alt/Option + 单击` 删除）
- 双击图片进入预览（Viewer.js 工具栏提供放大/缩小等）

实际使用中，图片上的按钮存在明显可用性问题：鼠标一离开图片区域，按钮会立即消失；在部分环境下按钮还会“跑到很远的位置”，导致几乎无法点击。

## 问题现象
- 鼠标从图片移动到按钮的过程中触发 `mouseleave`，按钮立即隐藏，无法完成点击。
- 在 Obsidian 容器/自定义挂载容器存在 `transform` 等样式时，按钮定位严重偏移（远离图片）。

## 根因分析
图片操作按钮由 `simple-mind-map` 的 `NodeImgAdjust` 插件渲染：
- 使用 `position: fixed` + `rbox()`（视口坐标）进行定位。
- 当插件配置 `customInnerElsAppendTo` 将按钮挂载到自定义容器（本项目是 `editContainer`）时，若容器/祖先存在 `transform`，`fixed` 的参考系可能变为该容器而非视口，导致坐标体系不一致，出现偏移。
- 同时，图片 `mouseleave` 触发后立即隐藏按钮，没有留出“从图片移动到按钮”的可操作时间。

## 方案与实现
### 1) 修复定位偏移
当存在 `customInnerElsAppendTo` 时：
- 按钮容器改用 `position: absolute`（相对于自定义容器定位）。
- 通过 `handleElPositionOnCustomInnerElsAppendTo(left, top)` 将坐标从视口系转换为容器内坐标；若该回调不可用则使用 `mindMap.elRect` 兜底换算。

### 2) 优化悬浮交互（避免“移开就消失”）
- 在图片 `mouseleave` 后延迟 200ms 隐藏按钮。
- 鼠标进入按钮时取消隐藏计时，保证能顺利点击按钮。

### 3) 单击缩放（更符合“预览放大/缩小”的使用习惯）
- 右下角按钮：单击放大（约 `1.25x`）；拖拽仍可自定义调整尺寸。
- 右上角按钮：单击缩小（约 `0.8x`）；`Alt/Option + 单击` 执行删除图片（保留原能力）。

## 代码变更
- 新增：`plugin/src/plugins/NodeImgAdjustFixed.js`
  - 继承 `simple-mind-map` 的 `NodeImgAdjust`
  - 重写定位计算（`setHandleElRect`）
  - 自定义创建按钮元素时的定位方式（`createResizeBtnEl`）
  - 增加 hide 延时与取消逻辑
- 替换引用：`plugin/src/pages/Edit/components/Edit.vue`
  - `NodeImgAdjust` 从库内版本切换为本地修复版
- 版本号升级：
  - `manifest.json`：`0.1.13` -> `0.1.14`
  - `plugin/package.json`：`0.1.13` -> `0.1.14`

## 手动验证建议
1. 在编辑页创建/选择带图片的节点，鼠标移入图片：
   - 缩放按钮应贴近图片角落出现，且不应出现远距离偏移。
2. 鼠标从图片移动到按钮：
   - 按钮不应瞬间消失（允许完成点击）。
3. 单击按钮缩放图片：
   - 右下角按钮应放大图片，右上角按钮应缩小图片。
   - `Alt/Option + 单击` 右上角按钮应触发删除确认。
4. 画布缩放/平移后再次移入图片：
   - 按钮位置仍应与图片对齐。

## 安装/更新到 Obsidian（本地）
1. 在仓库内执行构建：`cd plugin && npm run build`
2. 将仓库根目录产物复制到 Vault 插件目录：
   - `main.js`
   - `styles.css`
   - `manifest.json`
3. 在 Obsidian 中重载插件或重启 Obsidian。
