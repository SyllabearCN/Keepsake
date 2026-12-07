import type { MediaManifest } from '~/types/content'

const emptyManifest: MediaManifest = {
  generatedAt: '',
  source: 'snapshot',
  albums: [],
  gallery: [],
  banners: [],
  journeyCovers: [],
  storyCovers: [],
  aboutPhotos: [],
  anniversaries: [],
  journeys: [],
  stories: [],
}

export async function useHomeContent() {
  const { data, pending, error } = await useFetch<MediaManifest>('/api/home', {
    key: 'home-content',
    default: () => emptyManifest,
    cache: 'no-store',
    headers: {
      'Cache-Control': 'no-cache',
      'pragma': 'no-cache',
    },
  })

  return {
    media: computed(() => data.value ?? emptyManifest),
    pending,
    error,
  }
}
