import { marked } from 'marked'
import { getUniCloudClient } from './unicloudClient'
import snapshot from '../data/unicloud-snapshot.json'
import type {
  Album,
  AnniversaryPhoto,
  GalleryPhoto,
  Journey,
  MediaAsset,
  MediaManifest,
  StoryDocument,
  StorySummary,
} from '../../app/types/content'

interface CloudPhoto {
  id?: string
  url: string
  width?: number
  height?: number
  filename?: string
  year?: string
  label?: string
  label_en?: string
  note?: string
  note_en?: string
  position?: string
}

interface CloudAlbum {
  _id: string
  title: string
  slug: string
  date: string
  cover: string
  list: string[]
  photos?: CloudPhoto[]
  description?: string
  sort_order?: number
  enabled?: boolean
}

interface CloudVideo {
  _id: string
  title: string
  title_en?: string
  description?: string
  description_en?: string
  location?: string
  location_en?: string
  bvid: string
  cover_url?: string
  date: string
  duration: string
  featured?: boolean
  sort_order?: number
  enabled?: boolean
}

interface CloudStory {
  _id: string
  title: string
  slug: string
  description: string
  date: string
  category: string
  location?: string
  reading_time?: number
  cover_url?: string
  content_markdown: string
  sort_order?: number
  enabled?: boolean
}

interface CloudBanner {
  _id: string
  title: string
  image_url: string
  storage_key?: string
  usage: 'hero' | 'about'
  alt?: string
  width?: number
  height?: number
  sort_order?: number
}

interface SnapshotContent {
  generatedAt: string
  albums: CloudAlbum[]
  videos: CloudVideo[]
  stories: CloudStory[]
  banners: CloudBanner[]
}

const fallbackContent = snapshot as unknown as SnapshotContent

function getClient() {
  return getUniCloudClient()
}

function resultRows<T>(response: unknown): T[] {
  if (Array.isArray(response))
    return response as T[]

  const record = response as Record<string, unknown> | null
  if (!record)
    return []

  if (Array.isArray(record.result))
    return record.result as T[]
  if (Array.isArray(record.data))
    return record.data as T[]

  const result = record.result as Record<string, unknown> | undefined
  if (Array.isArray(result?.data))
    return result.data as T[]
  if (Array.isArray(result?.list))
    return result.list as T[]
  if (result && typeof result === 'object' && '_id' in result)
    return [result as T]
  if ('_id' in record)
    return [record as T]

  return []
}

async function queryCollection<T>(
  name: string,
  sort: Record<string, number>,
  query: Record<string, unknown> = {},
) {
  const db = getClient()
  if (!db)
    return null

  let collection = db.database().collection(name)
  if (Object.keys(query).length)
    collection = collection.where(query)
  for (const [field, direction] of Object.entries(sort))
    collection = collection.orderBy(field, direction > 0 ? 'asc' : 'desc')
  collection = collection.limit(1000)
  const response = await collection.get()
  return resultRows<T>(response)
}

function toAsset(url: string, width = 1600, height = 1000, filename = ''): MediaAsset {
  return {
    src: url || '/icons/media-placeholder.svg',
    filename: filename || url.split('/').pop() || '',
    width,
    height,
  }
}

function getAlbumPhotos(album: CloudAlbum) {
  return album.photos?.length
    ? album.photos
    : (album.list ?? []).map(url => ({ url }))
}

function resolveAlbumCover(album: CloudAlbum) {
  const photos = getAlbumPhotos(album)
  if (!photos.length)
    return undefined
  const coverUrl = album.cover?.split('?')[0]
  const coverIndex = coverUrl
    ? photos.findIndex(photo => photo.url.split('?')[0] === coverUrl)
    : -1
  const index = coverIndex >= 0 ? coverIndex : 0
  return mapGalleryPhoto(album, photos[index]!, index)
}

