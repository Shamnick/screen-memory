# Screen Memory

> 截图记忆库 · 把截过的内容，变成以后找得回来的信息。

[![状态](https://img.shields.io/badge/status-early%20development-orange.svg)](https://github.com/Shamnick/screen-memory)
[![Electron](https://img.shields.io/badge/Electron-33-2f3242?logo=electron&logoColor=9feaf9)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-18-20232a?logo=react&logoColor=61dafb)](https://react.dev/)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

每天都会有人截图。聊天记录、订单、地址、报错信息、课程内容和合同条款，常常只留在图片里。真正需要它们时，人们记得大概内容，却想不起文件名，也找不到图片藏在哪个文件夹。

**Screen Memory** 是一个本地优先的桌面截图记忆库。它会监控指定文件夹，读取截图里的文字，把图片变成可以搜索、收藏、备注和复制的资料。

## 已实现的功能

- 自动监控多个截图文件夹
- 新增、修改和删除文件自动同步索引
- 中文和英文 OCR 配置，支持 `chi_sim+eng`
- SQLite FTS5 全文搜索，支持 OCR 文字、文件名、关键词、前缀和短语
- 备注也可以参与搜索，并支持“今天、最近 7 天、最近 30 天”时间筛选
- 搜索结果按相关性排序，并高亮命中片段
- 缩略图缓存和原图预览
- 收藏重要截图，并单独查看收藏
- 给截图添加个人备注
- 一键复制识别文字、原始路径或打开原图
- 自动从 OCR 文字中提取链接、邮箱、电话号码和常见验证码
- 在详情页点击提取结果即可复制，整个提取过程只在本机运行
- 搜索框支持一键清空，也支持按 `Escape` 快速清除关键词
- 失败任务自动重试，可手动重新识别
- 本地数据库保存索引、收藏和备注
- 中文界面，大字体信息层级，适合长期使用

## 产品定位

截图不是问题，截图之后找不回来才是问题。

Screen Memory 不要求用户先给图片打标签，也不要求把文件移动到专用目录。只要把常用的截图目录交给它，后面直接搜索自己记得的内容就行。

## 快速开始

### 环境要求

- Node.js 18 或更高版本
- npm
- macOS、Windows 或 Linux

### 安装依赖

```bash
npm install
```

### 准备 OCR 语言包

中文 OCR 需要 Tesseract 的语言数据。第一次开发运行前执行：

```bash
npm run fetch:lang
```

也可以只下载指定语言：

```bash
npm run fetch:lang -- chi_sim eng
```

语言包会放在 `resources/tessdata/`，不会被 Git 提交。macOS、Windows 和 Linux 安装包命令会自动准备简体中文与英文语言包。自行运行 `electron-builder` 时，需要先运行 `npm run fetch:lang`。

### 启动开发环境

```bash
npm run dev
```

### 检查和构建

```bash
npm run typecheck
npm run lint
npm run build
```

构建桌面安装包（会自动准备简体中文和英文 OCR 语言包）：

```bash
npm run dist:mac
npm run dist:win
npm run dist:linux
```

## 使用方式

1. 启动 Screen Memory。如果电脑上有专用的 `Screenshots` 或 `Screenshot` 文件夹，会自动监控它；否则不会擅自扫描整个“图片”目录。
2. 打开“设置”，添加截图所在的文件夹。
3. 等待顶部索引状态完成。
4. 在搜索框输入 OCR 文字、文件名或备注，例如“租房押金”“订单号”或“connection refused”。
5. 点击截图查看原图、识别文字、收藏和备注。
6. 如果 OCR 文字中包含链接、邮箱、电话号码或验证码，可在“提取到的内容”区域直接点击复制。

截图原文件始终留在原位置。Screen Memory 只生成缩略图和本地索引。

## 技术结构

```text
src/
├── main/               # Electron 主进程、索引、OCR、SQLite、文件监控
├── preload/            # contextBridge 安全 API
├── renderer/           # React 截图库、搜索、详情和设置
└── shared/             # IPC 通道和跨进程类型
```

核心技术包括 Electron、React、TypeScript、SQLite FTS5、Tesseract.js、Sharp 和 chokidar。

## 隐私设计

- 默认不上传截图
- 默认不需要账号
- 原图只从本机读取
- 数据库、收藏和备注保存在本机用户目录
- 主进程负责文件访问，渲染进程通过受限的 preload API 调用
- 图片通过校验过的自定义协议加载，避免把任意本地路径暴露给页面

OCR 语言包可以在首次准备时从网络下载。完成下载后，识别过程可以离线运行。

## 当前限制

- 当前搜索主要依赖 OCR 文字、文件名和备注，暂未加入图像语义搜索
- 开发环境首次运行前需要准备 OCR 语言包，安装包构建命令会自动准备简体中文和英文语言包
- 移动端同步和自动识别订单字段还在后续路线中
- 项目仍处于早期开发阶段，数据结构后续可能继续迁移

## 后续路线

### v0.2

- 完善地址、订单号和更多业务字段的提取规则
- 相似截图和重复截图合并
- 更好的中文 OCR 预处理

### v0.3

- 可选的手机截图导入
- 语义搜索和相似内容推荐
- 敏感信息检测与预览打码
- 导出给医生、客服或同事的精选截图包

## 开源说明

项目使用 MIT License 发布。

仓库目前包含基于 MIT 协议的开源桌面应用基础代码，并在 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) 中保留来源和许可说明。Screen Memory 的产品名称、界面、中文体验和新增功能由本仓库维护。
