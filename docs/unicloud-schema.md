# Keepsake uniCloud 数据结构

数据库集合统一使用 `keepsake_` 前缀：

| 集合 | 用途 | 关键字段 |
| --- | --- | --- |
| `keepsake_albums` | 相册、封面及照片 URL | `title`、`date`、`cover`、`list`、`photos` |
| `keepsake_videos` | Bilibili 影像索引 | `bvid`、`cover_url`、`title`、`date` |
| `keepsake_stories` | Markdown 文本故事 | `slug`、`title`、`content_markdown`、`cover_url` |
| `keepsake_banners` | 首页横幅和关于页固定图片 | `usage`、`image_url`、`storage_key` |

`cover` 保存后台选定的封面 CDN 地址，展厅和首页必须优先读取该字段。只有封面缺失或文件失效时，页面才回退到第一张照片。

`list` 保存完整的云存储 CDN 地址数组，`photos` 保存对象键、尺寸、文件名和周年标签等元数据。正常情况下两者应保持相同的照片顺序和数量。

照片对象键遵循以下规则：

```text
keepsake/albums/<album-slug>/<001>.jpg
keepsake/banners/<hero-file>.jpg
keepsake/about/<001>.jpg
keepsake/journeys/<cover-01>.jpg
keepsake/stories/<YYYY-MM-DD>.jpg
```

生成数据：

```bash
node scripts/generate-unicloud-content.mjs
```

生成结果：

- `uniCloud-aliyun/database/db_init.json`
- `.generated/unicloud/upload-manifest.json`

Schema 默认公开读取，写入权限关闭。图片、文章和相册数据应通过管理端或服务端密钥维护。

管理后台通过受保护的 CMS 接口同时维护云数据库和云存储：

- 上传照片后立即写入相册记录
- 选择封面时保存 `cover`
- 删除照片时先移除数据库引用，再通过 `keepsake-cms` 云函数永久删除云文件
- 云文件删除失败时回滚数据库修改
- “检查一致性”会核对数据库引用、对象键和实际云文件

阿里云 uniCloud 不支持客户端直接调用 `serverless.file.resource.delete`，因此不能从浏览器直接删除云存储文件。

运行时会优先读取这四张云数据库集合。部署环境没有配置
`NUXT_UNICLOUD_SPACE_ID` / `NUXT_UNICLOUD_CLIENT_SECRET`，或数据库暂时不可用时，
Nuxt 会使用 `server/data/unicloud-snapshot.json` 中已提交的云 URL 快照，因此不会退回本地图片目录。

`/api/home` 和 `/api/media` 返回 `no-store, no-cache, must-revalidate`。首页和展厅不使用 SWR 或浏览器内容缓存，每次进入都会重新查询云数据库。

更新云数据库内容后，请重新生成快照并一起提交：

```bash
npm run unicloud:snapshot
```

照片和所有封面均来自 `cdn.bspapp.com/keepsake/...`。视频正文仍使用 Bilibili 的 `bvid`，
uniCloud 保存其封面和视频索引信息。

## 云函数部署

```text
uniCloud-aliyun/cloudfunctions/keepsake-cms
```

该云函数负责 CMS 鉴权、数据库写入、云文件移动、云文件删除和首页统计。阿里云服务空间为：

```text
albums
```

部署新版本后，应使用测试照片验证删除返回成功，并确认该照片 CDN 地址已变为 404。
