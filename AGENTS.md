# Repository Guidelines

## 项目结构与模块组织
- 根目录的 `main.js`、`manifest.json`、`styles.css` 为已构建的 Obsidian 插件产物；开发代码集中在 `plugin/`。
- `plugin/src`：Vue 2 组件与业务逻辑（`components/`、`pages/`、`mixins/`、`store.js`、`utils/`、`config/`、`style/`）；`assets/` 存放图标、图片。
- `plugin/locales` 与 `plugin/lang` 提供多语言文案；`docs/` 记录特性说明；`scripts/` 存放构建辅助脚本（如生成节点图片列表）。
- 思维导图文件遵循 `*.smm.md` 命名，内含元数据、压缩后的导图与图片数据。

## 构建、测试与本地开发
- 首次安装：`cd plugin && npm install`。
- 开发热编译：`npm run dev`（在 `plugin/` 内执行，产物输出到仓库根目录，便于直接拷贝到 Obsidian 插件目录）。
- 生产构建：`npm run build`（压缩 JS/CSS，移除 `console.log`）。
- 代码质量：`npm run lint` 使用 `eslint` + `plugin:vue/essential` 检查；`npm run format` 使用 Prettier 统一风格。
- 资源辅助：`npm run createNodeImageList` 更新节点图片清单。
- 手工验证：将根目录产物与 `manifest.json` 放入 Vault 的 `.obsidian/plugins/obsidian-simple-mind-map`，重启或重新加载插件后进行功能回归。

## 代码风格与命名约定
- 使用 2 空格缩进、单引号、尾部分号与 Prettier 默认格式；提交前运行 `npm run format && npm run lint`。
- Vue 组件目录与文件保持 PascalCase（如 `ImgUpload/index.vue`），通用函数与 store/mixin 使用 camelCase。
- 样式文件使用 `.less` 或 `.scss`，与组件同名存放；避免在产物文件（根目录 `main.js`/`styles.css`）直接修改。
- MindMap 相关配置、默认结构在 `plugin/src/config` 中集中维护，新增配置时保持键名清晰、可序列化。

## 测试与验证指南
- 当前无自动化测试框架；提交前至少完成：主要交互路径的手动走查（节点增删改、导入导出、保存并更新图像、大纲模式切换），以及常用主题/结构的切换验证。
- 若改动涉及文件读写或国际化，需在至少一种非中文语言下快速检查文案与布局。

## 提交与 PR 规范
- 推荐 `type(scope): summary` 样式（示例：`feat(core): 添加节点创建笔记`，`fix(edit): 修复新建节点定位`）；可用中英双语，但保持简短。
- PR 描述需包含变更目的、主要修改点、手动验证步骤/截图（UI 相关必需），并标注关联 issue。
- 优先小粒度 PR，确保 `npm run build` 可通过后再合入；涉及协议或格式变更时更新 `README`/`Help_zh.md`/`manifest.json` 中的相关说明与版本信息。