function mapAlbum(album: CloudAlbum, cover?: GalleryPhoto): Album {
  return {
    id: album.slug || album._id,
    label: { zh: album.title, en: album.title },
    description: {
      zh: album.description || `${album.title}，记录于 ${album.date}。`,
      en: `${album.title}, captured on ${album.date}.`,
    },
    date: album.date,
    photoCount: getAlbumPhotos(album).length,
    cover,
  }
}

function mapGalleryPhoto(album: CloudAlbum, photo: CloudPhoto, index: number): GalleryPhoto {
  return {
    id: `${album.slug || album._id}-${index + 1}`,
    src: photo.url,
    alt: `${album.title} - 照片 ${String(index + 1).padStart(3, '0')}`,
    title: {
      zh: `${album.title} · ${String(index + 1).padStart(3, '0')}`,
      en: `${album.title} · ${String(index + 1).padStart(3, '0')}`,
    },
    caption: {
      zh: album.description || album.title,
      en: album.description || album.title,
    },
    date: album.date,
    location: { zh: album.title, en: album.title },
    album: album.slug || album._id,
    width: photo.width || 1600,
    height: photo.height || 1000,
  }
}

function mapVideo(video: CloudVideo): Journey {
  return {
    id: video._id,
    bvid: video.bvid,
    title: { zh: video.title, en: video.title_en || video.title },
    description: {
      zh: video.description || '',
      en: video.description_en || video.description || '',
    },
    location: {
      zh: video.location || '',
      en: video.location_en || video.location || '',
    },
    date: video.date,
    duration: video.duration,
    featured: video.featured,
  }
}

function mapStorySummary(story: CloudStory): StorySummary {
  return {
    path: `/stories/${story.slug || story._id}`,
    title: story.title,
    description: story.description,
    date: story.date,
    category: story.category,
    cover: story.cover_url || '/icons/media-placeholder.svg',
    readingTime: story.reading_time,
  }
}

function mapStoryDocument(story: CloudStory): StoryDocument {
  return {
    ...mapStorySummary(story),
    slug: story.slug || story._id,
    contentMarkdown: story.content_markdown,
    contentHtml: marked.parse(story.content_markdown, { async: false }),
  }
}

function mapAnniversary(album: CloudAlbum, photo: CloudPhoto, index: number): AnniversaryPhoto {
  const filenameYear = photo.filename?.match(/20\d{2}/)?.[0]
  const year = photo.year || filenameYear || String(new Date().getFullYear())
  const anniversaryNumber = Math.max(1, Number(year) - 2023)
  const label = photo.label || `结婚${anniversaryNumber === 1 ? '一' : anniversaryNumber === 2 ? '两' : anniversaryNumber === 3 ? '三' : anniversaryNumber}周年`
  return {
    id: photo.id || `${album.slug || album._id}-${index + 1}`,
    year,
    label: {
      zh: label,
      en: photo.label_en || `Anniversary ${anniversaryNumber}`,
    },
    note: {
      zh: photo.note || `记录我们结婚第 ${anniversaryNumber} 年`,
      en: photo.note_en || `Our wedding anniversary, year ${anniversaryNumber}`,
    },
    src: photo.url,
    storageKey: '',
    width: photo.width || 1200,
    height: photo.height || 1600,
    position: photo.position || 'center 45%',
  }
}

