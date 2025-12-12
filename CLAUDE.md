# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

这是一个 Obsidian 思维导图插件，基于 [simple-mind-map](https://github.com/wanglin2/mind-map) 库构建。插件允许用户在 Obsidian 中创建和编辑 `.smm.md` 格式的思维导图文件。

## 常用命令

```bash
# 进入 plugin 目录
cd plugin

# 安装依赖
npm install

# 开发模式（监听文件变化）
npm run dev

# 生产构建
npm run build

# 代码格式化
npm run format

# 代码检查
npm run lint
```

构建产物输出到根目录：`main.js` 和 `styles.css`。

## 架构概览

### 目录结构

```
├── manifest.json          # Obsidian 插件清单
├── plugin/
│   ├── main.js           # Obsidian 插件入口 (SimpleMindMapPlugin 类)
│   ├── SmmEditView.js    # 思维导图视图类 (继承 TextFileView)
│   ├── webpack.config.js # 构建配置
│   ├── ob/               # Obsidian 集成层
│   │   ├── constant.js   # 常量定义、默认设置
│   │   ├── Commands.js   # Obsidian 命令注册
│   │   ├── Menus.js      # 右键菜单
│   │   ├── SmmSettingTab.js  # 插件设置页
│   │   └── metadataAndMarkdown.js # 文件格式解析
│   ├── src/
│   │   ├── main.js       # Vue 应用初始化 (initApp, initPreviewModeApp)
│   │   ├── store.js      # Vuex 状态管理
│   │   ├── i18n.js       # Vue 国际化
│   │   ├── pages/Edit/   # 主编辑器 Vue 组件
│   │   ├── pages/PreviewMode/  # 预览模式组件
│   │   ├── config/       # 主题、图标、常量配置
│   │   └── lang/         # 思维导图内部多语言
│   └── locales/          # Obsidian 插件界面多语言 (i18next)
```

### 核心架构

1. **双层架构**：Obsidian 插件层 (`plugin/main.js`, `ob/`) + Vue 2 思维导图应用层 (`src/`)

2. **视图系统**：`SmmEditView` 继承 Obsidian 的 `TextFileView`，在其中挂载 Vue 应用

3. **通信机制**：Vue 应用通过 `app.$obsidianAPI` 调用 Obsidian API，通过 `app.$bus` 实现组件间事件通信

4. **文件格式**：`.smm.md` 文件包含 YAML 元数据、LZ-String 压缩的思维导图 JSON、压缩的图像数据

### 技术栈

- **前端框架**：Vue 2 + Vuex + Element UI
- **思维导图库**：simple-mind-map
- **构建工具**：Webpack 5
- **国际化**：vue-i18n (Vue 组件) + i18next (Obsidian 界面)
- **样式**：SCSS + Less

### 关键文件

- `plugin/ob/constant.js:29` - DEFAULT_SETTINGS 默认配置
- `plugin/SmmEditView.js` - 视图生命周期管理、保存逻辑
- `plugin/src/pages/Edit/Index.vue` - 主编辑器组件
- `plugin/src/pages/Edit/components/` - 工具栏、侧边栏等 UI 组件
