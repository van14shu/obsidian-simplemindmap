# Auto Commit

你需要执行以下步骤来自动提交代码：

## 步骤 1：分析代码变化

并行执行以下命令以收集信息：
1. 运行 `git status` 查看所有变更的文件
2. 运行 `git diff --cached` 查看已暂存的变更
3. 运行 `git diff` 查看未暂存的变更
4. 运行 `git log -3 --oneline` 查看最近的提交记录，了解项目的 commit 风格

## 步骤 2：生成 Commit 信息

根据变更内容，生成符合 Conventional Commits 规范的 commit 信息：

**格式要求：**
```
<type>(<scope>): <subject>

<body>

<footer>
```

**Type 类型（必填）：**
- `feat`: 新功能
- `fix`: 修复 Bug
- `docs`: 文档修改
- `style`: 代码格式调整（不影响代码运行）
- `refactor`: 重构（既不是新功能也不是修复 Bug）
- `perf`: 性能优化
- `test`: 测试相关
- `chore`: 构建过程、辅助工具、依赖更新等
- `build`: 构建系统或外部依赖的更改
- `ci`: CI 配置文件和脚本的更改

**Scope（可选）：**
- 表示影响的范围，如：`background`, `content-script`, `ui`, `config`, `core`, `clip`, `wordmark` 等
- 如果变更涉及多个模块，可以省略 scope 或使用 `*`

**Subject（必填）：**
- 简明扼要描述变更内容（建议不超过 50 个字符）
- 使用中文编写，首字母小写
- 结尾不加句号

**Body（可选）：**
- 详细描述变更的原因、方式和影响
- 可以分多行，每行不超过 72 个字符
- 使用中文编写

**Footer（可选）：**
- 关联的 Issue：`Closes #123` 或 `Refs #456`
- 破坏性变更：`BREAKING CHANGE: 描述`

**重要：不要在提交信息中包含以下内容：**
- 不要包含 "🤖 Generated with [Claude Code](https://claude.com/claude-code)" 等自动生成标记
- 不要包含 "Co-Authored-By: Claude" 等署名信息
- 不要在 commit 信息中提及工具或自动化过程

## 步骤 3：智能分析规则

根据文件路径和变更内容自动判断：

1. **新功能特征：**
   - 新增文件
   - 新增函数/类/组件
   - 添加新的配置项或功能模块

2. **修复特征：**
   - 修改现有逻辑处理 Bug
   - 修复错误的实现
   - 错误处理改进

3. **重构特征：**
   - 代码结构调整
   - 函数拆分或合并
   - 变量/函数重命名
   - 代码优化但不改变功能

4. **文档特征：**
   - README.md、CLAUDE.md 等文档文件
   - 注释的增删改

5. **配置/构建特征：**
   - package.json、webpack.config.js 等配置文件
   - .gitignore、.eslintrc 等

## 步骤 4：执行提交

1. 如果有未暂存的变更，先执行 `git add .` 添加所有变更
2. 使用生成的 commit 信息执行提交
3. 使用 HEREDOC 格式确保多行信息正确：
```bash
git commit -m "$(cat <<'EOF'
<生成的 commit 信息>
EOF
)"
```

## 注意事项

- **不要提交敏感信息**：如果发现 `.env`、`credentials.json` 等文件，警告用户
- **遵循项目风格**：参考最近的提交记录，保持风格一致
- **简洁但完整**：subject 要简洁，但如果变更复杂，需要在 body 中详细说明
- **必须使用中文**：所有提交信息必须使用中文编写
- **不跳过钩子**：不要使用 `--no-verify` 等参数
- **不要添加自动生成标记**：生成的提交信息中不要包含任何提及工具、脚本或自动化过程的内容

## 执行后

提交完成后，运行 `git log -1` 显示刚刚创建的提交，让用户确认。