function buildContent(
  albums: CloudAlbum[],
  videos: CloudVideo[],
  stories: CloudStory[],
  banners: CloudBanner[],
  generatedAt: string,
  source: MediaManifest['source'],
): {
  manifest: MediaManifest
  stories: StoryDocument[]
} {
  const enabledAlbums = albums.filter(album => album.enabled !== false)
  const enabledVideos = videos.filter(video => video.enabled !== false)
  const enabledStories = stories.filter(story => story.enabled !== false)
  const anniversaryAlbum = albums.find(album => album.slug === 'years' || album._id === 'anniversary-years')
  const gallery = enabledAlbums.flatMap((album) => {
    const photos = getAlbumPhotos(album)
    const seen = new Set<string>()
    return photos.flatMap((photo, index) => {
      const url = photo.url.split('?')[0]
      if (!url || seen.has(url)) {
        return []
      }
      seen.add(url)
      return [mapGalleryPhoto(album, photo, index)]
    })
  })
  const heroBanners = banners.filter(banner => banner.usage === 'hero')
  const aboutBanners = banners.filter(banner => banner.usage === 'about')

  return {
    manifest: {
      generatedAt,
      source,
      albums: enabledAlbums.map(album => mapAlbum(album, resolveAlbumCover(album))),
      gallery,
      banners: heroBanners.map(banner => toAsset(
        banner.image_url,
        banner.width,
        banner.height,
        banner.storage_key,
      )),
      journeyCovers: enabledVideos.map(video => toAsset(video.cover_url || '')),
      storyCovers: enabledStories.map(story => toAsset(story.cover_url || '')),
      aboutPhotos: aboutBanners.map(banner => toAsset(
        banner.image_url,
        banner.width,
        banner.height,
        banner.storage_key,
      )),
      anniversaries: (anniversaryAlbum?.photos ?? []).map((photo, index) => (
        mapAnniversary(anniversaryAlbum as CloudAlbum, photo, index)
      )),
      journeys: enabledVideos.map(mapVideo),
      stories: enabledStories.map(mapStorySummary),
    },
    stories: enabledStories.map(mapStoryDocument),
  }
}

function getFallbackContent() {
  return buildContent(
    fallbackContent.albums,
    fallbackContent.videos,
    fallbackContent.stories,
    fallbackContent.banners,
    fallbackContent.generatedAt,
    'snapshot',
  )
}

function toHomeContent(content: {
  manifest: MediaManifest
  stories: StoryDocument[]
}) {
  const manifest = content.manifest
  const albumCovers = manifest.albums.flatMap(album => album.cover ? [album.cover] : [])
  return {
    ...manifest,
    gallery: albumCovers,
    banners: manifest.banners.slice(0, 1),
    journeyCovers: manifest.journeyCovers.slice(0, manifest.journeys.length),
    storyCovers: manifest.storyCovers.slice(0, 3),
    aboutPhotos: [],
    stories: manifest.stories.slice(0, 3),
  }
}

export async function getHomeContent() {
  return toHomeContent(await getUniCloudContent())
}

export async function getUniCloudContent(): Promise<{
  manifest: MediaManifest
  stories: StoryDocument[]
}> {
  if (!getClient())
    return getFallbackContent()

  try {
    const [albumRows, videoRows, storyRows, bannerRows] = await Promise.all([
      queryCollection<CloudAlbum>('keepsake_albums', { date: -1, sort_order: 1 }),
      queryCollection<CloudVideo>('keepsake_videos', { date: -1, sort_order: 1 }),
      queryCollection<CloudStory>('keepsake_stories', { sort_order: 1 }),
      queryCollection<CloudBanner>('keepsake_banners', { usage: 1, sort_order: 1 }, { active: true }),
    ])

    const albums = albumRows ?? []
    const videos = videoRows ?? []
    const stories = storyRows ?? []
    const banners = bannerRows ?? []
    return buildContent(
      albums,
      videos,
      stories,
      banners,
      new Date().toISOString(),
      'cloud',
    )
  }
  catch (error) {
    console.warn('uniCloud query failed; using the committed cloud URL snapshot.', error)
    return getFallbackContent()
  }
}

export async function getUniCloudStory(slug: string) {
  const db = getClient()
  if (db) {
    try {
      const response = await db.database()
        .collection('keepsake_stories')
        .where({ slug })
        .limit(1)
        .get()
      const rows = resultRows<CloudStory>(response)
      const story = rows[0]
      if (story && story.enabled !== false)
        return mapStoryDocument(story)
      return null
    }
    catch (error) {
      console.warn(`uniCloud story query failed for ${slug}; using snapshot.`, error)
    }
  }

  const story = fallbackContent.stories.find(item => (
    item.enabled !== false && (item.slug === slug || item._id === slug)
  ))
  return story ? mapStoryDocument(story) : null
}
