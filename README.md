# Keepsake · 我们仨

Keepsake 是一个面向一家人的家庭记忆站，用于长期保存旅行照片、Bilibili 视频、生活文章和家庭日常。

项目以安静的阅读体验、响应式相册和 uniCloud 云端媒体为核心，目前同时支持卡片与时间轴两种浏览方式。

## 核心能力

- 首页展示相册数量、精选相册、旅行影像和最新文章
- 相册采用“全部显示后台设置的封面、进入后显示照片”的两级浏览
- 相册与文章支持卡片、时间轴两种布局
- 管理后台支持相册、周年照片、文章、视频和 Banner 的编辑
- 后台可设置相册封面、调整照片顺序，并同步维护云数据库与云存储
- 相册支持云存储一致性检查、重复文件保护和永久删除确认
- 图片加载提供百分比进度动画，内容接口每次进入都读取最新数据
- Bilibili 官方播放器嵌入，不在项目中存储视频文件
- Markdown 文章系统与中英文界面
- 亮暗主题、移动端导航、PWA 安装和离线缓存
- 相册收藏与浏览偏好保存在浏览器本地

## 架构

```text
Browser
  ↓
Nuxt pages + public media API + CMS API
  ↓
uniCloud database + keepsake-cms cloud function
  ├─ keepsake_albums
  ├─ keepsake_videos
  ├─ keepsake_stories
  └─ keepsake_banners
  ↓
uniCloud cloud storage + CDN
```

前端通过 Nuxt 服务端接口读取云数据库。照片和封面 URL 全部指向 uniCloud CDN；仓库同时保留一份云 URL 快照，数据库短暂不可用时页面也不会退回本地磁盘。

首页和相册接口使用 `no-store`，不会沿用旧的 SWR 页面缓存。后台修改相册后，下一次进入首页或展厅会重新查询云数据库。

部署时需要在服务端环境变量中配置 `NUXT_UNICLOUD_SPACE_ID`、`NUXT_UNICLOUD_CLIENT_SECRET` 和 `NUXT_UNICLOUD_ENDPOINT`，并把 `uniCloud-aliyun/cloudfunctions/keepsake-cms` 部署到对应服务空间。

## 技术栈

| 技术 | 职责 |
| --- | --- |
| Nuxt 4 | 路由、服务端接口、SSR 和生产构建 |
| Vue 3 | 页面组件与交互状态 |
| TypeScript | 数据类型和编译期检查 |
| Tailwind CSS 4 | 响应式布局与视觉系统 |
| Nuxt Content | Markdown 文章解析 |
| Nuxt i18n | 中文和英文界面切换 |
| Pinia | 主题、收藏和视图偏好 |
| uniCloud | 云数据库、云存储和 CDN |
| Ant Design Vue | 管理后台表单、表格与编辑抽屉 |
| Reka UI | 无障碍菜单、灯箱和视频弹窗 |
| Motion for Vue | 首页进场动画 |
| Vite PWA | PWA 安装和资源缓存 |
| Vitest | 媒体规则与内容测试 |

## 媒体与内容模型

- 每本相册有独立的 `keepsake/albums/<slug>/` 云存储目录
- 相册、照片列表、文章、视频索引和 Banner 分别保存在四张 `keepsake_*` 集合
- `keepsake_albums.cover` 保存后台选择的封面，展厅优先使用该字段；封面失效时才回退到第一张照片
- 周年照片作为固定标识 `years` 的相册保存在 `keepsake/albums/years/`
- 阿里云客户端不能直接删除云文件，删除操作统一通过 `keepsake-cms` 云函数执行
- 首页横幅、视频封面和文章封面使用独立的云存储对象
- Bilibili 视频只保存 BV 编号，视频封面保存在 uniCloud

## 环境

```text
Node.js ^24.15.0
npm >= 10
```

推荐使用 Node.js `24.18.0`。

## 开发

```bash
npm install
npm run dev
```

默认地址：

```text
http://localhost:3200
```

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 本地开发 |
| `npm run build` | 生产构建 |
| `npm run lint` | ESLint |
| `npm run typecheck` | Vue/TypeScript 检查 |
| `npm test` | 自动化测试 |

## 部署

Nuxt 服务端负责查询 uniCloud 数据库并返回页面数据，云存储提供图片和 CDN 访问。将以下变量配置到部署平台：

```text
NUXT_UNICLOUD_SPACE_ID
NUXT_UNICLOUD_CLIENT_SECRET
NUXT_UNICLOUD_ENDPOINT
```

不要把 ClientSecret 提交进 Git。仓库内的 `.env.local` 已被忽略。

云函数部署目录：

```text
uniCloud-aliyun/cloudfunctions/keepsake-cms
```

根项目的 `manifest.json` 提供 HBuilderX 识别所需的 AppID；部署后应在后台执行一次照片删除和一致性检查，确认数据库与云存储同步正常。

## 安全要求

- 不通过隐藏链接保护家庭照片
- 数据库与对象存储密钥不得进入浏览器
- 媒体访问必须经过服务端鉴权或短时效签名
- ClientSecret 仅保存在部署平台的服务端环境变量中
- 共用设备上谨慎使用 PWA 离线缓存
- 原图、数据库和配置需要独立备份

## 质量状态

已配置并通过：

- ESLint
- Vue 与 TypeScript 类型检查
- 相册命名规则测试
- Bilibili 视频信息检查
- Nuxt 生产构建
- 首页与展厅内容接口的 `no-store` 行为
- 数据库封面与展厅封面一致性检查

## 演进重点

下一阶段重点是完善后台权限、操作审计、数据备份与恢复，并继续保证云数据库、云存储和页面展示之间的一致性。
